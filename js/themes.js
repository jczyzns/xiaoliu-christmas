export const THEMES = [
  {
    id: 'crimson',
    name: '玫瑰金红',
    colors: ['#ffe6b8', '#ffb768', '#ff7c72', '#ff5a85'],
    swatch: ['#ffd98a', '#ff6579'],
    primary: '#ffbf7a',
    secondary: '#ff6579',
    soft: '#ffe4b8',
    rgb: '255, 191, 122',
    firework: ['#ffd98a', '#ffb768', '#ff7c72', '#fff1d6', '#ff9fc0'],
  },
  {
    id: 'aurora',
    name: '极光冰蓝',
    colors: ['#e6fbff', '#9aeeff', '#5ab9ff', '#5a86ff'],
    swatch: ['#9aeeff', '#5a86ff'],
    primary: '#8fe9ff',
    secondary: '#4b8dff',
    soft: '#d9f6ff',
    rgb: '143, 233, 255',
    firework: ['#d9f6ff', '#8fe9ff', '#5ab9ff', '#b79cff', '#ffffff'],
  },
  {
    id: 'rose',
    name: '玫瑰星云',
    colors: ['#ffe6f4', '#ffb7df', '#e58cff', '#b27bff'],
    swatch: ['#ffb7df', '#b27bff'],
    primary: '#ffa6d8',
    secondary: '#bb7dff',
    soft: '#ffe1f2',
    rgb: '255, 166, 216',
    firework: ['#ffe1f2', '#ffa6d8', '#d295ff', '#ffe8b0', '#ffffff'],
  },
  {
    id: 'emerald',
    name: '极光翡翠',
    colors: ['#e8fff5', '#9dffcf', '#4ee2b5', '#3bb6ff'],
    swatch: ['#9dffcf', '#3bb6ff'],
    primary: '#8df0c2',
    secondary: '#35d6b2',
    soft: '#ddfff0',
    rgb: '141, 240, 194',
    firework: ['#ddfff0', '#8df0c2', '#49dcb4', '#ffe4a8', '#c9f1ff'],
  },
];

export const DEFAULT_SETTINGS = {
  themeId: 'crimson',
  displayMode: 'tree',
  particleCount: 9000,
  giftCount: 5,
  baubleCount: 36,
};

export function getTheme(id) {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}

export function applyThemeToCss(theme, root = document.documentElement) {
  root.style.setProperty('--accent', theme.primary);
  root.style.setProperty('--accent-2', theme.secondary);
  root.style.setProperty('--accent-soft', theme.soft);
  root.style.setProperty('--accent-rgb', theme.rgb);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', '#040714');
}
