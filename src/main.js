import '@fontsource/rozha-one/400.css';
import '@fontsource/hind/500.css';
import '@fontsource/hind/700.css';
import '@fontsource/kalam/700.css';
import './style.css';
import { Table, REACH, STEP, TOP_SPEED } from './physics.js';
import { Game } from './rules.js';
import { think } from './ai.js';
import { firstTouch, steady } from './aim.js';
import { View } from './view.js';
import { Sound } from './audio.js';
import { REGULARS, FRIEND } from './people.js';
import { CODE_LENGTH, cleanCode, openRoom, randomCode } from './net.js';
import { finish as playOut, fresh, pack, push, reached, readStroke, same, score, shotOf, unpack } from './sync.js';

const $ = (id) => document.getElementById(id);
const sound = new Sound();
const QUIET = 20; // seconds between jokes, at least
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let view;
let screen = 'loading';
let table;
let game;
let rival = null; // one of REGULARS, or null for two people
let room = null; // online only, see enterRoom
let level = 0;
let phase = 'idle'; // aim, think (computer), wait (friend online), reach, roll, done
let clock = 0; // seconds in this phase
let slide = 0; // striker position, -1 to 1
let aim = null; // { angle, power, path }
let drag = null;
let keyAim = null;
let heading = 0; // where the striker points, kept until the shot
let run = 0; // coins the opponent has pocketed in a row
let said = new Set(); // moments already joked about on this board
let saidAt = 0;
let greeted = null;
let went = [];
let wentDiscs = [];
let mind = null;
let plan = null;
let ending = null;
let boards = 0;
let taught = false;

const keep = {
  get(k, or) { try { return JSON.parse(localStorage.getItem(k)) ?? or; } catch { return or; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } },
};
const book = keep.get('carrom-book', {}); // id: [boards you won, boards they won]
taught = keep.get('carrom-taught-aim', false);
let jokes = keep.get('carrom-jokes', true);
const tally = (id) => (book[id] ??= [0, 0]);
const open = (i) => i === 0 || tally(REGULARS[i - 1].id)[0] > 0;

const show = (name) => { screen = name; document.body.dataset.screen = name; };
const side = (p = game.turn) => (p ? -1 : 1);
const human = (p = game.turn) => (room ? p === room.me : !rival || p === 0);
const facing = () => ((room ? room.me : !rival && game.turn) ? -1 : 1); // the far player sees left and right swapped
const cups = (n) => `${n} ${n === 1 ? 'cup' : 'cups'} of tea`;

// ---- words on screen ----
let toastTimer;
function toast(text, time = 2600) {
  clearTimeout(toastTimer);
  $('toast').textContent = text;
  $('toast').classList.add('on');
  if (time) toastTimer = setTimeout(() => $('toast').classList.remove('on'), time);
}
const hush = () => { clearTimeout(toastTimer); $('toast').classList.remove('on'); };
let bubbleTimer;
let laugher;
let greeter;
/** One joke for each kind of moment on a board, and never two close together. */
function say(moment, must = false) {
  if (!rival || !jokes || said.has(moment) || (!must && performance.now() - saidAt < QUIET * 1000)) return;
  const line = sound.say(rival.id, moment);
  if (!line) return;
  said.add(moment);
  saidAt = performance.now();
  $('bubble').textContent = line.text;
  $('bubble').lang = 'ne';
  $('bubble').classList.add('on');
  view.rival.talk = line.length;
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => $('bubble').classList.remove('on'), line.length * 1000 + 700);
  if (moment === 'win') { clearTimeout(laugher); laugher = setTimeout(() => { if (screen !== 'menu') sound.play('laugh-' + rival.laugh, 0.5); }, line.length * 1000 + 60); }
}
function seats() {
  const near = room ? room.me : rival ? 0 : game.turn;
  [['near', near], ['far', 1 - near]].forEach(([id, p]) => {
    const el = $(id);
    el.querySelector('.who').textContent = room ? (human(p) ? 'You' : 'Friend') : rival ? (p ? rival.name : 'You') : `Player ${p + 1}`;
    el.querySelector('.coin').className = `coin ${game.mine(p)}`;
    el.querySelector('.left').textContent = room?.state === 'lost' && !human(p) ? 'Reconnecting' : `${game.left_(p)} left`;
    el.classList.toggle('on', game.turn === p && game.winner === null);
    el.classList.toggle('crowned', game.queen === p || (game.queen === 'waiting' && game.turn === p));
  });
}
const turnFlag = (v) => { document.body.dataset.turn = v; };

