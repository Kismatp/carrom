// What two phones send each other in an online game, and how the answer is read.
//
// A board is a row of strokes. Each message holds the newest stroke: the board before it, the shot, and the
// board after it. The same shot gives the same result on both sides, so the friend sees it roll for real, and
// a message that was lost, repeated or late can never put the two boards out of step.
import { Table, HALF, REACH, TOP_SPEED } from './physics.js';
import { Game, PER_SIDE } from './rules.js';

const FINE = 1e4; // positions are kept to a ten-thousandth of a centimetre
const round = (v) => Math.round(v * FINE) / FINE;

/** Rounds every position, so both sides start the next stroke from the very same numbers. */
export function tidy(table) {
  for (const d of table.discs) { d.x = round(d.x); d.y = round(d.y); }
  return table;
}
/** Board number n of a room. Both sides can lay it without asking the other. */
export const fresh = (n, code = '') => tidy(Table.fresh((n * 2.4 + [...code].reduce((a, c) => a + c.charCodeAt(0), 0)) % 6));

/** What the players' hands do, in numbers that survive the trip. */
export const shotOf = (x, angle, power) => ({ x: round(x), vx: round(Math.cos(angle) * power * TOP_SPEED), vy: round(Math.sin(angle) * power * TOP_SPEED) });
export function push(table, shot, side) {
  table.place(shot.x, side);
  table.striker.vx = shot.vx;
  table.striker.vy = shot.vy;
}
/** Scores a stroke that has come to rest and puts returned coins back. */
export function score(table, game, went) {
  const result = game.stroke(went);
  const returned = result.back.map((kind) => table.respot(kind)).filter(Boolean);
  table.striker.on = false;
  tidy(table);
  return { ...result, returned };
}

export function pack(table, game, wins) {
  return {
    d: table.discs.filter((d) => d.kind !== 's').map((d) => (d.on ? [Math.round(d.x * FINE), Math.round(d.y * FINE)] : 0)),
    t: game.turn, c: game.colour[0], q: game.queen, due: [...game.due], n: game.strokes, win: game.winner, pts: game.points ?? 0, wins: [...wins],
  };
}
const whole = (v, top) => Number.isInteger(v) && v >= 0 && v <= top;
const pair = (v, top) => Array.isArray(v) && v.length === 2 && v.every((x) => whole(x, top));
/** Reads a packed board from someone else's phone. Returns null unless all of it makes sense. */
export function unpack(s) {
  if (!s || typeof s !== 'object' || !Array.isArray(s.d) || s.d.length !== 19) return null;
  if (![0, 1].includes(s.t) || !['w', 'b'].includes(s.c) || !['board', 'waiting', 0, 1].includes(s.q) || ![null, 0, 1].includes(s.win)) return null;
  if (!pair(s.due, 99) || !pair(s.wins, 9999) || !whole(s.n, 9999) || !whole(s.pts, 99)) return null;
  const table = Table.fresh();
  for (const [i, p] of s.d.entries()) {
    const d = table.discs[i];
    if (p === 0) { d.on = false; continue; }
    if (!Array.isArray(p) || p.length !== 2 || !p.every((v) => Number.isInteger(v) && Math.abs(v) <= HALF * FINE)) return null;
    d.x = p[0] / FINE;
    d.y = p[1] / FINE;
  }
  const left = (kind) => table.discs.filter((d) => d.on && d.kind === kind).length;
  if ((s.q === 'board') !== (left('q') === 1)) return null;
  const game = new Game();
  Object.assign(game, { turn: s.t, colour: [s.c, s.c === 'w' ? 'b' : 'w'], left: { w: left('w'), b: left('b') }, queen: s.q, due: [...s.due], strokes: s.n, winner: s.win });
  if (s.win !== null) game.points = s.pts;
  if (s.win === null && (!game.left.w || !game.left.b)) return null;
  return { table, game, wins: [...s.wins] };
}
/** Reads { b: board number, base, shot, end }; null if any of it is wrong. */
export function readStroke(m) {
  if (!m || !whole(m.b, 9999)) return null;
  const base = unpack(m.base);
  if (!base || base.game.winner !== null) return null;
  let shot = null;
  if (m.shot) {
    const { x, vx, vy } = m.shot;
    if (![x, vx, vy].every(Number.isFinite) || Math.abs(x) > REACH || Math.hypot(vx, vy) > TOP_SPEED + 1) return null;
    shot = { x, vx, vy };
  }
  const end = shot && m.end ? unpack(m.end) : null;
  if (end && end.game.strokes !== base.game.strokes + 1) return null;
  return { b: m.b, base: m.base, shot, end: end ? m.end : null };
}
/** Plays a stroke out at once, for a page that was reloaded in the middle of it. */
export function finish(stroke) {
  if (!stroke.shot || stroke.end) return stroke;
  const { table, game, wins } = unpack(stroke.base);
  push(table, stroke.shot, game.turn ? -1 : 1);
  score(table, game, table.settle());
  if (game.winner !== null) wins[game.winner]++;
  return { ...stroke, end: pack(table, game, wins) };
}
/** How far along a stroke is: later boards first, then later strokes, then whether it has been shot. */
export const reached = (s) => (s ? s.b * 1e6 + s.base.n * 2 + (s.shot ? 1 : 0) : -1);
/** Do two packed boards show the same position? Allows a hair's breadth. */
export function same(a, b) {
  const { d: d1, ...r1 } = a;
  const { d: d2, ...r2 } = b;
  return d1.every((p, i) => (p === 0 || d2[i] === 0 ? p === d2[i] : Math.abs(p[0] - d2[i][0]) < 20 && Math.abs(p[1] - d2[i][1]) < 20))
    && JSON.stringify(Object.entries(r1).sort()) === JSON.stringify(Object.entries(r2).sort());
}
