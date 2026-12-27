// Real recordings for the board and the shop, acted voices for the regulars. READMEs in src/sounds and
// src/voices say where they came from. Browsers only allow sound after a tap.
import LINES from './voices/lines.json';
const named = (files) => Object.fromEntries(Object.entries(files).map(([path, url]) => [path.split('/').pop().replace(/\.\w+$/, ''), url]));
const VOICES = named(import.meta.glob('./voices/*.mp3', { eager: true, query: '?url', import: 'default' }));
const EFFECTS = named(import.meta.glob('./sounds/*.mp3', { eager: true, query: '?url', import: 'default' }));

export class Sound {
  ctx = null;
  muted = false;
  clips = {};
  hits = 0;

  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctx) return;
      const c = (this.ctx = new Ctx());
      this.out = c.createGain();
      this.out.gain.value = this.muted ? 0 : 0.85;
      this.out.connect(c.createDynamicsCompressor()).connect(c.destination);
      this.ready = Promise.all(Object.entries(EFFECTS).map((e) => this.#load(...e))).then(() => this.#night());
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  async #load(name, url) {
    if (this.clips[name]) return;
    try { this.clips[name] = await this.ctx.decodeAudioData(await (await fetch(url)).arrayBuffer()); } catch (err) { console.warn('Sound could not be loaded', name, err); }
  }
  /** Loads one regular's lines when they sit down. */
  meet(who) { return Promise.all(Object.entries(VOICES).filter(([n]) => n.startsWith(who + '-')).map((e) => this.#load(...e))); }
  #night() {
    if (!this.clips.night) return;
    const n = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    g.gain.value = 0.05;
    n.buffer = this.clips.night;
    n.loop = true;
    // The file holds a little more than one repeat, so the loop skips the silence mp3 adds at the ends.
    n.loopStart = 0.2;
    n.loopEnd = 4.2;
    n.connect(g).connect(this.out);
    n.start();
  }
  setMuted(m) { this.muted = m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx.currentTime, 0.02); }
  play(name, gain = 1, rate = 1, wander = 0.05) {
    const buffer = this.clips[name];
    if (!buffer || gain < 0.01) return null;
    const n = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    n.buffer = buffer;
    n.playbackRate.value = rate * (1 - wander + Math.random() * wander * 2);
    g.gain.value = gain;
    n.connect(g).connect(this.out);
    n.start();
    return n;
  }
  /** Coins touching: quiet taps to hard cracks. Only so many at once, or the break is just noise. */
  hit(v, striker) {
    const now = performance.now();
    if (now - (this.hitAt ?? 0) > 30) { this.hits = 0; this.hitAt = now; }
    if (++this.hits > 4 || v < 4) return;
    const loud = Math.min(1, (v / 240) ** 0.8);
    this.play('clack', loud * 0.9, 0.92 + loud * 0.14, 0.08);
    if (striker && v > 60) this.play('strike', loud * 0.5);
  }
  wall(v) { if (v > 8) this.play('wall', Math.min(0.8, v / 260)); }
  /** Picks a line not heard yet; when all have been heard, any but the last one. Remembered between visits. */
  #pick(who, moment) {
    const lines = LINES[who]?.[moment];
    if (!lines) return 0;
    let heard = {};
    try { heard = JSON.parse(localStorage.getItem('carrom-heard')) ?? {}; } catch { /* private window */ }
    const key = `${who}-${moment}`;
    let old = heard[key] ?? [];
    if (old.length >= lines.length) old = old.slice(-1);
    const fresh = lines.map((_, i) => i + 1).filter((n) => !old.includes(n));
    const n = fresh[Math.floor(Math.random() * fresh.length)];
    heard[key] = [...old, n];
    try { localStorage.setItem('carrom-heard', JSON.stringify(heard)); } catch { /* private window */ }
    return n;
  }
  /** Says a line. Returns { text, length }. */
  say(who, moment) {
    const n = this.#pick(who, moment);
    if (!n) return null;
    this.voice?.stop();
    const name = `${who}-${moment}-${n}`;
    this.voice = this.play(name, 0.9, 1, 0);
    return { text: LINES[who][moment][n - 1][1], length: this.clips[name]?.duration ?? 2 };
  }
}
