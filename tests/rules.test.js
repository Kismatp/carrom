import test from 'node:test';
import assert from 'node:assert/strict';
import { Table, HALF, POCKET, BASE, STRIKER, COIN } from '../src/physics.js';
import { Game, PER_SIDE, QUEEN } from '../src/rules.js';

const total = (g) => g.left.w + g.left.b;

test('the board starts with nine of each colour round one queen, none overlapping', () => {
  const t = Table.fresh(0.3);
  const n = (k) => t.discs.filter((d) => d.on && d.kind === k).length;
  assert.deepEqual([n('w'), n('b'), n('q')], [9, 9, 1]);
  for (const d of t.discs) if (d.on) assert.ok(t.free(d.x, d.y, d.r - 0.02, d));
});
test('a full power break keeps every disc on the board or in a pocket, and it all stops', () => {
  for (let i = 0; i < 12; i++) {
    const t = Table.fresh(i);
    t.place(i - 6, 1);
    t.shoot(-Math.PI / 2 + (i - 6) * 0.03, 1);
    const went = t.settle();
    assert.ok(!t.moving);
    for (const d of t.discs) if (d.on) assert.ok(Math.abs(d.x) <= HALF - d.r + 1e-6 && Math.abs(d.y) <= HALF - d.r + 1e-6);
    assert.equal(t.discs.filter((d) => d.on).length + went.length, 20);
    for (const d of t.discs) if (d.on) assert.ok(t.free(d.x, d.y, d.r - 0.1, d), 'discs overlap at rest');
  }
});
test('hits never create energy, and the same shot always gives the same result', () => {
  const run = () => { const t = Table.fresh(1); t.place(3, 1); t.shoot(-1.6, 0.9); let e = Infinity; while (t.moving) { t.step(); const now = t.discs.reduce((a, d) => a + d.m * (d.vx ** 2 + d.vy ** 2), 0); assert.ok(now <= e + 1e-6); e = now; } return t.discs.map((d) => [d.on, d.x, d.y]); };
  assert.deepEqual(run(), run());
});
test('a coin rolled at a pocket drops, and one beside it does not', () => {
  const roll = (vy) => { const t = new Table(); const c = { id: 0, kind: 'w', x: 20, y: 20, vx: 60, vy, r: COIN.r, m: COIN.m, on: true }; t.discs = [c]; return t.settle(); };
  assert.deepEqual(roll(60), ['w']);
  assert.deepEqual(roll(20), []);
  assert.ok(POCKET.r > COIN.r);
});
test('the striker cannot be placed on a coin, and finds the nearest gap', () => {
  const t = Table.fresh(0);
  Object.assign(t.discs[1], { x: 4, y: BASE });
  assert.equal(t.place(4, 1), false);
  const x = t.openNear(4, 1);
  assert.ok(Math.abs(x - 4) < 5 && Math.abs(x - 4) >= COIN.r + STRIKER.r);
});
test('pocketing your own coin earns another turn, a miss or the other colour does not', () => {
  const g = new Game();
  assert.ok(g.stroke(['w']).again); assert.equal(g.turn, 0);
  assert.ok(!g.stroke([]).again); assert.equal(g.turn, 1);
  assert.ok(!g.stroke(['w']).again); assert.deepEqual(g.left, { w: 7, b: 9 }); assert.equal(g.turn, 0);
});
test('pocketing the striker gives back this stroke and one more, and ends the turn', () => {
  const g = new Game();
  g.stroke(['w', 'w']);
  const r = g.stroke(['w', 's']);
  assert.deepEqual(r.back, ['w', 'w']); assert.equal(g.left.w, 8); assert.equal(g.turn, 1);
});
test('a penalty with nothing to give is paid from the next coin', () => {
  const g = new Game();
  g.stroke(['s']); assert.equal(g.left.w, 9);
  g.stroke([]);
  const r = g.stroke(['w', 'w']);
  assert.deepEqual(r.back, ['w']); assert.equal(g.left.w, 8);
});
test('the queen needs a coin first and a cover after, or she goes back', () => {
  let g = new Game();
  assert.deepEqual(g.stroke(['q']).back, ['q']); assert.equal(g.turn, 1);
  g = new Game(); g.stroke(['w']);
  assert.ok(g.stroke(['q']).again); assert.equal(g.queen, 'waiting');
  g.stroke(['w']); assert.equal(g.queen, 0);
  g = new Game(); g.stroke(['w']); g.stroke(['q']);
  assert.deepEqual(g.stroke([]).back, ['q']); assert.equal(g.queen, 'board'); assert.equal(g.turn, 1);
  g = new Game(); assert.ok(g.stroke(['q', 'w']).again); assert.equal(g.queen, 0);
});
test('the last coin cannot go before the queen', () => {
  const g = new Game(); g.left.w = 1;
  const r = g.stroke(['w']);
  assert.deepEqual(r.back, ['w']); assert.equal(g.winner, null); assert.equal(g.turn, 1);
  g.left.w = 1; g.queen = 1; // black shoots white's last coin in for them
  g.stroke(['w']); assert.equal(g.winner, 0); assert.equal(g.points, PER_SIDE);
});
test('the winner scores what the other has left, plus the queen if they covered her', () => {
  const g = new Game(); g.left.w = 1; g.left.b = 4; g.queen = 'waiting';
  g.stroke(['w']); assert.equal(g.winner, 0); assert.equal(g.points, 4 + QUEEN); assert.equal(total(g), 4);
});
