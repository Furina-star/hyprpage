// Small DOM helpers shared by the views.

import { appName, appOf } from '../core/apps';
import type { Labels } from '../core/types';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// Escape text for use in innerHTML.
export const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

// Write text only when it differs, so an unchanged redraw is free and a live region stays quiet.
export function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

// Block bar like ████░░░░ for a 0..1 fraction.
export function bar(frac: number, width = 16): string {
  const n = Math.max(0, Math.min(width, Math.round(frac * width)));
  return '█'.repeat(n) + '░'.repeat(width - n);
}

// Plain reasons gain app names in Apps+ID mode.
export function plainWithApps(text: string, labels: Labels): string {
  if (labels === 'raw') return text;
  return text.replace(/\b[Pp]age (\d+)/g, (all, d) => (appOf(Number(d)) < 0 ? all : `${all} (${appName(Number(d))})`));
}

// Rebuild markup without losing keyboard focus: refocus the control with the same action and value.
export function keepFocus(box: HTMLElement, draw: () => void): void {
  const at = document.activeElement;
  const had = at instanceof HTMLElement && box.contains(at) ? at.dataset : null;
  const want = had?.action ? `[data-action="${had.action}"][data-v="${had.v}"]` : null;
  draw();
  if (want) box.querySelector<HTMLElement>(want)?.focus();
}

// Show a toggle as on, both visually and to assistive tech.
export function pressed(b: Element, on: boolean): void {
  b.classList.toggle('on', on);
  b.setAttribute('aria-pressed', String(on));
}

// Mark the pressed option of a segmented control.
export function markOn(action: string, value: string): void {
  for (const b of document.querySelectorAll<HTMLElement>(`[data-action="${action}"]`))
    pressed(b, b.dataset.v === value);
}

// Scroll a child into view inside its own scroll container only (never the page).
export function keepVisible(box: HTMLElement, child: HTMLElement): void {
  const b = box.getBoundingClientRect();
  const c = child.getBoundingClientRect();
  // A sticky row header covers the left edge, so the margin starts after it.
  const left = Math.max(b.left + 40, box.querySelector('.rh')?.getBoundingClientRect().right ?? 0);
  if (c.left < left) box.scrollLeft -= left - c.left;
  else if (c.right > b.right - 40) box.scrollLeft += c.right - b.right + 40;
  if (c.top < b.top + 30) box.scrollTop -= b.top + 30 - c.top;
  else if (c.bottom > b.bottom) box.scrollTop += c.bottom - b.bottom;
}
