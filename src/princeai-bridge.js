export const PRINCE_AI_ORIGIN = "http://127.0.0.1:8000";
export const PRINCE_AI_URL = PRINCE_AI_ORIGIN + "/?embed=1";

const ALLOWED_THEMES = new Set([
  "light", "dark",
  "continuum-light", "continuum-dark",
  "little-universe-light", "little-universe-dark"
]);

export function isPrinceAIReadyMessage(event, targetWindow) {
  return Boolean(
    targetWindow &&
    event?.origin === PRINCE_AI_ORIGIN &&
    event?.source === targetWindow &&
    event?.data?.type === "agora:workspace-ready" &&
    event?.data?.module === "princeai"
  );
}

export function postPrinceAITheme(targetWindow, theme, tokens) {
  if (!targetWindow || !ALLOWED_THEMES.has(theme) || !tokens || typeof tokens !== "object") return false;
  try {
    targetWindow.postMessage({
      type: "agora:theme",
      theme,
      tokens
    }, PRINCE_AI_ORIGIN);
    return true;
  } catch (_) {
    return false;
  }
}