// ---- a board ----
function start(who) {
  sound.unlock();
  rival = who;
  level = REGULARS.indexOf(who);
  if (view.rival?.look !== who) view.sit(who);
  if (who) sound.meet(who.id);
  view.face(0);
  lay(Table.fresh(Math.random() * 6), new Game(boards++ % 2));
  clearTimeout(greeter);
  greeter = setTimeout(() => { if (screen === 'play' && game.strokes === 0 && greeted !== rival) { greeted = rival; say('greet', true); } }, 900);
  nextTurn();
}
function lay(t, g) {
  table = t;
  game = g;
  view.deal(table);
  ending = null;
  said = new Set();
  run = 0;
  aim = drag = keyAim = null;
  went = [];
  wentDiscs = [];
  slide = 0;
  hush();
  $('bubble').classList.remove('on');
  show('play');
}
function nextTurn() {
  clock = 0;
  aim = drag = keyAim = null;
  heading = (-Math.PI / 2) * side();
  view.hideAim();
  seats();
  if (human()) {
    phase = 'aim';
    slide = Math.max(-1, Math.min(1, table.openNear(slide * REACH, side()) / REACH));
    place();
    turnFlag('mine');
    if (!taught) toast('Pull back for power, move sideways to aim, let go to shoot', 0);
    else if (!rival && !room) toast(`Player ${game.turn + 1}: ${game.mine() === 'w' ? 'light' : 'dark'} coins`, 1600);
    else if (game.strokes === 0) toast(`You play the ${game.mine() === 'w' ? 'light' : 'dark'} coins. Break!`);
  } else if (room) {
    phase = 'wait';
    turnFlag('theirs');
    table.striker.on = false;
    room.ghost = null;
    view.reach(0, 0);
    if (game.strokes === 0) toast('Your friend breaks');
  } else {
    phase = 'think';
    turnFlag('theirs');
    table.striker.on = false;
    mind = think(table.copy(), game, level, side());
    plan = null;
    view.rival.feel('think', 9);
  }
  if (room) catchUp();
}
let fits = true;
function place() {
  fits = table.place(slide * REACH, side());
  $('slide').value = slide * facing();
  if (aim) setAim(aim.angle, aim.power); else view.showAim(table.striker, null, fits);
}
function setAim(angle, power) {
  // Forwards only, as the rules say.
  const s = side();
  if (Math.sin(angle) * -s < 0.035) angle = Math.cos(angle) >= 0 ? -s * 0.035 : -s * (Math.PI - 0.035);
  heading = angle;
  aim = { angle, power, path: firstTouch(table, table.striker.x, table.striker.y, angle) };
  view.showAim(table.striker, aim, fits);
}
function shoot(angle, power, sent) {
  if (sent) push(table, sent, side()); else table.shoot(angle, power);
  phase = 'roll';
  clock = 0;
  view.hideAim();
  sound.play('strike', 0.25 + power * 0.7);
  if (game.strokes === 0) view.shake = calm ? 0 : 0.5 * power;
  aim = drag = keyAim = null;
}
function letGo() {
  const a = aim ?? keyAim;
  if (!a || a.power < 0.05) { if (a) setAim(heading, 0); return; } // pushed back to cancel; the aim stays
  if (!fits) { setAim(heading, 0); toast('A coin is under the striker. Move it along the line'); return; }
  if (!taught) { taught = true; keep.set('carrom-taught-aim', true); hush(); }
  turnFlag('wait');
  let sent = null;
  if (room) {
    sent = shotOf(table.striker.x, a.angle, a.power);
    tell({ b: room.board, base: pack(table, game, room.wins), shot: sent, end: null });
  }
  shoot(a.angle, a.power, sent);
}
const owner = (kind, me) => (kind === 'q' ? me : game.colour.indexOf(kind));
function settled() {
  const me = game.turn;
  const { returned, news } = score(table, game, went);
  for (const d of wentDiscs) if (d.kind !== 's') view.collect(d.id, owner(d.kind, me));
  for (const d of returned) view.giveBack(d.id);
  went = [];
  wentDiscs = [];
  const has = (n) => news.includes(n);
  const mine = human(me);
  const name = room ? 'Your friend' : rival ? rival.name : `Player ${me + 1}`;
  const face = view.rival;
  if (room) {
    if (has('win')) room.wins[game.winner]++;
    const done = { ...room.last, end: pack(table, game, room.wins) };
    if (mine) tell(done); else { room.last = done; saveRoom(); }
  }

  if (has('win')) return finish();
  if (has('early')) toast('The queen must go before the last coin');
  else if (has('foul')) toast(mine ? 'Striker in the pocket. One coin goes back' : `${name} lost the striker. One coin goes back`);
  else if (has('queen')) toast(mine ? 'The queen! Pocket one of your own now to keep her' : `${name} has the queen, and needs one more to keep her`, 3400);
  else if (has('cover')) toast(mine ? 'The queen is yours' : `${name} keeps the queen`);
  else if (has('queenBack')) toast('Not covered. The queen goes back');
  else if (has('opp')) toast(mine ? 'That one was theirs' : 'That one was yours');

  // Faces react to every shot; jokes are kept for the moments worth one.
  if (face) {
    run = !mine && (has('own') || has('cover')) ? run + 1 : 0;
    if (mine) {
      if (has('foul')) { face.feel('glad'); say('foul'); } else if (has('own') || has('cover')) { face.feel(has('cover') ? 'wow' : 'sad', 1.6); if (game.left_(0) === 1 && Math.random() < 0.5) say('close'); }
    } else if (has('foul')) { face.feel('sad'); say('oops'); } else if (has('cover')) { face.feel('glad'); say('queen'); } else if (has('own')) { face.feel('glad', 1.6); if (run === 3) say('streak'); } else face.feel('sad', 1.4);
  }
  nextTurn();
}
function finish() {
  phase = 'done';
  clock = 0;
  turnFlag('wait');
  hush();
  seats();
  const won = game.winner === (room?.me ?? 0);
  if (rival) {
    tally(rival.id)[won ? 0 : 1]++;
    keep.set('carrom-book', book);
  }
  if (view.rival) {
    view.rival.feel(won ? 'sad' : 'glad', 12);
    say(won ? 'lose' : 'win', true);
  }
  if (won || !(rival || room)) sound.play('clap', 0.6);
  ending = 2.6;
}
function results() {
  const won = game.winner === (room?.me ?? 0);
  const loser = 1 - game.winner;
  const covered = game.queen === game.winner;
  if (rival) {
    $('o-title').textContent = won ? `You beat ${rival.name}!` : `${rival.name} wins`;
    const [w, l] = tally(rival.id);
    const owed = w - l;
    $('o-tea').textContent = (won ? 'One more cup in the book. ' : 'The tea is on you. ') + (owed > 0 ? `${rival.name} owes you ${cups(owed)}.` : owed < 0 ? `You owe ${rival.name} ${cups(-owed)}.` : 'The two of you are even.');
    const up = REGULARS[level + 1];
    $('next').textContent = won && up ? `Play ${up.name} next` : won ? 'Play again' : 'Play again, for the tea';
  } else if (room) {
    const [w, l] = room.me ? [room.wins[1], room.wins[0]] : room.wins;
    $('o-title').textContent = won ? 'You win!' : 'Your friend wins';
    $('o-tea').textContent = `${won ? 'Your friend buys the tea.' : 'The tea is on you.'} Boards won: you ${w}, friend ${l}.`;
    $('next').textContent = 'Play again';
  } else {
    $('o-title').textContent = `Player ${game.winner + 1} wins!`;
    $('o-tea').textContent = `Player ${loser + 1} buys the tea.`;
    $('next').textContent = 'Play again';
  }
  $('o-coins').textContent = game.left_(loser);
  $('o-queen').textContent = covered ? '3' : '0';
  $('o-points').textContent = game.points;
  sound.play('pour', 0.7);
  setTimeout(() => sound.play('clink', 0.7), 2300);
  show('over');
  overNote();
  $('over').scrollTop = 0;
  $('next').focus({ preventScroll: true });
}
function menu() {
  leaveRoom();
  view.face(0);
  show('menu');
  turnFlag('wait');
  clearTimeout(laugher);
  sound.voice?.stop();
  view.reach(0, 0);
  const upTo = REGULARS.findIndex((r, i) => open(i) && tally(r.id)[0] === 0);
  const next = upTo < 0 ? REGULARS.length - 1 : upTo;
  $('regulars').replaceChildren(...REGULARS.map((r, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    const [w, l] = tally(r.id);
    const name = document.createElement('b');
    name.lang = 'ne';
    name.textContent = r.name;
    const about = document.createElement('span');
    about.textContent = open(i) ? r.about : `Beat ${REGULARS[i - 1].name} first.`;
    const score = document.createElement('span');
    score.className = 'tally';
    score.textContent = w + l ? `${w} – ${l}` : '';
    score.title = 'You – them';
    b.append(name, about, score);
    b.className = `row${i === next ? ' next' : ''}`;
    b.disabled = !open(i);
    b.onclick = () => start(r);
    b.onpointerenter = () => { if (open(i) && view.rival?.look !== r) view.sit(r); };
    li.append(b);
    return li;
  }));
  const owed = Object.values(book).reduce((a, [w, l]) => a + w - l, 0);
  $('sum').textContent = owed > 0 ? `The shop owes you ${cups(owed)}` : owed < 0 ? `You owe ${cups(-owed)}` : '';
  if (!rival || !open(REGULARS.indexOf(rival)) || view.rival?.look !== REGULARS[next]) view.sit(REGULARS[next]);
  table = Table.fresh(0.4);
  game = new Game();
  view.deal(table);
  view.hideAim();
  phase = 'idle';
}
function pause(on) {
  $('jokes').hidden = !rival;
  if (on && screen === 'play') { show('pause'); if (sound.ctx) sound.ctx.suspend(); drag = null; $('resume').focus({ preventScroll: true }); $('paused').scrollTop = 0; } else if (!on && screen === 'pause') { show('play'); sound.unlock(); if (phase === 'aim') { turnFlag('mine'); place(); if (aim) setAim(heading, 0); } if (room) catchUp(); }
}

