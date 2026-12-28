// Draws the tea shop, the board and the opponent. One unit is one centimetre; the playing surface is y = 0.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { HALF, BASE, COIN, STRIKER, POCKET, POCKETS } from './physics.js';
import { boardTop, darkWood, planks, cloth, strikerTop, coinTop, sign, soft } from './paint.js';
import { person } from './people.js';

const TABLE = -5;
const SEAT = 15; // how far behind the board the opponent sits
const EDGE = 6.4; // frame width
const OUT = HALF + EDGE;
const HIGH = 0.95; // thickness of a coin
const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
const mat = (color, roughness = 0.7, more) => new THREE.MeshStandardMaterial({ color, roughness, ...more });

function discGeometry(r) {
  const e = 0.17;
  const g = new THREE.LatheGeometry([[0, 0], [r - e, 0], [r, e], [r, HIGH - e], [r - e, HIGH], [0, HIGH]].map(([x, y]) => new THREE.Vector2(x, y)), 48);
  return g;
}

export class View {
  constructor(canvas) {
    const gl = (this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFSoftShadowMap;
    gl.toneMapping = THREE.NeutralToneMapping;
    gl.toneMappingExposure = 1;
    const scene = (this.scene = new THREE.Scene());
    scene.background = new THREE.Color('#0d1522');
    
    const pm = new THREE.PMREMGenerator(gl);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.05).texture;
    scene.environmentIntensity = 0.3;
    this.camera = new THREE.PerspectiveCamera(34, 1, 5, 900);
    this.eye = new THREE.Vector3(0, 100, 100);
    this.look = new THREE.Vector3();
    this.yaw = 0; // 0: near player's seat, 1: far player's
    this.way = 1; // -1 when the board is turned round
    this.shake = 0;
    this.dying = [];
    this.puffs = [];
    this.#lights();
    this.#shop();
    this.#board();
    this.#guide();
    this.resize();
  }

