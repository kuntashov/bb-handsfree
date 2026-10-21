export type OrbPosition = { version: 1; x: number; y: number };
export type Viewport = { width: number; height: number };
export type OrbRect = { x: number; y: number; size: number };

export const ORB_POSITION_KEY = "bb-handsfree:orb-position";

export function parseOrbPosition(raw: string | null): OrbPosition {
  try {
    const value: unknown = JSON.parse(raw ?? "null");
    if (value && typeof value === "object" && !Array.isArray(value) && "version" in value && value.version === 1 && "x" in value && "y" in value) {
      const { x, y } = value;
      if (typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 1 && typeof y === "number" && Number.isFinite(y) && y >= 0 && y <= 1) {
        return { version: 1, x, y };
      }
    }
  } catch {}
  return { version: 1, x: 1, y: 1 };
}

function travel(viewport: Viewport) {
  const size = Math.max(0, Math.min(56, viewport.width, viewport.height));
  const marginX = Math.min(16, Math.max(0, (viewport.width - size) / 2));
  const marginY = Math.min(16, Math.max(0, (viewport.height - size) / 2));
  return { size, marginX, marginY, width: Math.max(0, viewport.width - size - 2 * marginX), height: Math.max(0, viewport.height - size - 2 * marginY) };
}

export function orbRect(position: OrbPosition, viewport: Viewport): OrbRect {
  const bounds = travel(viewport);
  return { x: bounds.marginX + position.x * bounds.width, y: bounds.marginY + position.y * bounds.height, size: bounds.size };
}

export function positionFromPoint(point: { x: number; y: number }, viewport: Viewport): OrbPosition {
  const bounds = travel(viewport);
  return {
    version: 1,
    x: bounds.width ? Math.max(0, Math.min(1, (point.x - bounds.marginX) / bounds.width)) : 0,
    y: bounds.height ? Math.max(0, Math.min(1, (point.y - bounds.marginY) / bounds.height)) : 0,
  };
}

export function controlsRect(orb: OrbRect, viewport: Viewport, contentHeight: number) {
  const margin = Math.min(16, viewport.width / 4, viewport.height / 4);
  const width = Math.min(256, Math.max(0, viewport.width - margin * 2));
  const height = Math.max(0, viewport.height - margin * 2);
  const left = Math.max(margin, Math.min(orb.x + orb.size - width, viewport.width - margin - width));
  const above = Math.max(0, orb.y - 8 - margin);
  const belowTop = orb.y + orb.size + 8;
  const below = Math.max(0, viewport.height - margin - belowTop);
  const sideTop = Math.max(margin, Math.min(orb.y + orb.size / 2 - contentHeight / 2, viewport.height - margin - contentHeight));
  const leftWidth = Math.min(width, Math.max(0, orb.x - 8 - margin));
  const rightLeft = orb.x + orb.size + 8;
  const rightWidth = Math.min(width, Math.max(0, viewport.width - margin - rightLeft));
  const candidates = [
    { left, top: Math.max(margin, orb.y - 8 - Math.min(contentHeight, above)), width, maxHeight: above },
    { left, top: belowTop, width, maxHeight: below },
    { left: orb.x - 8 - leftWidth, top: sideTop, width: leftWidth, maxHeight: height },
    { left: rightLeft, top: sideTop, width: rightWidth, maxHeight: height },
  ];
  const score = (candidate: typeof candidates[number]) => candidate.width * Math.min(contentHeight, candidate.maxHeight);
  const best = candidates.reduce((best, candidate) => score(candidate) > score(best) ? candidate : best);
  return score(best) > 0 ? best : { left: 0, top: 0, width: viewport.width, maxHeight: viewport.height };
}
