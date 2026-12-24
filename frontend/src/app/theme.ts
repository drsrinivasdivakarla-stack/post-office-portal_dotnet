export interface Theme { name: string; accent: string; dark: string; light: string; sidebar: string; }

export const THEMES: Theme[] = [
  { name: 'Red', accent: '#c8102e', dark: '#a80d26', light: '#ff5470', sidebar: '#1d1f27' },
  { name: 'Blue', accent: '#2563eb', dark: '#1d4ed8', light: '#60a5fa', sidebar: '#16213a' },
  { name: 'Green', accent: '#16a34a', dark: '#15803d', light: '#4ade80', sidebar: '#14261c' },
  { name: 'Purple', accent: '#7c3aed', dark: '#6d28d9', light: '#a78bfa', sidebar: '#1f1a33' },
  { name: 'Orange', accent: '#ea580c', dark: '#c2410c', light: '#fb923c', sidebar: '#2a1c14' },
  { name: 'Sea green', accent: '#2e8b57', dark: '#256f46', light: '#5fc08a', sidebar: '#13261d' },
  { name: 'Teal', accent: '#0d9488', dark: '#0f766e', light: '#2dd4bf', sidebar: '#12262a' },
  { name: 'Slate', accent: '#475569', dark: '#334155', light: '#94a3b8', sidebar: '#0f172a' },
];

export function applyTheme(t: Theme) {
  const s = document.documentElement.style;
  s.setProperty('--accent', t.accent);
  s.setProperty('--accent-dark', t.dark);
  s.setProperty('--accent-light', t.light);
  s.setProperty('--sidebar', t.sidebar);
  localStorage.setItem('theme', t.name);
}

export function loadTheme(): Theme {
  const t = THEMES.find((x) => x.name === localStorage.getItem('theme')) ?? THEMES[0];
  applyTheme(t);
  return t;
}
