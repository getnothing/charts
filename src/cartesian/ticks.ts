// Tick text without a DOM: the server has no fonts to measure with, so the frame estimates the width of a label from
// its characters and drops ticks until neighbours keep the minimum gap (ADR-022 §4: 8px). The estimate leans wide, so a
// real font only ever leaves a little more room than planned.

/** Font size of tick labels, in px: ui's `--nt-text-xs` at the default `--nt-font-size` (0.875rem × 0.857). */
export const TICK_FONT_SIZE = 12;
/** The smallest space between two tick labels, in px (ADR-022 §4). */
export const TICK_GAP = 8;

/** Advance of a character, in em: tabular digits are 0.6em in most UI fonts; the rest is a wide average per class. */
function advance(char: string): number {
  if (/\d/.test(char)) return 0.6;
  if (char === ' ' || /[.,:;'|!il()[\]]/.test(char)) return 0.32;
  if (/[MWmw@%]/.test(char)) return 0.86;
  if (/[A-Z]/.test(char)) return 0.68;
  return 0.56;
}

/** The estimated width of a label, in px. */
export function textWidth(text: string, fontSize = TICK_FONT_SIZE): number {
  let em = 0;
  for (const char of text) em += advance(char);
  return em * fontSize;
}

export interface Tick {
  /** Where the tick sits along its axis, in px. */
  position: number;
  /** The label's extent along the axis, in px: its width on x, its line height on y. */
  size: number;
  /** The label's text: two neighbours that read the same collide, wherever they sit. */
  label?: string;
}

/**
 * The ticks to keep: every k-th tick, from the first, for the smallest k with which no two kept labels come closer
 * than `gap` or read the same. Ticks are in axis order.
 */
export function thinTicks<T extends Tick>(ticks: readonly T[], gap = TICK_GAP): T[] {
  for (let stride = 1; stride < ticks.length; stride++) {
    const kept = ticks.filter((_, index) => index % stride === 0);
    const clear = kept.every((tick, at) => {
      const previous = kept[at - 1];
      return (
        !previous ||
        (Math.abs(tick.position - previous.position) - (previous.size + tick.size) / 2 >= gap &&
          (tick.label === undefined || tick.label !== previous.label))
      );
    });
    if (clear) return kept;
  }
  return ticks.slice(0, 1);
}
