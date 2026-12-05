// Flat app icons drawn for hyprpage, one per entry in the app catalog, painted in the text colour.

// A ring drawn as a stroke, shared by the round icons.
const ring = '<circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" stroke-width="1.5"/>';

// 16 by 16 shapes, in catalog order.
const SHAPES: string[] = [
  // kitty: a cat face
  '<path fill-rule="evenodd" d="M2 1.5 5.5 4h5L14 1.5V10a4.5 4.5 0 0 1-4.5 4.500h-3A4.5 4.500 0 0 1 2 10ZM4.5 8.500a1.200 1.200 0 1 0 2.400 0 1.200 1.200 0 1 0-2.400 0ZM9.100 8.500a1.200 1.200 0 1 0 2.400 0 1.200 1.200 0 1 0-2.400 0Z"/>',
  // nvim: the slanted N
  '<path d="M1.500 4.500 4.500 1.500v13l-3-3ZM11.500 1.500l3 3v7l-3 3ZM4.500 1.500h1.800l8.200 13h-3.200L4.500 4.500Z"/>',
  // firefox: a flame curling round a globe
  '<path d="M8 1c1.100.7 1.800 1.500 2 2.400 1.500.4 2.600 1.400 3 2.700.1-.7 0-1.400-.3-2 1.400 1.200 2.100 2.900 2.100 4.700A6.800 6.800 0 0 1 8 15.500 6.800 6.800 0 0 1 1.200 8.700c0-1.600.4-3 1.300-4.100 0 .6.1 1 .3 1.300.5-1.200 1.400-2 2.500-2.300-.2.500-.2.900-.1 1.300.9-.1 1.800.1 2.500.7-1.100 0-1.900.7-1.9 1.500l1.800.7c-.2.8-1.3 1-1.8 1.500a3.100 3.100 0 1 0 5.600.9c.3-2.300-.8-4.100-2.300-4.800C7.400 3.700 7.300 2.200 8 1Z"/>',
  // vesktop: a chat bubble
  '<path fill-rule="evenodd" d="M3 2h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H8l-4.500 3v-3H3a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM4 7a1.300 1.300 0 1 0 2.600 0A1.300 1.300 0 1 0 4 7ZM9.400 7a1.300 1.300 0 1 0 2.600 0 1.300 1.300 0 1 0-2.600 0Z"/>',
  // spotify: a disc of sound waves
  `${ring}<path fill="none" stroke="currentColor" stroke-width="1.300" stroke-linecap="round" d="M4.600 6.200c2.300-.8 5-.5 7 .7M5 8.600c1.900-.6 4-.4 5.700.6M5.500 10.900c1.500-.4 3-.3 4.300.4"/>`,
  // obs: three lenses in a ring
  `${ring}<circle cx="8" cy="5" r="2"/><circle cx="5.400" cy="9.500" r="2"/><circle cx="10.600" cy="9.500" r="2"/>`,
  // btop: a bar graph
  '<path d="M1.500 9h3v5.500h-3ZM6.500 2h3v12.500h-3ZM11.500 6h3v8.500h-3Z"/>',
  // thunar: a folder
  '<path d="M1 2.500h5l1.500 2H15v9H1Z"/>',
  // vscode: angle brackets and a slash
  '<path fill="none" stroke="currentColor" stroke-width="1.600" d="M5 4.500 1.500 8 5 11.500M11 4.500 14.500 8 11 11.500M9.200 2.500 6.800 13.500"/>',
  // chromium: a ring split in three round a core
  `${ring}<circle cx="8" cy="8" r="2.400"/><path stroke="currentColor" stroke-width="1.300" d="M8 5.600h5.700M5.900 9.200 3 4.300M10.100 9.200 7.300 14.200"/>`,
  // discord: a game pad face
  '<path fill-rule="evenodd" d="M5 3 6 4.200h4L11 3c1.300.2 2.300.7 3 1.200 1.200 2 1.700 4.400 1.500 7.300-1 .8-2.200 1.300-3.400 1.600l-.8-1.4c-2.200.7-4.400.7-6.600 0l-.8 1.4C2.700 12.800 1.500 12.300.5 11.500.3 8.600.8 6.200 2 4.200 2.700 3.700 3.700 3.200 5 3ZM4.400 8.600a1.300 1.500 0 1 0 2.600 0 1.300 1.500 0 1 0-2.600 0ZM9 8.600a1.300 1.500 0 1 0 2.600 0 1.300 1.500 0 1 0-2.600 0Z"/>',
  // telegram: a paper plane
  '<path d="M1 7.300 15 1.800 12.600 14 8.700 11.100 6.500 13.400 6.200 9.800 12 4.800 4.800 9.100Z"/>',
  // steam: a piston and crank
  '<circle cx="10.500" cy="5.500" r="3.800" fill="none" stroke="currentColor" stroke-width="1.500"/><circle cx="10.500" cy="5.500" r="1.500"/><circle cx="4.500" cy="11.500" r="2.800"/><path stroke="currentColor" stroke-width="2.200" d="M4.500 11.500 8 8M0 9.500l4.500 2"/>',
  // gimp: a paint brush
  '<path d="M13.500 1 15 2.500 8.800 10.200 5.800 7.200ZM5 8l3 3c-.3 2.300-2 3.500-4.200 3.500-1.300 0-2.300-.4-2.800-1 1.300-.4 1.600-1.100 1.800-2.300C3 9.600 3.800 8.500 5 8Z"/>',
  // blender: an eye with trailing arms
  '<path fill-rule="evenodd" d="M10 3.500a5 5 0 1 1 0 10 5 5 0 1 1 0-10ZM7.500 8.500a2.500 2.500 0 1 0 5 0 2.500 2.500 0 1 0-5 0Z"/><path stroke="currentColor" stroke-width="1.600" stroke-linecap="round" d="M8 4 1.500 8.500M10 3.800 6.500 1.500M5.500 8.500H2"/>',
  // mpv: a play button on a disc
  '<path fill-rule="evenodd" d="M8 1a7 7 0 1 1 0 14A7 7 0 1 1 8 1ZM6 4.800v6.400L11.500 8Z"/>',
];

// A plain box for pages without an app.
const FALLBACK = '<path d="M2.500 2.500h11v11h-11Z"/>';

// Inline SVG for a catalog entry, hidden from screen readers because the name is next to it.
export function appIcon(app: number): string {
  return `<svg class="icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${SHAPES[app] ?? FALLBACK}</svg>`;
}

// The three status marks on a card, as 16 by 16 line icons: a tick, an arrow into a tray, an arrow out of a box.
const MARKS = {
  hit: '<path d="M3 8.500 6.500 12 13 4.500"/>',
  loaded: '<path d="M8 2v8M4.500 6.500 8 10l3.500-3.500M3 13.500h10"/>',
  victim: '<path d="M9 3H3.500v10H9M6.500 8h8M11.500 5l3 3-3 3"/>',
};

// A status mark in the text colour; its words travel in the tooltip and as hidden text.
export function markIcon(kind: keyof typeof MARKS): string {
  return `<svg class="mark-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${MARKS[kind]}</svg>`;
}
