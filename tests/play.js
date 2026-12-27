// Two computer players and no pictures: used to check that boards finish and that skill matters.
import { Table } from '../src/physics.js';
import { Game } from '../src/rules.js';
import { thinkNow } from '../src/ai.js';

export function rng(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function board(levels, seed, first = seed % 2) {
  const r = rng(seed);
  const table = Table.fresh(r() * 6);
  const game = new Game(first);
  const n = { fouls: 0, turns: [0, 0], strokes: [0, 0], slowest: 0 };
  let last = -1;
  while (game.winner === null && game.strokes < 400) {
    const p = game.turn;
    const side = p ? -1 : 1;
    if (p !== last) n.turns[(last = p)]++;
    n.strokes[p]++;
    const t0 = performance.now();
    const shot = thinkNow(table, game, levels[p], side, r);
    n.slowest = Math.max(n.slowest, performance.now() - t0);
    table.place(shot.x, side);
    table.shoot(shot.angle, shot.power);
    const { back, news } = game.stroke(table.settle());
    table.striker.on = false;
    if (news.includes('foul')) n.fouls++;
    for (const k of back) table.respot(k);
  }
  return { table, game, ...n };
}
