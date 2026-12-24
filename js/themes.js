export const THEMES = [
  {
    id: 'crimson',
    name: '玫瑰金红',
    colors: ['#ffe6b8', '#ffb768', '#ff7c72', '#ff5a85'],
    swatch: ['#ffd98a', '#ff6579'],
    primary: '#ffbf7a',
    secondary: '#ff6579',
    accent: '#f9dda0',
    textColor: '#f7e4f0',
    soft: '#ffe4b8',
    rgb: '255, 191, 122',
    firework: ['#ffd98a', '#ffb768', '#ff7c72', '#fff1d6', '#ff9fc0'],
    /* HDR palette for the reference-style galaxy particle engine
       (ported from zwxll/galaxy-christmas-tree, pinkGold theme) */
    ref: {
      palette: [
        [2.35, 1.85, 0.96],
        [2.15, 1.18, 1.72],
        [3.15, 2.86, 3.0],
        [1.65, 0.78, 1.32],
        [3.65, 2.85, 1.65],
      ],
      starBody: [3.55, 2.26, 0.75],
      starCore: [9.5, 8.6, 6.8],
      skyBase: [0.006, 0.004, 0.006],
      skyGlow: [0.015, 0.007, 0.005],
      floorHaze: [0.03, 0.015, 0.008],
      ribbonColor: [2.75, 2.18, 2.52],
      sparkColors: [
        [3.8, 2.8, 1.4],
        [3.6, 2.1, 2.9],
        [4.2, 3.9, 3.5],
      ],
    },
  },
  {
    id: 'aurora',
    name: '极光冰蓝',
    colors: ['#e6fbff', '#9aeeff', '#5ab9ff', '#5a86ff'],
    swatch: ['#9aeeff', '#5a86ff'],
    primary: '#8fe9ff',
    secondary: '#4b8dff',
    accent: '#9eeeff',
    textColor: '#e4f6ff',
    soft: '#d9f6ff',
    rgb: '143, 233, 255',
    firework: ['#d9f6ff', '#8fe9ff', '#5ab9ff', '#b79cff', '#ffffff'],
    /* auroraIce */
    ref: {
      palette: [
        [1.35, 2.3, 2.85],
        [0.95, 2.35, 2.05],
        [2.85, 3.15, 3.45],
        [0.68, 1.28, 2.15],
        [2.6, 3.55, 3.85],
      ],
      starBody: [1.65, 2.85, 3.85],
      starCore: [8.4, 9.5, 10.2],
      skyBase: [0.003, 0.006, 0.011],
      skyGlow: [0.005, 0.013, 0.02],
      floorHaze: [0.008, 0.022, 0.036],
      ribbonColor: [1.85, 2.85, 3.35],
      sparkColors: [
        [1.9, 3.4, 4.1],
        [1.6, 3.8, 3.1],
        [3.8, 4.1, 4.4],
      ],
    },
  },
  {
    id: 'rose',
    name: '玫瑰星云',
    colors: ['#ffe6f4', '#ffb7df', '#e58cff', '#b27bff'],
    swatch: ['#ffb7df', '#b27bff'],
    primary: '#ffa6d8',
    secondary: '#bb7dff',
    accent: '#dbb6ff',
    textColor: '#f3e7ff',
    soft: '#ffe1f2',
    rgb: '255, 166, 216',
    firework: ['#ffe1f2', '#ffa6d8', '#d295ff', '#ffe8b0', '#ffffff'],
    /* violetNebula */
    ref: {
      palette: [
        [1.92, 1.42, 2.75],
        [2.32, 1.15, 2.38],
        [3.12, 2.76, 3.45],
        [1.18, 0.72, 2.05],
        [2.65, 2.35, 3.95],
      ],
      starBody: [2.85, 2.05, 3.65],
      starCore: [9.4, 8.8, 10.2],
      skyBase: [0.006, 0.004, 0.011],
      skyGlow: [0.013, 0.006, 0.021],
      floorHaze: [0.022, 0.01, 0.032],
      ribbonColor: [2.58, 1.92, 3.15],
      sparkColors: [
        [3.2, 2.1, 4.2],
        [3.8, 1.9, 3.3],
        [4.1, 3.8, 4.5],
      ],
    },
  },
  {
    id: 'emerald',
    name: '极光翡翠',
    colors: ['#e8fff5', '#9dffcf', '#4ee2b5', '#3bb6ff'],
    swatch: ['#9dffcf', '#3bb6ff'],
    primary: '#8df0c2',
    secondary: '#35d6b2',
    accent: '#f8d47b',
    textColor: '#fdf2d6',
    soft: '#ddfff0',
    rgb: '141, 240, 194',
    firework: ['#ddfff0', '#8df0c2', '#49dcb4', '#ffe4a8', '#c9f1ff'],
    /* classicEmerald */
    ref: {
      palette: [
        [2.55, 2.0, 0.88],
        [0.82, 2.05, 1.18],
        [3.15, 2.95, 2.35],
        [0.48, 1.38, 0.76],
        [3.65, 1.72, 1.15],
      ],
      starBody: [3.65, 2.35, 0.72],
      starCore: [9.8, 8.9, 6.5],
      skyBase: [0.004, 0.007, 0.005],
      skyGlow: [0.007, 0.015, 0.008],
      floorHaze: [0.02, 0.024, 0.009],
      ribbonColor: [2.95, 2.48, 1.48],
      sparkColors: [
        [3.9, 2.9, 1.1],
        [1.6, 3.3, 1.9],
        [4.0, 2.0, 1.4],
      ],
    },
  },
];

export const DEFAULT_SETTINGS = {
  themeId: 'crimson',
  displayMode: 'tree',
  particleCount: 36000,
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
