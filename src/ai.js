// The computer player. It lists sensible shots by geometry, tries the best ones for real on a copy of the
// board, picks one, and then its hand shakes a little. Weaker players try fewer shots and shake more.
import { HALF, COIN, STRIKER, POCKETS, BASE, REACH, TOP_SPEED } from './physics.js';

/** shake: aiming error in degrees. tries: shots it imagines. careful: checks what happens if it misses slightly. */
export const SKILL = [
  { shake: 2.6, tries: 8 },
  { shake: 1.7, tries: 14 },
  { shake: 1.05, tries: 22 },
  { shake: 0.62, tries: 32, careful: true },
  { shake: 0.3, tries: 44, careful: true },
];
const bell = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const TOUCH = COIN.r + STRIKER.r;

function clear(table, x1, y1, x2, y2, r, skip) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  for (const d of table.discs) {
    if (!d.on || d.kind === 's' || skip.includes(d)) continue;
    const along = ((d.x - x1) * dx + (d.y - y1) * dy) / len;
    if (along < 0 || along > len) continue;
    if (Math.abs((d.x - x1) * dy - (d.y - y1) * dx) / len < d.r + r) return false;
  }
  return true;
}
/** Shots that point at something useful, best looking first. */
function ideas(table, game, side) {
  const list = [];
  const mine = game.mine();
  const lastOne = game.left_(game.turn) === 1;
  const targets = table.discs.filter((d) => d.on && ((d.kind === mine && !(lastOne && game.queen === 'board')) || (d.kind === 'q' && game.queenOpen())));
  const spots = [];
  for (let x = -REACH; x <= REACH + 0.1; x += REACH / 9) if (table.free(x, BASE * side, STRIKER.r, table.striker)) spots.push(x);
  const wall = HALF - COIN.r;
  for (const t of targets) for (const p of POCKETS) {
    // Straight in, or off one cushion: aim at the pocket's mirror image.
    const goals = [[p.x, p.y, 0], [2 * wall * -Math.sign(p.x) - p.x, p.y, 1], [p.x, 2 * wall * -Math.sign(p.y) - p.y, 1]];
    for (const [gx, gy, bank] of goals) {
      const far = Math.hypot(gx - t.x, gy - t.y);
      const ux = (gx - t.x) / far;
      const uy = (gy - t.y) / far;
      if (!bank && !clear(table, t.x, t.y, gx, gy, COIN.r * 0.95, [t])) continue;
      const hx = t.x - ux * TOUCH;
      const hy = t.y - uy * TOUCH;
      if (Math.abs(hx) > HALF - STRIKER.r || Math.abs(hy) > HALF - STRIKER.r) continue;
      for (const x of spots) for (const off of [0, 1]) {
        // off 1: the striker bounces off the far cushion first, the only way to reach coins behind the line.
        const ty = off ? -side * 2 * (HALF - STRIKER.r) - hy : hy;
        const y = BASE * side;
        const dx = hx - x;
        const dy = ty - y;
        if (dy * -side < 0.6) continue;
        const run = Math.hypot(dx, dy);
        const cut = (dx * ux + dy * (off ? -uy : uy)) / run;
        if (cut < 0.3) continue;
        if (!off && !clear(table, x, y, hx, hy, STRIKER.r * 0.97, [t])) continue;
        // Enough speed to carry the striker there and the coin home.
        const need = Math.sqrt(2 * 165 * (run + (far * (bank ? 1.9 : 1)) / (cut * cut) / 1.9) * (off ? 1.7 : 1)) * 1.12;
        const power = Math.min(1, need / TOP_SPEED);
        list.push({ x, angle: Math.atan2(dy, dx), power, score: cut * 3 - far / 60 - run / 90 - bank * 1.6 - off * 1.5 + (t.kind === 'q' ? 0.6 : 0) });
      }
    }
  }
  return list.sort((a, b) => b.score - a.score);
}
/** How good is the board after this shot? */
function worth(table, game, side, shot, turn = 0) {
  const t = table.copy();
  const g = game.copy();
  t.place(shot.x, side);
  t.shoot(shot.angle + turn, shot.power);
  const went = t.settle();
  const me = g.turn;
  const before = [g.left_(me), g.left_(1 - me)];
  const { news, again } = g.stroke(went);
  if (g.winner === me) return 200;
  if (g.winner !== null) return -200;
  let v = (before[0] - g.left_(me)) * 10 - (before[1] - g.left_(1 - me)) * 7;
  if (news.includes('foul')) v -= 14;
  if (news.includes('cover')) v += 16;
  if (news.includes('queen')) v += 5;
  if (again) v += 5;
  // Prefer leaving our coins out in the open near pockets.
  for (const d of t.discs) if (d.on && d.kind === g.mine(me)) { const e = Math.min(...POCKETS.map((p) => Math.hypot(p.x - d.x, p.y - d.y))); v += Math.max(0, 1 - e / 40) * 0.8; }
  return v;
}
/** A generator, so the game can keep drawing while the computer thinks. Returns { x, angle, power }. */
export function* think(table, game, level, side, random = Math.random) {
  const skill = SKILL[level];
  const error = (skill.shake * Math.PI) / 180;
  let best;
  if (game.strokes === 0) {
    const x = (random() - 0.5) * 14;
    best = { x, angle: Math.atan2(-BASE * side, -x + (random() - 0.5) * 2), power: 0.86 + random() * 0.14 };
  } else {
    const list = [];
    const seen = {};
    for (const idea of ideas(table, game, side)) {
      // A few of each kind of shot, not forty versions of one.
      const key = Math.round(idea.angle * 12) + '/' + Math.round(idea.x / 8);
      if ((seen[key] = (seen[key] ?? 0) + 1) > 2) continue;
      list.push(idea);
      if (list.length >= skill.tries) break;
    }
    while (list.length < 5) { // nothing on: hit something and hope
      const x = table.openNear((random() - 0.5) * 2 * REACH, side);
      const own = table.discs.filter((d) => d.on && d.kind !== 's');
      const t = own[Math.floor(random() * own.length)];
      const aim = Math.atan2(Math.min(-4, (t.y - BASE * side) * side) * side, t.x - x);
      list.push({ x, angle: aim, power: 0.45 + random() * 0.4 });
    }
    let top = -Infinity;
    for (const shot of list) {
      let v = worth(table, game, side, shot);
      if (skill.careful && v > 0) v = v * 0.4 + (worth(table, game, side, shot, error * 0.8) + worth(table, game, side, shot, -error * 0.8)) * 0.3;
      if (v > top) { top = v; best = shot; }
      yield;
    }
  }
  const angle = best.angle + bell(random) * error;
  const power = Math.max(0.12, Math.min(1, best.power * (1 + bell(random) * 0.05)));
  // The hand may not wander into shooting backwards.
  const back = Math.sin(angle) * -side;
  return { x: best.x, angle: back > 0.03 ? angle : best.angle, power };
}
export function thinkNow(...args) { const g = think(...args); let r; do r = g.next(); while (!r.done); return r.value; }
