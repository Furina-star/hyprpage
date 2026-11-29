// Flat app icons drawn for hyprpage, one per entry in the app catalog, painted in the text colour.

// A ring drawn as a stroke, shared by the round icons.
const ring = '<circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" stroke-width="1.5"/>';

// 16 by 16 shapes, in page ID order.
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
];

// A plain box for page IDs beyond the catalog.
const FALLBACK = '<path d="M2.500 2.500h11v11h-11Z"/>';

// Inline SVG for a page ID, hidden from screen readers because the name is next to it.
export function appIcon(id: number): string {
  return `<svg class="icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${SHAPES[id] ?? FALLBACK}</svg>`;
}
