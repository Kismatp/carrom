import '@fontsource/rozha-one/400.css';
import '@fontsource/hind/500.css';
import '@fontsource/hind/700.css';
import '@fontsource/kalam/700.css';
import './style.css';
import { Table, BASE, REACH, STEP } from './physics.js';
import { Game } from './rules.js';
import { think } from './ai.js';
import { firstTouch, steady } from './aim.js';
import { View } from './view.js';
import { Sound } from './audio.js';
import { REGULARS } from './people.js';

const $ = (id) => document.getElementById(id);
const sound = new Sound();
const QUIET = 20; // seconds between jokes, at least
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let view;
let screen = 'loading';
let table;
let game;
let rival = null; // one of REGULARS, or null for two players
let level = 0;
let phase = 'idle'; // aim, think, reach, roll, done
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
const human = (p = game.turn) => !rival || p === 0;
const facing = () => (!rival && game.turn ? -1 : 1); // the far player sees left and right swapped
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
  const near = rival ? 0 : game.turn;
  [['near', near], ['far', 1 - near]].forEach(([id, p]) => {
    const el = $(id);
    el.querySelector('.who').textContent = rival ? (p ? rival.name : 'You') : `Player ${p + 1}`;
    el.querySelector('.coin').className = `coin ${game.mine(p)}`;
    el.querySelector('.left').textContent = `${game.left_(p)} left`;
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
  game = new Game(boards++ % 2);
  table = Table.fresh(Math.random() * 6);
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
  clearTimeout(greeter);
  greeter = setTimeout(() => { if (screen === 'play' && game.strokes === 0 && greeted !== rival) { greeted = rival; say('greet', true); } }, 900);
  nextTurn();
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
    else if (!rival) toast(`Player ${game.turn + 1}: ${game.mine() === 'w' ? 'light' : 'dark'} coins`, 1600);
    else if (game.strokes === 0) toast(`You play the ${game.mine() === 'w' ? 'light' : 'dark'} coins. Break!`);
  } else {
    phase = 'think';
    turnFlag('theirs');
    table.striker.on = false;
    mind = think(table.copy(), game, level, side());
    plan = null;
    view.rival.feel('think', 9);
  }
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
function shoot(angle, power) {
  table.shoot(angle, power);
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
  shoot(a.angle, a.power);
}
const owner = (kind, me) => (kind === 'q' ? me : game.colour.indexOf(kind));
function settled() {
  const me = game.turn;
  const { back, news } = game.stroke(went);
  for (const d of wentDiscs) if (d.kind !== 's') view.collect(d.id, owner(d.kind, me));
  for (const kind of back) { const d = table.respot(kind); if (d) view.giveBack(d.id); }
  table.striker.on = false;
  went = [];
  wentDiscs = [];
  const has = (n) => news.includes(n);
  const mine = human(me);
  const name = rival ? rival.name : `Player ${me + 1}`;
  const face = view.rival;

  if (has('win')) return finish();
  if (has('early')) toast('The queen must go before the last coin');
  else if (has('foul')) toast(mine ? 'Striker in the pocket. One coin goes back' : `${name} lost the striker. One coin goes back`);
  else if (has('queen')) toast(mine ? 'The queen! Pocket one of your own now to keep her' : `${name} has the queen, and needs one more to keep her`, 3400);
  else if (has('cover')) toast(mine ? 'The queen is yours' : `${name} keeps the queen`);
  else if (has('queenBack')) toast('Not covered. The queen goes back');
  else if (has('opp')) toast(mine ? 'That one was theirs' : 'That one was yours');

  // Faces react to every shot; jokes are kept for the moments worth one.
  if (rival) {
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
  const won = game.winner === 0;
  if (rival) {
    tally(rival.id)[won ? 0 : 1]++;
    keep.set('carrom-book', book);
    view.rival.feel(won ? 'sad' : 'glad', 12);
    say(won ? 'lose' : 'win', true);
  }
  if (!rival || won) sound.play('clap', 0.6);
  ending = 2.6;
}
function results() {
  const won = game.winner === 0;
  const loser = 1 - game.winner;
  const covered = game.queen === game.winner;
  if (rival) {
    $('o-title').textContent = won ? `You beat ${rival.name}!` : `${rival.name} wins`;
    const [w, l] = tally(rival.id);
    const owed = w - l;
    $('o-tea').textContent = (won ? 'One more cup in the book. ' : 'The tea is on you. ') + (owed > 0 ? `${rival.name} owes you ${cups(owed)}.` : owed < 0 ? `You owe ${rival.name} ${cups(-owed)}.` : 'The two of you are even.');
    const up = REGULARS[level + 1];
    $('next').textContent = won && up ? `Play ${up.name} next` : won ? 'Play again' : 'Play again, for the tea';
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
  $('over').scrollTop = 0;
  $('next').focus({ preventScroll: true });
}
function menu() {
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
  if (on && screen === 'play') { show('pause'); if (sound.ctx) sound.ctx.suspend(); drag = null; $('resume').focus({ preventScroll: true }); $('paused').scrollTop = 0; } else if (!on && screen === 'pause') { show('play'); sound.unlock(); if (phase === 'aim') { turnFlag('mine'); place(); if (aim) setAim(heading, 0); } }
}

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
  if (screen === 'play' && (PLAYKEYS.includes(e.code) || e.code === 'Space')) { e.preventDefault(); if (document.activeElement !== document.body) document.activeElement.blur(); }
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Escape' || e.code === 'KeyP') pause(screen === 'play');
  if (e.code === 'KeyM') mute();
  if (e.code === 'Space' && ready() && keyAim) { aim = keyAim; letGo(); }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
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
$('next').onclick = () => { const won = rival && game.winner === 0; start(won && REGULARS[level + 1] ? REGULARS[level + 1] : rival); };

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
  r.gaze.set(at ? at.x : 0, 0, at ? at.y + 68 : phase === 'think' ? 55 + Math.sin(clock * 2) * 12 : 66);
}
export function tick(dt) {
  if (screen === 'play') {
    clock += dt;
    if (phase === 'aim') {
      steer(dt);
    } else if (phase === 'think') {
      const until = performance.now() + 5;
      while (!plan && performance.now() < until) { const r = mind.next(); if (r.done) plan = r.value; }
      if (plan && clock > 1.1) { phase = 'reach'; clock = 0; table.place(0, side()); view.rival.feel('calm', 0); }
    } else if (phase === 'reach') {
      const k = Math.min(1, clock / 0.55);
      table.place(plan.x * k * k * (3 - 2 * k), side());
      view.reach(table.striker.x, table.striker.y, plan.angle);
      if (clock > 1.05) { table.place(plan.x, side()); view.rival.flick = 0.4; shoot(plan.angle, plan.power); }
    } else if (phase === 'roll') {
      if (rival && game.turn === 1 && clock > 0.35) view.reach(0, 0);
      roll(dt);
      if (!table.moving && clock > 0.5 && !view.dying.length) settled();
    } else if (phase === 'done' && ending !== null) {
      ending -= dt;
      if (ending <= 0) { ending = null; results(); }
    }
  }
  if (screen !== 'pause') { watch(); view.update(dt, screen === 'menu' ? 'menu' : 'play', !rival && phase !== 'roll' ? game.turn : view.seatNow ?? 0); if (phase !== 'roll') view.seatNow = rival ? 0 : game.turn; }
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
  menu();
  requestAnimationFrame(frame);
  if (import.meta.env.DEV) window.game = { tick, get table() { return table; }, get game() { return game; }, get view() { return view; }, get phase() { return phase; }, get screen() { return screen; }, book, start, REGULARS, menu, play(x, angle, power) { slide = x / REACH; place(); setAim(angle, power); letGo(); } };
})();
