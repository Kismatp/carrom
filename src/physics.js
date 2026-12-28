// The board and everything that slides on it. Lengths are centimetres, from the official carrom sizes.
// No drawing here: the computer player runs this same code to think ahead.
export const HALF = 37; // centre of the board to the cushion
export const COIN = { r: 1.59, m: 5.5 };
export const STRIKER = { r: 2.06, m: 15 };
export const POCKET = { at: 34.55, r: 2.45 };
export const BASE = 25.2; // centre of the board to the line the striker is placed on
export const REACH = 21.9; // how far along that line it can go
export const TOP_SPEED = 430;
const DRAG = 165; // powdered plywood
const CUSHION = 0.74;
const BOUNCE = 0.93;
export const STEP = 1 / 480;
/** Square roots are exact in every browser and Math.hypot is not, so two phones always agree on a shot. */
const size = (x, y) => Math.sqrt(x * x + y * y);
export const POCKETS = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => ({ x: x * POCKET.at, y: y * POCKET.at }));

const disc = (id, kind, x, y, type) => ({ id, kind, x, y, vx: 0, vy: 0, r: type.r, m: type.m, on: true });

export class Table {
  constructor() {
    this.discs = [];
    this.events = [];
  }
  /** Queen in the middle, six around it, twelve around those, colours alternating. */
  static fresh(turn = 0) {
    const t = new Table();
    const gap = COIN.r * 2 + 0.03;
    const ring = [[0, 0, 'q']];
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + turn;
      ring.push([Math.cos(a) * gap, Math.sin(a) * gap, i % 2 ? 'b' : 'w']);
      ring.push([Math.cos(a) * gap * 2, Math.sin(a) * gap * 2, 'w']);
      ring.push([Math.cos(a + Math.PI / 6) * gap * Math.sqrt(3), Math.sin(a + Math.PI / 6) * gap * Math.sqrt(3), 'b']);
    }
    ring.forEach(([x, y, kind], id) => t.discs.push(disc(id, kind, x, y, COIN)));
    t.striker = disc(19, 's', 0, BASE, STRIKER);
    t.striker.on = false;
    t.discs.push(t.striker);
    return t;
  }
  copy() {
    const t = new Table();
    t.discs = this.discs.map((d) => ({ ...d }));
    t.striker = t.discs.at(-1);
    return t;
  }
  free(x, y, r, but) { return this.discs.every((d) => !d.on || d === but || size(d.x - x, d.y - y) > d.r + r + 0.01); }
  /** Puts the striker on a line; false if a coin is in the way. side 1 is the near player, -1 the far one. */
  place(x, side) {
    const s = this.striker;
    Object.assign(s, { x: Math.max(-REACH, Math.min(REACH, x)), y: BASE * side, vx: 0, vy: 0, on: true });
    return this.free(s.x, s.y, s.r, s);
  }
  /** Nearest open place on the line, for when coins are sitting on it. */
  openNear(x, side) {
    for (let i = 0; i < 180; i++) {
      const at = x + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.5;
      if (Math.abs(at) <= REACH && this.free(at, BASE * side, STRIKER.r, this.striker)) return at;
    }
    return x;
  }
  /** Returns a coin to the middle, or as close as it fits. */
  respot(kind) {
    const d = this.discs.find((c) => c.kind === kind && !c.on);
    if (!d) return null;
    for (let i = 0; i < 900; i++) {
      const a = i * 2.4;
      const far = 0.55 * Math.sqrt(i);
      if (!this.free(Math.cos(a) * far, Math.sin(a) * far, d.r, d)) continue;
      Object.assign(d, { x: Math.cos(a) * far, y: Math.sin(a) * far, vx: 0, vy: 0, on: true });
      return d;
    }
    return null;
  }
  shoot(angle, power) {
    this.striker.vx = Math.cos(angle) * power * TOP_SPEED;
    this.striker.vy = Math.sin(angle) * power * TOP_SPEED;
  }
  get moving() { return this.discs.some((d) => d.on && (d.vx || d.vy)); }

  step(dt = STEP) {
    const all = this.discs;
    for (const d of all) {
      if (!d.on || !(d.vx || d.vy)) continue;
      const v = size(d.vx, d.vy);
      const left = v - DRAG * dt;
      if (left <= 0) { d.vx = d.vy = 0; continue; }
      d.vx *= left / v;
      d.vy *= left / v;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (Math.abs(d.x) > 30 && Math.abs(d.y) > 30) {
        const px = Math.sign(d.x) * POCKET.at;
        const py = Math.sign(d.y) * POCKET.at;
        if (size(d.x - px, d.y - py) < POCKET.r) {
          this.events.push({ type: 'pocket', disc: d, kind: d.kind, x: px, y: py, vx: d.vx, vy: d.vy });
          d.on = false;
          d.vx = d.vy = 0;
          continue;
        }
      }
      const edge = HALF - d.r;
      if (Math.abs(d.x) > edge) { d.x = Math.sign(d.x) * edge; if (d.x * d.vx > 0) { this.events.push({ type: 'wall', v: Math.abs(d.vx), x: d.x, y: d.y }); d.vx *= -CUSHION; d.vy *= 0.97; } }
      if (Math.abs(d.y) > edge) { d.y = Math.sign(d.y) * edge; if (d.y * d.vy > 0) { this.events.push({ type: 'wall', v: Math.abs(d.vy), x: d.x, y: d.y }); d.vy *= -CUSHION; d.vx *= 0.97; } }
    }
    for (let i = 0; i < all.length; i++) {
      const a = all[i];
      if (!a.on) continue;
      const still = !a.vx && !a.vy;
      for (let j = i + 1; j < all.length; j++) {
        const b = all[j];
        if (!b.on || (still && !b.vx && !b.vy)) continue;
        const dx = b.x - a.x;
        const reach = a.r + b.r;
        if (dx > reach || dx < -reach) continue;
        const dy = b.y - a.y;
        const far = dx * dx + dy * dy;
        if (far >= reach * reach || far === 0) continue;
        const dist = Math.sqrt(far);
        const nx = dx / dist;
        const ny = dy / dist;
        const mass = a.m + b.m;
        const into = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        const over = reach - dist;
        a.x -= nx * over * (b.m / mass); a.y -= ny * over * (b.m / mass);
        b.x += nx * over * (a.m / mass); b.y += ny * over * (a.m / mass);
        if (into <= 0) continue;
        const push = (1 + BOUNCE) * into / mass;
        a.vx -= push * b.m * nx; a.vy -= push * b.m * ny;
        b.vx += push * a.m * nx; b.vy += push * a.m * ny;
        this.events.push({ type: 'hit', v: into, x: a.x + nx * a.r, y: a.y + ny * a.r, a, b });
      }
    }
  }
  /** Runs until everything stops. Returns what went in, in order. */
  settle() {
    const went = [];
    for (let i = 0; i < 480 * 12 && this.moving; i++) {
      this.step();
      for (const e of this.events) if (e.type === 'pocket') went.push(e.kind);
      this.events.length = 0;
    }
    return went;
  }
}