  #lights() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight('#8fb0e6', '#4a2e1c', 0.5));
    const bulb = (this.bulb = new THREE.SpotLight('#ffecd2', 21500, 420, 0.86, 0.75, 1.75));
    bulb.position.set(16, 128, 6);
    bulb.target.position.set(0, 0, -8);
    bulb.castShadow = true;
    bulb.shadow.mapSize.set(2048, 2048);
    bulb.shadow.camera.near = 40;
    bulb.shadow.camera.far = 260;
    bulb.shadow.bias = -0.0004;
    bulb.shadow.normalBias = 0.12;
    bulb.shadow.radius = 5;
    s.add(bulb, bulb.target);
    const back = new THREE.PointLight('#ff9d4d', 5200, 220, 1.7);
    back.position.set(-70, 62, -96);
    s.add(back);
  }

  #shop() {
    const s = this.scene;
    const add = (geo, m, x, y, z, parent = s) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
    const top = add(new RoundedBoxGeometry(236, 4, 128, 4, 1.6), mat('#ffffff', 0.38, { map: cloth() }), 0, TABLE - 2, 0);
    top.castShadow = false;
    const floor = add(new THREE.PlaneGeometry(700, 500), mat('#2b2420', 1), 0, -78, -60);
    floor.rotation.x = -Math.PI / 2;
    // The wall behind: painted planks, a shelf of jars, the shop's name.
    const wall = add(new THREE.PlaneGeometry(560, 260), mat('#ffffff', 0.95, { map: planks() }), 0, 52, -150);
    wall.castShadow = false;
    const wood = mat('#6b3c1e', 0.8);
    for (const y of [22, 56]) add(new THREE.BoxGeometry(250, 3, 18), wood, 30, y, -140);
    const jars = ['#e2a33a', '#b5432c', '#efe6cf', '#7c9a4a', '#d9762f', '#8a5a34'];
    for (let i = 0; i < 21; i++) {
      const x = -82 + i * 11.6;
      const y = i % 2 ? 23.5 : 57.5;
      const h = 13 + (i % 3) * 2.5;
      if (Math.abs(x) < 26 && y < 40) continue;
      add(new THREE.CylinderGeometry(4.4, 4.4, h * 0.72, 16), mat(jars[i % 6], 0.9), x, y + h * 0.36, -138);
      add(new THREE.CylinderGeometry(4.9, 4.9, h, 18), mat('#cfe6ea', 0.05, { transparent: true, opacity: 0.22 }), x, y + h / 2, -138).castShadow = false;
      add(new THREE.CylinderGeometry(5, 5, 2.2, 18), mat(i % 4 ? '#b3261e' : '#1f6f66', 0.5), x, y + h + 1, -138);
    }
    const board = add(new THREE.PlaneGeometry(92, 23), new THREE.MeshStandardMaterial({ map: sign('चिया पसल', '#8f1d17', '#ffd25e', 1024, 256, 170), roughness: 0.6, emissive: '#5a2410', emissiveIntensity: 0.35 }), 4, 98, -146);
    board.castShadow = false;
    // Kettle on its stove
    const tin = mat('#b9bcc0', 0.28, { metalness: 0.85 });
    const stove = new THREE.Group();
    stove.position.set(-92, -8, -104);
    s.add(stove);
    add(new THREE.BoxGeometry(56, 60, 44), mat('#7b3f26', 0.95), 0, -34, 0, stove);
    add(new THREE.CylinderGeometry(15, 17, 6, 26), mat('#221c1a', 0.8), 0, -1, 0, stove);
    const pot = add(new THREE.SphereGeometry(16, 30, 20, 0, 7, 0, 2.2), tin, 0, 14, 0, stove); pot.scale.y = 0.82;
    add(new THREE.CylinderGeometry(7, 9, 3, 24), tin, 0, 27, 0, stove);
    add(new THREE.SphereGeometry(2, 14, 10), mat('#1b1512', 0.4), 0, 30, 0, stove);
    const spout = add(new THREE.CylinderGeometry(1.8, 3.4, 17, 14), tin, 18, 18, 0, stove); spout.rotation.z = -0.75;
    const handle = add(new THREE.TorusGeometry(12, 1.1, 8, 26, Math.PI), mat('#1b1512', 0.6), 0, 25, 0, stove); handle.scale.y = 1.05;
    // The bulb over the table
    const lamp = (this.lamp = new THREE.Group());
    s.add(lamp);
    add(new THREE.CylinderGeometry(0.25, 0.25, 130, 5), mat('#111', 1), 16, 196, -14, lamp).castShadow = false;
    const shade = add(new THREE.ConeGeometry(13, 9, 32, 1, true), mat('#1e5f58', 0.5, { side: THREE.DoubleSide, emissive: '#ffcf87', emissiveIntensity: 0.12 }), 16, 131, -14, lamp); shade.castShadow = false;
    add(new THREE.SphereGeometry(3.6, 18, 14), new THREE.MeshBasicMaterial({ color: '#fff0cc' }), 16, 127, -14, lamp).castShadow = false;

    // On the table: tea, sel roti, the credit book.
    const glass = mat('#e8f4f2', 0.04, { transparent: true, opacity: 0.38 });
    const rimMat = mat('#f4fbfa', 0.1);
    const tea = (x, z) => {
      const t = new THREE.Group();
      t.position.set(x, TABLE, z);
      add(new THREE.CylinderGeometry(3.5, 2.7, 9, 24, 1, true), glass, 0, 4.5, 0, t).castShadow = false;
      add(new THREE.CylinderGeometry(3.15, 2.6, 7, 24), mat('#a4602c', 0.3), 0, 3.7, 0, t);
      add(new THREE.CylinderGeometry(3.02, 3.02, 0.3, 24), mat('#c98a4e', 0.5), 0, 7.2, 0, t);
      const lip = add(new THREE.TorusGeometry(3.5, 0.2, 8, 32), rimMat, 0, 9, 0, t); lip.rotation.x = Math.PI / 2;
      for (let i = 0; i < 3; i++) this.puffs.push({ m: this.#puff(t), at: i / 3, x: 0, y: 8, size: 6 });
      s.add(t);
      return t;
    };
    this.cups = [tea(56, 26), tea(-57, -30)];
    for (let i = 0; i < 4; i++) this.puffs.push({ m: this.#puff(stove), at: i / 4, x: 25, y: 26, size: 16 });
    const plate = add(new THREE.CylinderGeometry(12.5, 8.5, 1.6, 36), mat('#d5d8da', 0.25, { metalness: 0.8 }), 64, TABLE + 0.9, -16);
    for (const [x, y, z, r] of [[-1.5, 1.9, 1, 0.1], [2.5, 3.6, -1.5, -0.14]]) { const r1 = add(new THREE.TorusGeometry(6.6, 1.7, 12, 34), mat('#b8641f', 0.7), x, y, z, plate); r1.rotation.set(Math.PI / 2 + r, r, 0); }
    const book = new THREE.Group();
    book.position.set(-64, TABLE, 20);
    book.rotation.y = 0.32;
    s.add(book);
    add(new RoundedBoxGeometry(19, 2.6, 30, 3, 0.5), mat('#a3221b', 0.85), 0, 1.3, 0, book);
    add(new THREE.BoxGeometry(18, 1.7, 29.4), mat('#efe4c8', 1), 0.7, 1.3, 0, book);
    const label = add(new THREE.PlaneGeometry(16, 6.4), new THREE.MeshStandardMaterial({ map: sign('उधारो खाता', '#f3e8cc', '#8f1d17', 512, 205, 118), roughness: 0.9 }), 0, 2.65, -6, book); label.rotation.x = -Math.PI / 2;
  }
  #puff(parent) {
    this.softMap ??= soft();
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.softMap, transparent: true, depthWrite: false, opacity: 0 }));
    parent.add(m);
    return m;
  }

  #board() {
    const g = (this.boardGroup = new THREE.Group());
    this.scene.add(g);
    const shape = new THREE.Shape([[-HALF, -HALF], [HALF, -HALF], [HALF, HALF], [-HALF, HALF]].map((p) => new THREE.Vector2(...p)));
    for (const p of POCKETS) shape.holes.push(new THREE.Path().absarc(p.x, -p.y, POCKET.r, 0, Math.PI * 2, true));
    const flat = new THREE.ShapeGeometry(shape, 40);
    const uv = flat.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + HALF) / (HALF * 2), (uv.getY(i) + HALF) / (HALF * 2));
    const top = new THREE.Mesh(flat, new THREE.MeshPhysicalMaterial({ map: boardTop(), roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3 }));
    top.rotation.x = -Math.PI / 2;
    top.receiveShadow = true;
    g.add(top);
    const wood = new THREE.MeshPhysicalMaterial({ map: darkWood(), roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.25 });
    for (let i = 0; i < 4; i++) {
      const long = i % 2 === 0;
      const bar = new THREE.Mesh(new RoundedBoxGeometry(long ? OUT * 2 : HALF * 2 + 0.6, 6.6, EDGE, 5, 0.9), wood);
      bar.position.set(0, -1.7, 0);
      const side = new THREE.Group();
      side.rotation.y = (i * Math.PI) / 2;
      bar.position.z = HALF + EDGE / 2;
      bar.castShadow = bar.receiveShadow = true;
      side.add(bar);
      g.add(side);
    }
    const under = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2, 0.4, HALF * 2), mat('#140a06', 1));
    under.position.y = -4.6;
    g.add(under);
    for (const p of POCKETS) {
      const net = new THREE.Mesh(new THREE.CylinderGeometry(POCKET.r, POCKET.r * 0.9, 4.5, 28, 1, true), mat('#2a140b', 1, { side: THREE.BackSide }));
      net.position.set(p.x, -2.26, p.y);
      g.add(net);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(POCKET.r, 0.13, 8, 40), mat('#c79a4b', 0.3, { metalness: 0.8 }));
      rim.rotation.x = Math.PI / 2;
      rim.position.set(p.x, 0.02, p.y);
      g.add(rim);
    }
    // Coins
    const geo = discGeometry(COIN.r);
    const caps = { w: ['#f8edd3', '#b48a50'], b: ['#2c211c', '#75594a'], q: ['#c4202c', '#ffb3a0'] };
    const make = (kind) => {
      const o = new THREE.Group();
      const [base, line] = caps[kind] ?? ['#f3ecd6', ''];
      const r = kind === 's' ? STRIKER.r : COIN.r;
      const side = new THREE.Mesh(kind === 's' ? discGeometry(r) : geo, new THREE.MeshPhysicalMaterial({ color: base, roughness: 0.35, clearcoat: 0.4 }));
      side.castShadow = side.receiveShadow = true;
      const face = new THREE.Mesh(new THREE.CircleGeometry(r - 0.17, 40), new THREE.MeshPhysicalMaterial({ map: kind === 's' ? strikerTop() : (this.faces[kind] ??= coinTop(base, line)), roughness: 0.32, clearcoat: 0.5, polygonOffset: true, polygonOffsetFactor: -1 }));
      face.rotation.x = -Math.PI / 2;
      face.position.y = HIGH + 0.012;
      face.receiveShadow = true;
      o.add(side, face);
      g.add(o);
      return o;
    };
    this.faces = {};
    this.discs = [...'qwwbwwbwwbwwbwwbwwb'].map(() => null);
    this.make = make;
  }
  /** Fresh coins to match a table. */
  deal(table) {
    for (const o of this.discs) if (o) this.boardGroup.remove(o);
    this.dying.length = 0;
    this.table = table;
    this.discs = table.discs.map((d) => { const o = this.make(d.kind); o.rotation.y = Math.random() * 6; o.userData.was = [d.x, d.y]; return o; });
    this.won = [[], []];
  }
  /** Sets out the pocketed coins again after the table was changed from outside. owner(kind) gives a player. */
  pile(owner) {
    this.dying.length = 0;
    this.won = [[], []];
    for (const d of this.table.discs) if (!d.on && d.kind !== 's') this.won[owner(d.kind)].push(d.id);
  }

  #guide() {
    const g = (this.guide = new THREE.Group());
    this.scene.add(g);
    const flat = (geo, color, opacity) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })); m.rotation.x = -Math.PI / 2; g.add(m); return m; };
    this.line = flat(new THREE.PlaneGeometry(1, 1), '#0c3f9c', 0.9);
    this.after = flat(new THREE.PlaneGeometry(1, 1), '#0c3f9c', 0.9);
    this.ghost = flat(new THREE.RingGeometry(STRIKER.r - 0.32, STRIKER.r, 40), '#0c3f9c', 0.9);
    this.power = flat(new THREE.RingGeometry(STRIKER.r + 0.7, STRIKER.r + 1.7, 60, 1, 0, 0.01), '#ffc933', 0.95);
    this.halo = flat(new THREE.RingGeometry(STRIKER.r + 0.35, STRIKER.r + 0.75, 50), '#0c3f9c', 0.9);
    g.visible = false;
  }
  #segment(m, x1, y1, x2, y2, w) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    m.visible = len > 0.1;
    m.scale.set(Math.max(0.01, len), w, 1);
    m.position.set((x1 + x2) / 2, 0.06, (y1 + y2) / 2);
    m.rotation.z = -Math.atan2(y2 - y1, x2 - x1);
  }
  /** aim: null, or { path: what the striker will meet, power }. ok: the striker is on a free spot. */
  showAim(striker, aim, ok) {
    this.guide.visible = true;
    this.halo.position.set(striker.x, 0.05, striker.y);
    this.halo.material.color.set(ok ? '#0c3f9c' : '#e02a18');
    const parts = [this.line, this.after, this.ghost, this.power];
    for (const p of parts) p.visible = !!aim;
    if (!aim) return;
    const { path, power, angle } = aim;
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    this.#segment(this.line, striker.x + ux * (STRIKER.r + 0.8), striker.y + uy * (STRIKER.r + 0.8), path.x - ux * STRIKER.r, path.y - uy * STRIKER.r, this.tall ? 0.7 : 0.5);
    this.ghost.position.set(path.x, 0.06, path.y);
    if (path.coin) this.#segment(this.after, path.coin.x, path.coin.y, path.coin.x + path.nx * 13, path.coin.y + path.ny * 13, this.tall ? 0.7 : 0.5); else this.#segment(this.after, path.x, path.y, path.x + path.nx * 9, path.y + path.ny * 9, 0.3);
    this.after.position.y = HIGH + 0.05;
    const step = Math.round(power * 60);
    if (step !== this.powerStep) { this.powerStep = step; this.power.geometry.dispose(); this.power.geometry = new THREE.RingGeometry(STRIKER.r + 1.1, STRIKER.r + 2.1, 60, 1, 0, Math.max(0.02, power * Math.PI * 2)); }
    this.power.material.color.set('#f2a200').lerp(new THREE.Color('#e02a18'), Math.max(0, power - 0.45) * 1.8);
    this.power.position.set(striker.x, 0.06, striker.y);
    this.power.rotation.z = -angle + Math.PI;
  }
  hideAim() { this.guide.visible = false; }

  sit(look) {
    if (this.rival) this.scene.remove(this.rival.group);
    this.rival = look && person(look);
    if (!look) return;
    this.rival.group.position.set(0, TABLE, -OUT - SEAT);
    this.scene.add(this.rival.group);
  }
  /** Turns the board round, so the second player online also has their own side near them. */
  face(player) {
    this.way = player ? -1 : 1;
    this.boardGroup.rotation.y = this.guide.rotation.y = player ? Math.PI : 0;
  }
  /** Where the far player's hand should be, in their own space. */
  reach(x, y, angle) {
    if (!this.rival) return;
    if (this.way < 0 && angle !== undefined) { x = -x; y = -y; angle += Math.PI; }
    this.rival.reach = angle === undefined ? null : { x: x - Math.cos(angle) * 4.6, y: -TABLE + 0.4, z: y - Math.sin(angle) * 4.6 + OUT + SEAT, turn: Math.PI / 2 - angle };
  }
  pocketed(e) { this.dying.push({ o: this.discs[e.disc.id], disc: e.disc, x: e.x, z: e.y, vx: e.vx * 0.12, vz: e.vy * 0.12, y: 0, vy: 0, t: 0 }); }
  /** Coins won so far sit along the player's own edge of the frame. */
  collect(id, player) { if (!this.won[player].includes(id)) this.won[player].push(id); }
  giveBack(id) { for (const w of this.won) { const i = w.indexOf(id); if (i >= 0) w.splice(i, 1); } this.dying = this.dying.filter((d) => d.disc.id !== id); const o = this.discs[id]; o.scale.setScalar(1); o.userData.drop = 9; o.visible = true; }

  resize() {
    const w = innerWidth;
    const h = innerHeight;
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.gl.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.tall = w / h < 0.85;
    this.low = h < 520 && !this.tall;
    this.camera.fov = this.tall ? 40 : 34;
    this.camera.updateProjectionMatrix();
    this.#fit();
  }
  /** Backs away along the viewing angle until the whole board (and the opponent's face) is inside the screen. */
  #fit() {
    const c = this.camera;
    const up = THREE.MathUtils.degToRad(this.tall ? 62 : 59);
    const dir = new THREE.Vector3(0, Math.sin(up), Math.cos(up));
    // left, right, top, bottom limits, as shares of half the screen.
    // Upright phones keep 170 pixels clear at the bottom for the hint, the score and the slider.
    const [wide, top, low] = this.tall ? [0.97, 0.8, 340 / innerHeight - 1] : this.low ? [0.9, 0.98, -0.8] : [0.8, 1, -0.88];
    const see = [[-OUT, 1, OUT], [OUT, 1, OUT], [-OUT, 1, -OUT], [OUT, 1, -OUT], [0, 44, -OUT - SEAT]].map((p) => new THREE.Vector3(...p));
    const look = new THREE.Vector3(0, 0, 0);
    let dist = 110;
    for (let i = 0; i < 60; i++) {
      c.position.copy(look).addScaledVector(dir, dist);
      c.lookAt(look);
      c.updateMatrixWorld();
      const p = see.map((v) => v.clone().project(c));
      const x = Math.max(...p.map((q) => Math.abs(q.x))) / wide;
      const hi = Math.max(...p.map((q) => q.y));
      const lo = Math.min(...p.map((q) => q.y));
      const y = (hi - lo) / (top - low);
      const grow = Math.max(x, y);
      dist *= 1 + (grow - 1) * 0.7;
      look.z += ((top + low) / 2 - (hi + lo) / 2) * dist * 0.22;
    }
    this.seat = { eye: look.clone().addScaledVector(dir, dist), look: look.clone() };
  }

  /** Board position under a point on the screen. */
  ground(px, py) {
    const p = new THREE.Vector3((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2, 0.5).unproject(this.camera).sub(this.camera.position);
    const k = (HIGH - this.camera.position.y) / p.y;
    return { x: (this.camera.position.x + p.x * k) * this.way, y: (this.camera.position.z + p.z * k) * this.way };
  }
  /** Pixels for one centimetre along the striker's line. */
  scale() { return Math.abs(this.screen(1, HIGH, 25)[0] - this.screen(0, HIGH, 25)[0]); }
  screen(x, y, z) { const p = new THREE.Vector3(x, y, z).project(this.camera); return [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight]; }

  /** scene: 'menu' or 'play'. seat: which player the camera sits with (0 or 1). */
  update(dt, scene, seat = 0) {
    this.time = (this.time ?? 0) + dt;
    const t = this.time;
    if (this.table) this.table.discs.forEach((d, i) => {
      const o = this.discs[i];
      if (d.on) {
        o.visible = true;
        const u = o.userData;
        const move = Math.hypot(d.x - u.was[0], d.y - u.was[1]);
        if (move < 6) o.rotation.y += move * 0.05 * (i % 2 ? 1 : -1);
        u.was = [d.x, d.y];
        u.drop = Math.max(0, (u.drop ?? 0) - dt * 34);
        o.position.set(d.x, u.drop, d.y);
        o.rotation.x = o.rotation.z = 0;
        o.scale.setScalar(1);
      } else if (!this.dying.some((x) => x.disc === d)) {
        const p = this.won[0].includes(i) ? 0 : this.won[1].includes(i) ? 1 : -1;
        o.visible = p >= 0;
        if (p < 0) return;
        const n = this.won[p].indexOf(i);
        o.position.set((n - 4.5) * 3.9 * (p ? -1 : 1), 1.62, (HALF + EDGE / 2) * (p ? -1 : 1));
        o.rotation.set(0, i, 0);
        o.scale.setScalar(damp(o.scale.x, 1, 10, dt));
      }
    });
    for (const d of [...this.dying]) {
      d.t += dt;
      d.vy -= 420 * dt;
      d.y += d.vy * dt * 0.35;
      const nx = d.x + d.vx * dt;
      const nz = d.z + d.vz * dt;
      d.x = nx; d.z = nz;
      d.o.position.set(d.x, Math.max(-4.2, d.y), d.z);
      d.o.rotation.x = Math.min(0.5, d.t * 4);
      if (d.t > 0.5) { d.o.visible = false; this.dying.splice(this.dying.indexOf(d), 1); d.o.scale.setScalar(0.01); }
    }
    for (const p of this.puffs) {
      const a = (t * 0.22 + p.at) % 1;
      p.m.position.set(p.x + Math.sin(t * 0.8 + p.at * 9) * a * p.size * 0.35, p.y + a * p.size * 2.6, 0);
      p.m.scale.setScalar(p.size * (0.4 + a));
      p.m.material.opacity = Math.sin(a * Math.PI) * 0.3;
    }
    this.halo.material.opacity = 0.75 + 0.25 * Math.sin(t * 5);
    this.bulb.position.x = 16 + Math.sin(t * 0.5) * 1.5;
    this.rival?.update(dt, t);

    // Camera
    this.shake *= Math.exp(-dt * 9);
    const portrait = this.tall;
    let eye, look;
    this.lamp.visible = scene === 'menu';
    if (scene === 'menu') {
      eye = portrait ? new THREE.Vector3(6 + Math.sin(t * 0.13) * 6, 56, 118) : new THREE.Vector3(-34 + Math.sin(t * 0.13) * 6, 46, 104);
      look = portrait ? new THREE.Vector3(0, -8, -20) : new THREE.Vector3(-34, 17, -30);
    } else { eye = this.seat.eye.clone(); look = this.seat.look.clone(); }
    const k = this.eyeSet ? 2.6 : 1e9;
    this.eyeSet = true;
    this.yaw = damp(this.yaw, scene === 'play' ? seat : 0, 4.5, dt);
    this.eye.x = damp(this.eye.x, eye.x, k, dt); this.eye.y = damp(this.eye.y, eye.y, k, dt); this.eye.z = damp(this.eye.z, eye.z, k, dt);
    this.look.x = damp(this.look.x, look.x, k, dt); this.look.y = damp(this.look.y, look.y, k, dt); this.look.z = damp(this.look.z, look.z, k, dt);
    const a = this.yaw * Math.PI;
    const turn = (v) => new THREE.Vector3(v.x * Math.cos(a) + v.z * Math.sin(a), v.y, v.z * Math.cos(a) - v.x * Math.sin(a));
    this.camera.position.copy(turn(this.eye));
    this.camera.position.x += Math.sin(t * 71) * this.shake;
    this.camera.position.y += Math.sin(t * 83) * this.shake;
    this.camera.lookAt(turn(this.look));
    this.camera.updateMatrixWorld();
    this.gl.render(this.scene, this.camera);
  }
}
