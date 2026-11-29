// Colour palettes, the roles a visitor can fine-tune and their stored form; no DOM access.

// Swatch order; each palette defines `--a-{name}` for every one.
export const ACCENTS = ['blue', 'cyan', 'purple', 'red', 'orange', 'yellow', 'green', 'teal'] as const;
export const ROLES = ['primary', 'secondary', 'hit', 'miss'] as const;

export type Accent = (typeof ACCENTS)[number];
export type Role = (typeof ROLES)[number];
export type PaletteId =
  | 'tokyo'
  | 'catppuccin'
  | 'gruvbox'
  | 'nord'
  | 'rosepine'
  | 'dracula'
  | 'everforest'
  | 'kanagawa'
  | 'solarized'
  | 'one'
  | 'flexoki';
// Fine-tuning by palette; a role that is absent keeps the palette's own accent.
export type Tune = Partial<Record<PaletteId, Partial<Record<Role, Accent>>>>;

// The custom property each role paints.
export const ROLE_TOKEN: Record<Role, string> = { primary: '--blue', secondary: '--cyan', hit: '--green', miss: '--red' };

export interface Palette {
  id: PaletteId;
  name: string;
  // Dark primary and secondary, shown on the palette's button whatever is selected.
  dots: [string, string];
  roles: Record<Role, Accent>;
  // Where the values come from and who holds the copyright, shown in the credits.
  source: string;
  holder: string;
}

const roles = (primary: Accent, secondary: Accent, hit: Accent): Record<Role, Accent> => ({ primary, secondary, hit, miss: 'red' });

export const PALETTES: readonly Palette[] = [
  {
    id: 'tokyo',
    name: 'Tokyo Night',
    dots: ['#7aa2f7', '#7dcfff'],
    roles: roles('blue', 'cyan', 'green'),
    source: 'https://github.com/enkia/tokyo-night-vscode-theme',
    holder: 'Copyright (c) 2018-present Enkia',
  },
  {
    id: 'catppuccin',
    name: 'Catppuccin',
    dots: ['#cba6f7', '#89dceb'],
    roles: roles('purple', 'cyan', 'green'),
    source: 'https://github.com/catppuccin/catppuccin',
    holder: 'Copyright (c) 2021 Catppuccin',
  },
  {
    id: 'gruvbox',
    name: 'Gruvbox',
    dots: ['#fabd2f', '#8ec07c'],
    roles: roles('yellow', 'teal', 'green'),
    source: 'https://github.com/morhetz/gruvbox',
    holder: 'Pavel Pertsev (MIT/X11)',
  },
  {
    id: 'nord',
    name: 'Nord',
    dots: ['#88c0d0', '#81a1c1'],
    roles: roles('cyan', 'blue', 'green'),
    source: 'https://github.com/nordtheme/nord',
    holder: 'Copyright (c) 2016-present Sven Greb',
  },
  {
    id: 'rosepine',
    name: 'Rosé Pine',
    dots: ['#c4a7e7', '#9ccfd8'],
    roles: roles('purple', 'cyan', 'green'),
    source: 'https://github.com/rose-pine/rose-pine-theme',
    holder: 'Copyright (c) 2023 Rosé Pine',
  },
  {
    id: 'dracula',
    name: 'Dracula',
    dots: ['#bd93f9', '#8be9fd'],
    roles: roles('blue', 'cyan', 'green'),
    source: 'https://github.com/dracula/dracula-theme',
    holder: 'Copyright (c) 2023 Dracula Theme',
  },
  {
    id: 'everforest',
    name: 'Everforest',
    dots: ['#a7c080', '#7fbbb3'],
    roles: roles('green', 'blue', 'teal'),
    source: 'https://github.com/sainnhe/everforest',
    holder: 'Copyright (c) 2019 sainnhe',
  },
  {
    id: 'kanagawa',
    name: 'Kanagawa',
    dots: ['#7e9cd8', '#7fb4ca'],
    roles: roles('blue', 'cyan', 'green'),
    source: 'https://github.com/rebelot/kanagawa.nvim',
    holder: 'Copyright (c) 2021 Tommaso Laurenzi',
  },
  {
    id: 'solarized',
    name: 'Solarized',
    dots: ['#268bd2', '#2aa198'],
    roles: roles('blue', 'cyan', 'green'),
    source: 'https://github.com/altercation/solarized',
    holder: 'Copyright (c) 2011 Ethan Schoonover',
  },
  {
    id: 'one',
    name: 'One',
    dots: ['#61afef', '#56b6c2'],
    roles: roles('blue', 'cyan', 'green'),
    source: 'https://github.com/atom/atom',
    holder: 'Copyright (c) 2016 GitHub Inc.',
  },
  {
    id: 'flexoki',
    name: 'Flexoki',
    dots: ['#4385be', '#3aa99f'],
    roles: roles('blue', 'cyan', 'green'),
    source: 'https://github.com/kepano/flexoki',
    holder: 'Copyright (c) 2023 Steph Ango',
  },
];

const find = (id: string | null) => PALETTES.find((p) => p.id === id);

// A stored palette name; anything unknown gives the default.
export function parsePalette(stored: string | null): PaletteId {
  return find(stored)?.id ?? 'tokyo';
}

// Stored fine-tuning as JSON; unknown palettes, roles and accents are dropped.
export function parseTune(stored: string | null): Tune {
  let data: unknown;
  try {
    data = JSON.parse(stored ?? '');
  } catch {
    return {};
  }
  const tune: Tune = {};
  for (const { id } of PALETTES) {
    const entry = (data as Record<string, Record<string, unknown> | null> | null)?.[id];
    for (const role of ROLES) {
      const accent = entry?.[role] as Accent;
      if (ACCENTS.includes(accent)) (tune[id] ??= {})[role] = accent;
    }
  }
  return tune;
}

// The accent each role uses: the fine-tuned one, else the palette's own.
export function resolveRoles(palette: PaletteId, tune: Tune): Record<Role, Accent> {
  return { ...find(palette)!.roles, ...tune[palette] };
}

// Fine-tune one role; choosing the palette's own accent removes the entry.
export function tuneRole(tune: Tune, palette: PaletteId, role: Role, accent: Accent): Tune {
  const entry = { ...tune[palette], [role]: accent };
  if (find(palette)!.roles[role] === accent) delete entry[role];
  const next = { ...tune, [palette]: entry };
  if (!Object.keys(entry).length) delete next[palette];
  return next;
}

// The palette after this one, wrapping at the end.
export function nextPalette(palette: PaletteId): PaletteId {
  return PALETTES[(PALETTES.findIndex((p) => p.id === palette) + 1) % PALETTES.length].id;
}