// ---- online ----
// The 6x5 game's rooms (net.js) carry the messages; sync.js says what is in them.
// Player 0 made the room and player 1 joined it. Each side plays every shot on its own table.
const ROOM_KEY = 'carrom-room';
const PROBLEMS = { full: 'That table already has two players.', offline: 'Could not reach the online service. Check your internet and try again.' };
const setHash = (code) => history.replaceState(null, '', code ? `#${code}` : location.pathname + location.search);

function enterRoom(role, code, old = null) {
  leaveRoom();
  rival = null;
  const mine = { role, code, token: old?.token ?? randomCode(16), me: role === 'host' ? 0 : 1, state: 'opening', wins: [0, 0], board: -1, last: null, news: null, ghost: null, link: null };
  room = mine;
  const saved = old && readStroke(old.last);
  if (saved) mine.last = playOut(saved);
  else if (role === 'host') mine.last = firstStroke(0);
  setHash(code);
  mine.link = openRoom({
    role, code, token: mine.token, resumed: !!saved, getState: () => mine.last ?? {},
    onState: (state, why) => { if (room === mine) roomState(state, why); },
    onMessage: (m) => { if (room === mine) roomMessage(m); },
  });
  saveRoom();
  keepAwake();
  if (saved) sitDown(); else lobby();
}
const firstStroke = (b) => ({ b, base: pack(fresh(b, room.code), new Game(b % 2), room.wins), shot: null, end: null });
/** Our newest stroke: keep it, and send it at once. It is also repeated every two seconds. */
function tell(stroke) {
  room.last = stroke;
  saveRoom();
  room.link.send({ t: 'state', ...stroke });
}
function saveRoom() {
  if (!room || room.state === 'left') return;
  const { role, code, token, last } = room;
  try { sessionStorage.setItem(ROOM_KEY, JSON.stringify({ role, code, token, last })); } catch { /* private window */ }
}
function forgetRoom() {
  try { sessionStorage.removeItem(ROOM_KEY); } catch { /* private window */ }
  setHash('');
}
function leaveRoom() {
  if (!room) return;
  room.link?.close();
  room = null;
  awake?.release();
  forgetRoom();
}
/** From an invite link, or after a reload. */
function followLink(code) {
  let old = null;
  try { old = JSON.parse(sessionStorage.getItem(ROOM_KEY)); } catch { /* none */ }
  if (old?.code === code && old.token) enterRoom(old.role === 'host' ? 'host' : 'guest', code, old);
  else enterRoom('guest', code);
}
addEventListener('hashchange', () => { const code = cleanCode(location.hash); if (view && code.length === CODE_LENGTH && code !== room?.code) followLink(code); });

