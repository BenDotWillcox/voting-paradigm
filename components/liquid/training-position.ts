type Size = { width: number; height: number };
type Point = { left: number; top: number };
type Rect = Point & { right: number; bottom: number };

export const inset = 9;
export const gap = 16;

export function constrain(frame: Size, card: Size, point: Point): Point {
  return {
    left: Math.max(inset, Math.min(point.left, frame.width - card.width - inset)),
    top: Math.max(inset, Math.min(point.top, frame.height - card.height - inset)),
  };
}

/** A sheet has its own gutter on desktop. Center against the actual sheet
 * (which can be much shorter than the window), even when the target moves. */
export function besideSheet(frame: Rect, card: Size, sheet: Rect): Point | null {
  const gutter = sheet.left - frame.left;
  if (gutter < card.width + inset * 2) return null;
  return {
    left: (gutter - card.width) / 2,
    top: (sheet.top + sheet.bottom - card.height) / 2 - frame.top,
  };
}

/** Prefer one side of a narrow action, then the nearest clear vertical space.
 * A wide, tall target needs more room than either position can provide. */
export function besideTarget(frame: Rect, card: Size, target: Rect): Point | null {
  const left = target.left - frame.left;
  const right = target.right - frame.left;
  const top = target.top - frame.top;
  const bottom = target.bottom - frame.top;
  const space = gap + inset;
  if (frame.right - target.right >= card.width + space || left >= card.width + space) {
    return {
      left: frame.right - target.right >= card.width + space ? right + gap : left - gap - card.width,
      top: (top + bottom - card.height) / 2,
    };
  }
  const below = frame.bottom - target.bottom;
  if (Math.max(below, top) < card.height + space) return null;
  return {
    left: (left + right - card.width) / 2,
    top: below >= top ? bottom + gap : top - gap - card.height,
  };
}
