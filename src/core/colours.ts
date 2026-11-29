// Colour palettes, the roles a visitor can fine-tune and their stored form; no DOM access.

// Swatch order; each palette defines `--a-{name}` for every one.
export const ACCENTS = ['blue', 'cyan', 'purple', 'red', 'orange', 'yellow', 'green', 'teal'] as const;
export const ROLES = ['primary', 'secondary', 'hit', 'miss'] as const;

export type Accent = (typeof ACCENTS)[number];
export type Role = (typeof ROLES)[number];
export type PaletteId = 'tokyo' | 'catppuccin' | 'gruvbox' | 'nord' | 'rosepine';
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
}

const roles = (primary: Accent, secondary: Accent, hit: Accent): Record<Role, Accent> => ({ primary, secondary, hit, miss: 'red' });

export const PALETTES: readonly Palette[] = [
  { id: 'tokyo', name: 'Tokyo Night', dots: ['#7aa2f7', '#7dcfff'], roles: roles('blue', 'cyan', 'green') },
  { id: 'catppuccin', name: 'Catppuccin', dots: ['#cba6f7', '#89dceb'], roles: roles('purple', 'cyan', 'green') },
  { id: 'gruvbox', name: 'Gruvbox', dots: ['#fabd2f', '#8ec07c'], roles: roles('yellow', 'teal', 'green') },
  { id: 'nord', name: 'Nord', dots: ['#88c0d0', '#81a1c1'], roles: roles('cyan', 'blue', 'green') },
  { id: 'rosepine', name: 'Rosé Pine', dots: ['#c4a7e7', '#9ccfd8'], roles: roles('purple', 'cyan', 'green') },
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
