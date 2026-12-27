import test from 'node:test';
import assert from 'node:assert/strict';
import { board } from './play.js';

test('whole boards finish, and the coins on the board always match the score', () => {
  for (let seed = 1; seed <= 4; seed++) {
    const { table, game } = board([1, 2], seed);
    assert.notEqual(game.winner, null);
    const on = (k) => table.discs.filter((d) => d.on && d.kind === k).length;
    assert.deepEqual([on('w'), on('b'), on('q')], [game.left.w, game.left.b, game.queen === 'board' ? 1 : 0]);
  }
});
