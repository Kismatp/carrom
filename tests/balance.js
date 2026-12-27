// `node tests/balance.js 0 4 10`: level 0 against level 4, ten boards.
import { board } from './play.js';
const [a = 0, b = 4, n = 10] = process.argv.slice(2).map(Number);
let wins = 0; let turns = 0; let strokes = 0; let fouls = 0; let points = 0; let slow = 0; let endless = 0;
for (let i = 1; i <= n; i++) {
  const r = board([a, b], i);
  if (r.game.winner === null) endless++; else { wins += r.game.winner === 1; points += r.game.points; }
  turns += r.turns[1]; strokes += r.strokes[0] + r.strokes[1]; fouls += r.fouls; slow = Math.max(slow, r.slowest);
}
console.log(`level ${a} v ${b}: second wins ${wins}/${n}, its turns per board ${(turns / n).toFixed(1)}, strokes ${(strokes / n).toFixed(0)}, fouls ${(fouls / n).toFixed(1)}, points ${(points / n).toFixed(1)}, slowest think ${slow.toFixed(0)} ms, endless ${endless}`);
