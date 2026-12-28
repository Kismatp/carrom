import test from 'node:test';
import assert from 'node:assert/strict';
import { openRoom } from '../src/net.js';
import { Game } from '../src/rules.js';
import { thinkNow } from '../src/ai.js';
import { fresh, pack, unpack, readStroke, finish, reached, same, shotOf } from '../src/sync.js';
import { rng } from './play.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const first = (b = 0, wins = [0, 0]) => ({ b, base: pack(fresh(b, 'TEST5'), new Game(b % 2), wins), shot: null, end: null });

test('a board survives being packed, sent and unpacked', () => {
  const s = JSON.parse(JSON.stringify(first(3)));
  const { table, game, wins } = unpack(s.base);
  assert.ok(same(pack(table, game, wins), s.base));
  assert.deepEqual(pack(table, game, wins), s.base);
});

test('nonsense from the other side is refused', () => {
  const good = first();
  good.shot = shotOf(0, -1.5, 1);
  assert.ok(readStroke(good));
  const broken = [
    null, {}, { ...good, b: -1 }, { ...good, base: null }, { ...good, base: { ...good.base, d: [] } },
    { ...good, base: { ...good.base, t: 2 } }, { ...good, base: { ...good.base, q: 1 } }, { ...good, base: { ...good.base, win: 0 } },
    { ...good, base: { ...good.base, d: good.base.d.map(() => [9e9, 0]) } }, { ...good, base: { ...good.base, d: good.base.d.map(() => 0) } },
    { ...good, shot: { x: 90, vx: 0, vy: -100 } }, { ...good, shot: { x: 0, vx: 0, vy: -9000 } }, { ...good, shot: { x: 0, vx: null, vy: 'a' } },
    { ...good, end: good.base },
  ];
  broken.forEach((m, i) => assert.equal(readStroke(m) === null || (i === 0 && !m), true, `case ${i}`));
});

/** In-memory channel that loses messages and delivers each one twice. */
function network(loss) {
  const buses = new Set();
  return (_topic, { onText, onUp }) => {
    const bus = {
      publish(raw) {
        assert.ok(raw.length < 4000, `message of ${raw.length}`);
        for (const b of buses) for (let i = 0; i < 2; i++) if (Math.random() >= loss) setTimeout(() => b.onText(raw), Math.random() * 6);
      },
      onText, check() {}, close: () => buses.delete(bus),
    };
    buses.add(bus);
    setTimeout(onUp, 1);
    return bus;
  };
}

test('two phones play whole boards in step while half the messages are lost', async () => {
  const net = network(0.5);
  const make = (role, me) => {
    const p = { me, last: role === 'host' ? first() : null, ends: new Map(), r: rng(me + 5) };
    p.play = () => {
      const at = p.last && (p.last.end ?? p.last.base);
      if (!at || p.last.b > 1) return;
      const { table, game, wins } = unpack(at);
      if (game.winner !== null) { if (me === 0) p.take(first(p.last.b + 1, wins)); return; }
      if (game.turn !== me) return;
      const s = thinkNow(table, game, 2, me ? -1 : 1, p.r);
      p.take({ b: p.last.b, base: at, shot: shotOf(s.x, s.angle, s.power), end: null });
    };
    p.take = (s) => {
      p.last = finish(s);
      if (p.last.end) p.ends.set(`${p.last.b}-${p.last.end.n}`, p.last.end);
      p.room?.send({ t: 'state', ...p.last });
      setTimeout(p.play, 1);
    };
    p.room = openRoom({
      role, token: role, code: 'TEST5', beatMs: 15, silentMs: 5000, quietMs: 5000, makeBus: net,
      getState: () => p.last ?? {}, onState() {},
      onMessage: (m) => { const s = m.t === 'state' && readStroke(m); if (s && reached(s) > reached(p.last)) p.take(s); },
    });
    return p;
  };
  const a = make('host', 0);
  const b = make('guest', 1);
  setTimeout(a.play, 30);
  for (let i = 0; i < 1500 && !(a.last?.b === 2 && b.last?.b === 2); i++) await wait(20);
  a.room.close();
  b.room.close();
  assert.equal(a.last.b, 2);
  assert.equal(b.last.b, 2);
  assert.deepEqual(a.last.base.wins, b.last.base.wins);
  assert.equal(a.last.base.wins[0] + a.last.base.wins[1], 2);
  let both = 0;
  for (const [k, end] of a.ends) if (b.ends.has(k)) { both++; assert.deepEqual(b.ends.get(k), end); }
  assert.ok(both > 20, `${both} strokes seen by both`);
});

test('an invited friend connects, and a third person is refused', async () => {
  const net = network(0);
  const join = (role, token) => {
    const p = { states: [] };
    p.room = openRoom({ role, token, code: 'TEST5', beatMs: 20, silentMs: 300, quietMs: 100, makeBus: net, getState: () => ({}), onMessage: (m) => { p.heard = m.t; }, onState: (s, why) => p.states.push(why ? `${s}:${why}` : s) });
    return p;
  };
  const guest = join('guest', 'G');
  await wait(180);
  assert.deepEqual(guest.states, ['searching', 'quiet']);
  const host = join('host', 'H');
  await wait(100);
  assert.equal(guest.states.at(-1), 'connected');
  const third = join('guest', 'T');
  await wait(100);
  assert.equal(third.states.at(-1), 'failed:full');
  host.room.close();
  await wait(50);
  assert.equal(guest.heard, 'bye');
  guest.room.close();
});
