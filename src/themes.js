/* Single source of truth for Agora Zion appearance names.
   Every module that validates a theme must import from here instead of
   keeping its own list. tests/themes.test.js guards against drift. */
export const THEMES = Object.freeze([
  'light',
  'dark',
  'cosmic',
  'continuum-light',
  'continuum-dark',
  'little-universe-light',
  'little-universe-dark'
]);

export const DEFAULT_THEME = 'light';

/* Browser UI colour (meta theme-color) per theme. */
export const THEME_COLORS = Object.freeze({
  light: '#f7f6f2',
  dark: '#121a27',
  cosmic: '#0b1120',
  'continuum-light': '#f5f7f3',
  'continuum-dark': '#0e1916',
  'little-universe-light': '#faf8f3',
  'little-universe-dark': '#10182c'
});

/* Display names, shared by Settings-style pickers and the command palette. */
export const THEME_LABELS = Object.freeze({
  light: 'Agora Light',
  dark: 'Agora Night',
  cosmic: 'Agora Cosmic',
  'continuum-light': 'CONTINUUM Light',
  'continuum-dark': 'CONTINUUM Dark',
  'little-universe-light': 'Little Universe Daylight',
  'little-universe-dark': 'Little Universe Midnight'
});

export const isTheme = theme => typeof theme === 'string' && THEMES.includes(theme);