// A sleeping phone drops the connection, so keep the screen on.
let awake = null;
async function keepAwake() {
  if (!room || document.hidden || awake) return;
  try {
    awake = await navigator.wakeLock?.request('screen');
    awake?.addEventListener('release', () => { awake = null; });
    if (!room) awake?.release();
  } catch { /* not allowed, for example on low battery */ }
}
document.addEventListener('visibilitychange', keepAwake);

function roomState(state, why) {
  const before = room.state;
  room.state = state;
  if (state === 'failed') { room.link = null; leaveRoom(); if (screen !== 'lobby') menu(); return lobby(PROBLEMS[why]); }
  if (screen === 'lobby') { if (state === 'connected' && room.last) sitDown(); else lobby(); return; }
  if (state === 'lost') toast('The connection dropped. Trying again');
  if (state === 'connected' && before === 'lost') toast('Your friend is here');
  seats();
}
// These come from another person's phone, so each is checked before use.
function roomMessage(m) {
  if (m.t === 'state') {
    const s = readStroke(m);
    if (!s) return;
    if (!room.last) { room.last = s; saveRoom(); return sitDown(); }
    if (reached(s) >= reached(room.news)) room.news = s;
    if (screen === 'over') overNote();
    catchUp();
  } else if (m.t === 'aim') {
    if (phase === 'wait' && m.b === room.board && m.n === game.strokes && Number.isFinite(m.x) && Math.abs(m.x) <= REACH && Number.isFinite(m.a)) room.ghost = { x: m.x, a: m.a, at: room.ghost?.at ?? m.x };
  } else if (m.t === 'bye') {
    room.link.close();
    room.state = 'left';
    forgetRoom();
    if (screen === 'over') overNote(); else { hush(); turnFlag('wait'); lobby(); }
  }
}
function sitDown() {
  sound.unlock();
  if (view.rival?.look !== FRIEND) view.sit(FRIEND);
  view.face(room.me);
  hush();
  const s = room.last;
  if (s.shot && !s.end) { load(s.base, s.b); seats(); return watchShot(s.shot); }
  load(s.end ?? s.base, s.b);
  carryOn();
}
/** Puts a packed board on the table. */
function load(packed, b) {
  const s = unpack(packed);
  room.wins = s.wins;
  if (room.board !== b) { room.board = b; lay(s.table, s.game); } else {
    game = s.game;
    s.table.discs.forEach((d, i) => Object.assign(table.discs[i], { x: d.x, y: d.y, vx: 0, vy: 0, on: d.on }));
    went = [];
    wentDiscs = [];
  }
  view.pile((kind) => owner(kind, game.queen === 'waiting' ? game.turn : game.queen));
}
function carryOn() {
  if (game.winner === null) return nextTurn();
  phase = 'done';
  turnFlag('wait');
  seats();
  ending = 0.4;
}
/** Acts on the newest thing the friend's phone said, once our own table is still. */
function catchUp() {
  const s = room.news;
  if (!s || screen !== 'play' || (phase !== 'aim' && phase !== 'wait')) return;
  room.news = null;
  const mine = room.last;
  if (reached(s) > reached(mine)) {
    if (s.b !== room.board || !same(s.base, pack(table, game, room.wins))) load(s.base, s.b);
    room.last = s.end ? { ...s, end: null } : s;
    saveRoom();
    seats();
    if (s.shot) watchShot(s.shot); else nextTurn();
  } else if (reached(s) === reached(mine) && s.end && mine.end && s.base.t !== room.me && !same(s.end, mine.end)) {
    // Should never happen; if it does, the table of whoever shot is the right one.
    room.last = s;
    load(s.end, s.b);
    carryOn();
  }
}
function watchShot({ x, vx, vy }) {
  const from = room.ghost?.at ?? 0;
  view.hideAim();
  hush();
  turnFlag('theirs');
  phase = 'reach';
  clock = Math.abs(from - x) < 1 ? 0.5 : 0; // their hand is already there
  plan = { x, from, angle: Math.atan2(vy, vx), power: Math.min(1, Math.hypot(vx, vy) / TOP_SPEED), sent: { x, vx, vy } };
}
/** Lets the friend see our hand move while we aim, three times a second at most. */
function showHand() {
  const now = `${table.striker.x.toFixed(1)} ${heading.toFixed(2)}`;
  if (now === room.hand || performance.now() - (room.handAt ?? 0) < 330 || room.state !== 'connected') return;
  room.hand = now;
  room.handAt = performance.now();
  room.link.send({ t: 'aim', b: room.board, n: game.strokes, x: +table.striker.x.toFixed(1), a: +heading.toFixed(2) });
}
function watchHand(dt) {
  const g = room.ghost;
  if (!g) return;
  g.at += (g.x - g.at) * (1 - Math.exp(-dt * 7));
  table.place(g.at, side());
  view.reach(table.striker.x, table.striker.y, g.a);
}
function again() {
  if (room.news && reached(room.news) > reached(room.last)) { show('play'); phase = 'wait'; return catchUp(); }
  const next = firstStroke(room.board + 1);
  load(next.base, next.b);
  tell(next);
  nextTurn();
}
function overNote() {
  const left = room?.state === 'left';
  $('next').hidden = left;
  $('o-note').textContent = left ? 'Your friend has left.' : room?.news && room.news.b > room.board ? 'Your friend wants another board.' : '';
}
function lobby(problem = '') {
  show('lobby');
  const host = room?.role === 'host';
  const left = room?.state === 'left';
  $('pick').hidden = !!room;
  $('table').hidden = !room || left;
  $('problem').textContent = problem;
  $('l-title').textContent = left ? 'Your friend left' : !room ? 'Play online' : host ? 'Invite your friend' : 'Joining the table';
  $('l-back').textContent = room && !left ? 'Cancel' : 'Back to the shop';
  if (!room || left) return;
  $('l-code').textContent = room.code;
  $('l-note').textContent = {
    slow: 'Your internet is slow or dropping out. Still trying to connect.',
    waiting: 'Send the link or the code, then come back to this page. The board starts when they join.',
    searching: 'Looking for your friend.',
    quiet: 'No answer yet. Ask your friend to open their Carrom page, and check the code. Still trying.',
  }[room.state] ?? 'Connecting.';
  $('share').hidden = !host;
  $('share').disabled = room.state !== 'waiting';
}
const SHARE = matchMedia('(pointer: coarse)').matches && navigator.share ? 'Share the link' : 'Copy the link';
$('share').textContent = SHARE;
$('share').onclick = async () => {
  const url = `${location.origin}${location.pathname}#${room.code}`;
  try {
    if (SHARE === 'Share the link') return await navigator.share({ title: 'Tea Shop Carrom', text: 'Play carrom with me. Loser pays for the tea.', url });
    await navigator.clipboard.writeText(url);
    $('share').textContent = 'Link copied';
  } catch (err) {
    if (err.name === 'AbortError') return;
    $('share').textContent = 'Send them the code above';
  }
  setTimeout(() => { $('share').textContent = SHARE; }, 2500);
};
$('online').onclick = () => { sound.unlock(); lobby(); };
$('invite').onclick = () => enterRoom('host', randomCode());
$('join').onsubmit = (e) => {
  e.preventDefault();
  const code = cleanCode($('code').value);
  if (code.length === CODE_LENGTH) { $('code').blur(); enterRoom('guest', code); } else $('problem').textContent = `Codes have ${CODE_LENGTH} letters and numbers.`;
};
$('l-back').onclick = menu;
// Whoever came by link has not tapped anything yet, and browsers allow sound only after a tap.
addEventListener('pointerdown', () => { if (screen !== 'pause') sound.unlock(); }, { once: true });

