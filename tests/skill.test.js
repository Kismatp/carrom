import test from 'node:test';
import assert from 'node:assert/strict';
import { board } from './play.js';

test('grandmother beats the schoolboy, and quickly', () => {
  let turns = 0;
  for (let seed = 1; seed <= 4; seed++) { const r = board([0, 4], seed); assert.equal(r.game.winner, 1); turns += r.turns[1]; }
  assert.ok(turns / 4 < 9, `${turns / 4} turns`);
});
