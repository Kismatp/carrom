// What the striker will meet first, for the guide line.
import { HALF, COIN, STRIKER } from './physics.js';

export function firstTouch(table, x, y, angle) {
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  let best = Infinity;
  let coin = null;
  for (const d of table.discs) {
    if (!d.on || d.kind === 's') continue;
    const along = (d.x - x) * ux + (d.y - y) * uy;
    if (along <= 0) continue;
    const side = Math.abs((d.x - x) * uy - (d.y - y) * ux);
    const reach = COIN.r + STRIKER.r;
    if (side >= reach) continue;
    const at = along - Math.sqrt(reach * reach - side * side);
    if (at < best) { best = at; coin = d; }
  }
  const edge = HALF - STRIKER.r;
  const wx = ux ? ((ux > 0 ? edge : -edge) - x) / ux : Infinity;
  const wy = uy ? ((uy > 0 ? edge : -edge) - y) / uy : Infinity;
  const wall = Math.min(wx, wy);
  if (wall < best) return { x: x + ux * wall, y: y + uy * wall, coin: null, nx: wx < wy ? -ux : ux, ny: wx < wy ? uy : -uy };
  const px = x + ux * best;
  const py = y + uy * best;
  const len = COIN.r + STRIKER.r;
  return { x: px, y: py, coin, nx: (coin.x - px) / len, ny: (coin.y - py) / len };
}

/** Slow hands get fine control and quick ones get reach. speed is in pixels a millisecond. */
export const steady = (speed) => 0.3 + 1.2 * Math.min(1, Math.max(0, speed - 0.08) / 1.2);