// ---- input ----
const stage = $('stage');
const ready = () => screen === 'play' && phase === 'aim';
stage.addEventListener('pointerdown', (e) => {
  if (!ready() || drag) return;
  const g = view.ground(e.clientX, e.clientY);
  const s = table.striker;
  // Dragging the line well away from the striker moves it; a drag from anywhere else aims.
  const move = Math.abs(g.y - s.y) < 2.6 && Math.abs(g.x) < REACH + 2 && Math.abs(g.x - s.x) > 6;
  // Full power is a third of the screen away, or less if the drag began near the bottom.
  const full = Math.max(90, Math.min(300, innerHeight * 0.36, innerHeight - e.clientY - 16));
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, top: e.clientY, at: e.timeStamp, speed: 0, full, move, trail: [] };
  keyAim = null;
  try { stage.setPointerCapture(e.pointerId); } catch { /* already gone */ }
  if (!move) { setAim(heading, 0); turnFlag('pull'); }
});
/** Sideways movement since the last event, slowed down when the hand is slow. */
function sideways(d, e) {
  const dx = e.clientX - d.x;
  const ms = Math.max(1, e.timeStamp - d.at);
  d.speed += (Math.abs(dx) / ms - d.speed) * Math.min(1, ms / 60);
  d.x = e.clientX;
  d.at = e.timeStamp;
  return dx * steady(d.speed);
}
stage.addEventListener('pointermove', (e) => {
  if (drag?.id !== e.pointerId || !ready()) return;
  const dx = sideways(drag, e);
  if (drag.move) return slideTo(slide + (dx * facing()) / view.scale() / REACH);
  // Aim and power are separate, so pulling harder never swings the aim.
  const turn = (Math.PI / 4 / (Math.min(innerWidth, innerHeight) * 0.45)) * dx;
  const pull = Math.max(0, Math.min(1, (e.clientY - drag.top - 14) / (drag.full - 14)));
  setAim(heading - turn, pull ** 1.4);
  drag.trail.push({ at: e.timeStamp, angle: aim.angle, power: aim.power });
});
const lift = (e, cancel) => {
  if (drag?.id !== e.pointerId) return;
  const { move: moved, trail } = drag;
  drag = null;
  if (!ready()) return;
  turnFlag('mine');
  if (moved) return;
  if (cancel) return setAim(heading, 0);
  // A finger rolls as it lifts: use the aim from just before that.
  const held = e.pointerType === 'touch' && trail.findLast((p) => p.at < e.timeStamp - 60);
  if (held && held.power > 0.05 && aim.power > 0.05) setAim(held.angle, held.power);
  letGo();
};
stage.addEventListener('pointerup', (e) => lift(e));
stage.addEventListener('pointercancel', (e) => lift(e, true));
function slideTo(x) { slide = Math.max(-1, Math.min(1, x)); place(); if (keyAim) setAim(keyAim.angle, keyAim.power); }
$('slide').addEventListener('input', () => { if (ready()) slideTo($('slide').value * facing()); });
// The slider is short, so it moves by how far the finger goes rather than jumping to it. A tap still jumps.
const rail = $('slider');
let grip = null;
rail.addEventListener('pointerdown', (e) => {
  if (!ready() || grip) return;
  e.preventDefault();
  grip = { id: e.pointerId, x: e.clientX, from: e.clientX, at: e.timeStamp, speed: 0, wide: $('slide').getBoundingClientRect().width };
  try { rail.setPointerCapture(e.pointerId); } catch { /* already gone */ }
});
rail.addEventListener('pointermove', (e) => {
  if (grip?.id !== e.pointerId || !ready()) return;
  if (Math.abs(e.clientX - grip.from) > 4) grip.moved = true;
  slideTo(slide + ((sideways(grip, e) * 2) / grip.wide) * facing());
});
rail.addEventListener('pointerup', (e) => {
  if (grip?.id !== e.pointerId) return;
  const box = $('slide').getBoundingClientRect();
  if (!grip.moved && ready()) slideTo((((e.clientX - box.left) / box.width) * 2 - 1) * facing());
  grip = null;
});
rail.addEventListener('pointercancel', () => { grip = null; });
const keys = new Set();
const PLAYKEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD'];
addEventListener('keydown', (e) => {
  if (e.target.id === 'code') return;
  if (screen === 'play' && (PLAYKEYS.includes(e.code) || e.code === 'Space')) { e.preventDefault(); if (document.activeElement !== document.body) document.activeElement.blur(); }
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Escape' || e.code === 'KeyP') pause(screen === 'play');
  if (e.code === 'KeyM') mute();
  if (e.code === 'Space' && ready() && keyAim) { aim = keyAim; letGo(); }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
document.addEventListener('visibilitychange', () => { if (document.hidden && !room) pause(true); });
addEventListener('contextmenu', (e) => { if (screen === 'play') e.preventDefault(); });
function steer(dt) {
  if (!PLAYKEYS.some((k) => keys.has(k)) || drag) return;
  const on = (a, b) => (keys.has(b) ? 1 : 0) - (keys.has(a) ? 1 : 0);
  const f = facing();
  keyAim ??= { angle: heading, power: 0.4 };
  keyAim.held = on('ArrowLeft', 'ArrowRight') ? (keyAim.held ?? 0) + dt : 0; // slow at first, for fine aim
  keyAim.angle += on('ArrowLeft', 'ArrowRight') * dt * Math.min(0.6, 0.03 + keyAim.held * 0.35);
  keyAim.power = Math.max(0.08, Math.min(1, keyAim.power + on('ArrowDown', 'ArrowUp') * dt * 0.4));
  const move = on('KeyA', 'KeyD') * f;
  keyAim.gliding = move ? (keyAim.gliding ?? 0) + dt : 0;
  if (move) { slide = Math.max(-1, Math.min(1, slide + move * dt * Math.min(0.6, 0.08 + keyAim.gliding * 0.6))); place(); }
  setAim(keyAim.angle, keyAim.power);
  keyAim.angle = aim.angle;
}
function mute() {
  sound.setMuted(!sound.muted);
  $('mute').setAttribute('aria-pressed', sound.muted);
  $('mute').setAttribute('aria-label', sound.muted ? 'Turn sound on' : 'Turn sound off');
}
function joking(on) {
  jokes = on;
  keep.set('carrom-jokes', on);
  $('jokes').textContent = on ? 'Turn off the jokes' : 'Turn on the jokes';
  if (!on) { sound.voice?.stop(); $('bubble').classList.remove('on'); }
}
joking(jokes);
$('jokes').onclick = () => joking(!jokes);
$('mute').onclick = mute;
$('pause').onclick = () => pause(true);
$('resume').onclick = () => pause(false);
$('leave').onclick = () => { sound.unlock(); menu(); };
$('shop').onclick = menu;
$('two').onclick = () => start(null);
$('next').onclick = () => { if (room) return again(); const won = rival && game.winner === 0; start(won && REGULARS[level + 1] ? REGULARS[level + 1] : rival); };

// ---- loop ----
let owed = 0;
function roll(dt) {
  for (owed += dt; owed >= STEP; owed -= STEP) {
    table.step();
    for (const e of table.events) {
      if (e.type === 'hit') sound.hit(e.v, e.a.kind === 's' || e.b.kind === 's');
      else if (e.type === 'wall') sound.wall(e.v);
      else { went.push(e.kind); wentDiscs.push(e.disc); view.pocketed(e); sound.play('drop', 0.9); setTimeout(() => sound.play('clack', 0.3, 0.8), 90); if (!calm) view.shake = Math.max(view.shake, 0.25); }
    }
    table.events.length = 0;
  }
}
function watch() {
  const r = view.rival;
  if (!r) return;
  const fast = table.discs.reduce((a, d) => (d.on && Math.hypot(d.vx, d.vy) > Math.hypot(a.vx, a.vy) ? d : a), table.striker);
  const at = phase === 'roll' || phase === 'reach' || phase === 'aim' ? fast : null;
  r.gaze.set(at ? at.x * view.way : 0, 0, at ? at.y * view.way + 68 : phase === 'think' ? 55 + Math.sin(clock * 2) * 12 : 66);
}
export function tick(dt) {
  if (screen === 'play') {
    clock += dt;
    if (phase === 'aim') {
      steer(dt);
      if (room) showHand();
    } else if (phase === 'wait') {
      watchHand(dt);
    } else if (phase === 'think') {
      const until = performance.now() + 5;
      while (!plan && performance.now() < until) { const r = mind.next(); if (r.done) plan = r.value; }
      if (plan && clock > 1.1) { phase = 'reach'; clock = 0; table.place(0, side()); view.rival.feel('calm', 0); }
    } else if (phase === 'reach') {
      const k = Math.min(1, clock / 0.55);
      const from = plan.from ?? 0;
      table.place(from + (plan.x - from) * k * k * (3 - 2 * k), side());
      view.reach(table.striker.x, table.striker.y, plan.angle);
      if (clock > 1.05) { table.place(plan.x, side()); view.rival.flick = 0.4; shoot(plan.angle, plan.power, plan.sent); }
    } else if (phase === 'roll') {
      if (!human() && clock > 0.35) view.reach(0, 0);
      roll(dt);
      if (!table.moving && clock > 0.5 && !view.dying.length) settled();
    } else if (phase === 'done' && ending !== null) {
      ending -= dt;
      if (ending <= 0) { ending = null; results(); }
    }
  }
  if (screen !== 'pause') { watch(); const shared = !rival && !room; view.update(dt, screen === 'menu' || (screen === 'lobby' && room?.state !== 'left') ? 'menu' : 'play', shared && phase !== 'roll' ? game.turn : view.seatNow ?? 0); if (phase !== 'roll') view.seatNow = shared ? game.turn : 0; }
}
let then = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - then) / 1000 || 0);
  then = now;
  if (!window.__hold) tick(dt);
}
addEventListener('resize', () => { view?.resize(); if (screen === 'pause') view.update(0, 'play', view.seatNow ?? 0); });

(async () => {
  // Signs are painted with this font, so it must be here first.
  await Promise.all(['क', 'a'].map((t) => document.fonts.load('400 40px "Rozha One"', t))).catch(() => {});
  view = new View(stage);
  const code = cleanCode(location.hash);
  menu();
  if (code.length === CODE_LENGTH) followLink(code);
  requestAnimationFrame(frame);
  if (import.meta.env.DEV) window.game = { tick, get table() { return table; }, get game() { return game; }, get view() { return view; }, get phase() { return phase; }, get screen() { return screen; }, get room() { return room; }, book, start, REGULARS, menu, play(x, angle, power) { slide = x / REACH; place(); setAim(angle, power); letGo(); } };
})();
