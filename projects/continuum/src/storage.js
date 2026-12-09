import { initialState } from "./demo.js";
import { importArchive, createArchive } from "./core.js";

const KEY = "continuum.workspace.v1";
const THEME_KEY = "continuum.theme.v1";

export function loadWorkspace() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const projects = importArchive(raw);
      const selectedId = localStorage.getItem("continuum.selected.v1");
      return {
        version: 1, theme: loadTheme(),
        projects,
        selectedId: projects.some(p => p.id === selectedId) ? selectedId : (projects[0]?.id || null)
      };
    }
  } catch (error) {
    console.warn("Saved workspace could not be read:", error);
  }
  const result = initialState();
  result.theme = loadTheme();
  return result;
}

function loadTheme() {
  try { return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light"; }
  catch { return "light"; }
}

export function saveWorkspace(state) {
  try {
    localStorage.setItem(KEY, createArchive(state));
    if (state.selectedId) localStorage.setItem("continuum.selected.v1", state.selectedId);
    else localStorage.removeItem("continuum.selected.v1");
    localStorage.setItem(THEME_KEY, state.theme);
    return true;
  } catch {
    return false;
  }
}
