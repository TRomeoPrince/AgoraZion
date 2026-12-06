const ECHO_THEMES = new Set([
  "light",
  "dark",
  "continuum-light",
  "continuum-dark",
  "little-universe-light",
  "little-universe-dark"
]);

const safeCssValue = value =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= 180 &&
  !/[;{}<>]|url\s*\(/i.test(value);

export function isEchoTheme(theme) {
  return ECHO_THEMES.has(theme);
}

export function applyEchoTheme(root, theme, tokens = null) {
  if (!root || !isEchoTheme(theme)) return false;

  root.setAttribute("data-theme", "agora-" + theme);
  if (!tokens || typeof tokens !== "object" || !root.style?.setProperty) return true;

  const hero = tokens.hero && typeof tokens.hero === "object" ? tokens.hero : {};
  const variables = {
    "--bg": tokens.canvas,
    "--surface": tokens.surface,
    "--sidebar": tokens.nav,
    "--ink": tokens.ink,
    "--muted": tokens.muted,
    "--subtle": tokens.softInk || tokens.muted,
    "--line": tokens.border,
    "--accent": tokens.accent,
    "--accent-hover": tokens.accentHover || tokens.accent,
    "--accent-soft": tokens.accentSoft || tokens.navActive || tokens.surfaceSoft,
    "--mint": tokens.lime || tokens.accent,
    "--mint-deep": tokens.accent,
    "--panel": tokens.surfaceSoft || tokens.surface,
    "--shadow": tokens.shadow,
    "--focus": tokens.accent,
    "--sans": tokens.fontBody,
    "--headline": tokens.fontHeadline,
    "--brand-deep": hero.brandDeep,
    "--brand-mid": hero.brandMid,
    "--brand-end": hero.brandEnd,
    "--brand-glow": hero.brandGlow || tokens.accent,
    "--hero-copy": "#ffffff",
    "--hero-muted": hero.heroMuted,
    "--hero-accent": hero.heroAccent || tokens.lime || tokens.accent
  };

  for (const [property, value] of Object.entries(variables)) {
    if (safeCssValue(value)) root.style.setProperty(property, value);
  }

  if (tokens.colorScheme === "light" || tokens.colorScheme === "dark") {
    root.style.colorScheme = tokens.colorScheme;
  }
  return true;
}
