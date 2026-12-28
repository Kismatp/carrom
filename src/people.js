// The five regulars. Each is a bust with a face that reacts and arms that can reach the board.
import * as THREE from 'three';

export const REGULARS = [
  { id: 'kaila', name: 'काइँला', about: 'Schoolboy. Should be doing homework.', skin: '#c98f63', top: '#2f6fb2', collar: '#f2f0e6', hair: '#17120f', style: 'boy', size: 0.86, laugh: 'child' },
  { id: 'sahuji', name: 'साहुजी', about: 'Owns the shop. Never forgets a debt.', skin: '#b87a4c', top: '#d9d2bd', vest: '#7a2f2a', hair: '#201815', style: 'topi', moustache: true, size: 1.05, laugh: 'man' },
  { id: 'master', name: 'मास्टर सर', about: 'Maths teacher. Works out every angle.', skin: '#c18a5e', top: '#e9e3d0', vest: '#4a5a45', hair: '#8b8680', style: 'side', glasses: true, size: 1, laugh: 'man' },
  { id: 'kale', name: 'काले दाइ', about: 'Microbus driver. Plays like he drives.', skin: '#8f5a37', top: '#22252b', collar: '#e0a92a', hair: '#0e0b0a', style: 'quiff', moustache: true, size: 1.04, laugh: 'man' },
  { id: 'bajyai', name: 'बज्यै', about: '85 years old. Has not lost in fifty of them.', skin: '#bd8259', top: '#a3204a', shawl: '#e7b93c', hair: '#dcd8d0', style: 'bun', glasses: true, wrinkles: true, tika: true, size: 0.9, laugh: 'woman' },
];
/** Sits opposite in an online game. */
export const FRIEND = { id: 'friend', name: 'Your friend', skin: '#c08a60', top: '#1f7a6d', collar: '#f3b63a', hair: '#1a1310', style: 'quiff', size: 0.98 };
const mat = (color, roughness = 0.8) => new THREE.MeshStandardMaterial({ color, roughness });
const ball = new THREE.SphereGeometry(1, 28, 20);
const put = (parent, geo, material, x, y, z, sx = 1, sy = sx, sz = sx) => { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
const UP = new THREE.Vector3(0, 1, 0);
const v = (x, y, z) => new THREE.Vector3(x, y, z);

/** A limb between two points that can be moved each frame. */
function limb(parent, r1, r2, material) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, 1, 28, 1, true), material);
  m.castShadow = true;
  parent.add(m);
  // Round ends turn with the limb, so their edges meet its edges exactly.
  const joint = put(parent, ball, material, 0, 0, 0, r2);
  const root = put(parent, ball, material, 0, 0, 0, r1);
  return (a, b) => { m.position.copy(a).lerp(b, 0.5); m.scale.y = a.distanceTo(b); m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize()); joint.position.copy(b); root.position.copy(a); joint.quaternion.copy(m.quaternion); root.quaternion.copy(m.quaternion); };
}
function hand(parent, skin) {
  const g = new THREE.Group();
  put(g, ball, skin, 0, 0, -1.5, 3.1, 1.5, 3.6);
  const fingers = [];
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Group();
    f.position.set(-2.1 + i * 1.4, 0, 1.4);
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.72, i === 3 ? 2.6 : 3.4, 6, 10), skin);
    m.rotation.x = Math.PI / 2;
    m.position.z = 1.8;
    m.castShadow = true;
    f.add(m);
    f.rotation.x = 0.35;
    g.add(f);
    fingers.push(f);
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.8, 2.6, 6, 10), skin);
  thumb.position.set(3, -0.2, 0.6);
  thumb.rotation.set(Math.PI / 2, 0, -0.6);
  g.add(thumb);
  parent.add(g);
  return { g, fingers };
}

export function person(look) {
  const g = new THREE.Group(); // faces +z, towards the player; origin at the table edge
  const skin = mat(look.skin, 0.65);
  const cloth = mat(look.top, 0.92);
  const hair = mat(look.hair, 0.7);
  const dark = mat('#2a1712', 0.6);
  const k = look.size;
  const child = look.style === 'boy';
  const body = new THREE.Group();
  g.add(body);

  // Trunk and clothes
  const trunk = new THREE.Mesh(new THREE.CapsuleGeometry(13, 22, 10, 28), cloth);
  trunk.scale.set(child ? 1.05 : 1.28, 1, 0.8);
  trunk.position.y = 6;
  trunk.castShadow = trunk.receiveShadow = true;
  body.add(trunk);
  if (look.vest) {
    const vest = new THREE.Mesh(new THREE.CapsuleGeometry(13.5, 22, 10, 28), mat(look.vest, 0.95));
    vest.scale.set(1.29, 1, 0.82);
    vest.position.set(0, 6, -0.1);
    vest.castShadow = true;
    body.add(vest);
    put(body, ball, cloth, 0, 19, 8, 5, 11, 4.4);
  }
  if (look.collar) for (const s of [-1, 1]) { const c = put(body, ball, mat(look.collar, 0.9), s * 3.7, 28.4, 7, 4.2, 1.3, 2.8); c.rotation.set(0.5, s * 0.5, s * -0.55); }
  if (look.shawl) {
    const s = new THREE.Mesh(new THREE.TorusGeometry(12.5, 4.4, 12, 30), mat(look.shawl, 1));
    s.rotation.x = Math.PI / 2 + 0.22; s.scale.set(1.2, 0.86, 1); s.position.set(0, 24, 0); s.castShadow = true;
    body.add(s);
    const drape = put(body, ball, mat(look.shawl, 1), -8, 11, 9.4, 5.4, 14, 2.6); drape.rotation.z = -0.32;
  }
  put(body, new THREE.CylinderGeometry(4.6, 5.4, 9, 18), skin, 0, 31, 0);

  // Head
  const head = new THREE.Group();
  head.position.set(0, 44, 1.5);
  body.add(head);
  // One shape, narrowing to the chin; two overlapping balls would show a seam.
  const skull = new THREE.SphereGeometry(1, 40, 30);
  const at = skull.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const y = at.getY(i);
    const low = Math.max(0, -y);
    const slim = 1 - low * low * (child ? 0.12 : 0.2);
    at.setXYZ(i, at.getX(i) * 9.7 * slim, y * (child ? 10.8 : 12.2) + (y < 0 ? low * 0.6 : 0), at.getZ(i) * 9.8 * (1 - low * low * 0.1) + low * 0.5);
  }
  skull.computeVertexNormals();
  const face = put(head, skull, skin, 0, 0, 0, 1);
  face.receiveShadow = false;
  head.scale.setScalar(child ? 1.17 : 1);
  for (const s of [-1, 1]) put(head, ball, skin, s * 9.5, -0.8, -0.4, 1.5, 2.7, 2);
  const nose = put(head, ball, mat(new THREE.Color(look.skin).multiplyScalar(0.94), 0.6), 0, -1.7, 9.9, child ? 1.3 : 1.75, child ? 1.5 : 2.3, child ? 1.4 : 2); nose.rotation.x = -0.2;
  const white = mat('#f7f3ea', 0.35);
  const eyes = [-1, 1].map((s) => {
    const e = new THREE.Group();
    e.position.set(s * 3.7, 1.2, 8.3);
    put(e, ball, white, 0, 0, 0, 1.95, 1.65, 1.1);
    const pupil = put(e, ball, mat('#1b0f0b', 0.2), 0, 0, 0.75, 0.95, 1, 0.55);
    const lid = put(e, ball, skin, 0, 0.35, -0.1, 2.15, 1.85, 1.2);
    if (child) e.scale.setScalar(1.22);
    head.add(e);
    return { e, pupil, lid };
  });
  const brows = [-1, 1].map((s) => { const b = put(head, new THREE.CapsuleGeometry(child ? 0.32 : 0.5, child ? 2.4 : 3.1, 4, 8), hair, s * 3.8, 4.6, 9); b.rotation.z = Math.PI / 2; return b; });
  // Mouth: a curved line that bends either way, and an opening for talking.
  const curve = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.42, 8, 20, Math.PI * 0.72), dark);
  curve.position.set(0, -4.4, 8.75);
  head.add(curve);
  const gap = put(head, ball, mat('#5a1712', 0.5), 0, -6, 8.85, 2.5, 1.5, 0.75);
  const teeth = put(gap, ball, white, 0, 0.55, 0.45, 0.8, 0.35, 0.7);
  if (look.moustache) for (const s of [-1, 1]) { const m = put(head, new THREE.CapsuleGeometry(0.85, 2.6, 4, 10), hair, s * 2, -3.9, 9.7); m.rotation.z = Math.PI / 2 + s * 0.32; }
  if (look.tika) put(head, ball, mat('#c4161c', 0.8), 0, 5.4, 9.2, 1, 1.4, 0.5);
  if (look.wrinkles) for (const s of [-1, 1]) for (const [x, y, r] of [[6.3, -3, 0.5], [7.1, 0.4, 0.2]]) { const w = put(head, new THREE.CapsuleGeometry(0.13, 2, 3, 6), mat('#8f5c3c'), s * x, y, 7.6 - (x - 6)); w.rotation.z = s * r; }
  if (look.glasses) {
    const frame = mat('#1f1a18', 0.3);
    for (const s of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.3, 8, 24), frame); r.position.set(s * 3.7, 1, 10.1); head.add(r);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(2.7, 20), new THREE.MeshStandardMaterial({ color: '#dfeef5', transparent: true, opacity: 0.16, roughness: 0.05 })); lens.position.set(s * 3.7, 1, 10.15); head.add(lens);
      const arm = put(head, new THREE.CylinderGeometry(0.22, 0.22, 9, 6), frame, s * 8, 1.2, 5); arm.rotation.x = Math.PI / 2; arm.rotation.z = s * 0.38;
    }
    put(head, new THREE.CylinderGeometry(0.25, 0.25, 2, 6), frame, 0, 1.4, 10.4).rotation.z = Math.PI / 2;
  }
  // Hair and hats
  const cap = (r, y, z, cut, material = hair) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 30, 18, 0, Math.PI * 2, 0, cut), material); m.scale.set(r, r * 1.1, r); m.position.set(0, y, z); m.castShadow = true; head.add(m); return m; };
  if (look.style === 'topi') {
    cap(10.1, 0.4, -0.9, 1.35).rotation.x = -0.32;
    const topi = new THREE.Mesh(new THREE.CylinderGeometry(7.4, 9.7, 8, 28), mat('#b9452f', 0.9)); topi.position.set(0, 10.4, -0.8); topi.rotation.set(-0.12, 0, 0.09); topi.castShadow = true; head.add(topi);
    for (const y of [-2.4, 0.4, 3]) { const b = new THREE.Mesh(new THREE.TorusGeometry(9.1 - (y + 2.4) * 0.3, 0.32, 6, 30), mat(y ? '#efc04a' : '#1c5a57', 0.9)); b.rotation.x = Math.PI / 2; b.position.y = y; topi.add(b); }
  } else if (look.style === 'bun') {
    cap(10.7, 1.6, -0.7, 1.5).rotation.x = -0.34;
    for (const s of [-1, 1]) { const w = put(head, ball, hair, s * 5.2, 8.6, 4.6, 5.6, 3.4, 4.2); w.rotation.z = s * -0.55; } // parted in the middle
    put(head, ball, hair, 0, 9, -9.5, 5.4);
  } else {
    cap(10.3, 0.9, -0.9, 1.4).rotation.x = look.style === 'side' ? -0.5 : -0.3;
    if (look.style === 'quiff') for (let i = 0; i < 5; i++) put(head, ball, hair, -4 + i * 2, 11.2 - Math.abs(i - 2) * 0.7, 4.4, 2.7, 3.4, 4.6);
    if (look.style === 'boy') for (let i = 0; i < 6; i++) put(head, ball, hair, -5.5 + i * 2.2, 8.2 - Math.abs(i - 2.5) * 0.5, 6.3, 1.9, 2.8, 2.4).rotation.z = (i - 2.5) * -0.2;
  }

  // Arms, in the person's own space
  const arms = [-1, 1].map((s) => {
    const upper = limb(body, 5, 4.4, cloth);
    const lower = limb(body, 3.9, 2.7, look.collar || look.vest ? cloth : skin);
    return { s, shoulder: v(s * (child ? 13.5 : 16.5), 24, 1), upper, lower, ...hand(body, skin), at: v(s * 15, 8, 17), want: v(s * 15, 8, 17), turn: 0 };
  });
  body.scale.setScalar(k);

  if (child) for (const a of [-1, 1]) put(head, ball, mat('#cf7f5b', 0.8), a * 6, -3, 6.9, 1.7, 1.2, 1).receiveShadow = false;

  const now = { smile: 0.4, open: 0, brow: 0, tilt: 0, bow: 0, bounce: 0 };
  const gaze = v(0, 0, 20);
  const level = new THREE.Matrix4();
  let blink = 2;
  return {
    group: g, look, talk: 0, mood: 'calm', moodFor: 0, reach: null, flick: 0, gaze: v(0, 0, 25),
    feel(mood, time = 2.5) { this.mood = mood; this.moodFor = time; },
    update(dt, t) {
      const ease = 1 - Math.exp(-dt * 7);
      this.moodFor -= dt;
      const mood = this.moodFor > 0 ? this.mood : 'calm';
      this.talk = Math.max(0, this.talk - dt);
      const want = { calm: [0.35, 0, 0, 0], glad: [1, 0.55, 0.9, -0.08], sad: [-0.9, 0, -0.7, 0.28], think: [0, 0, -0.5, 0.12], wow: [0.2, 0.9, 1.3, -0.12] }[mood];
      now.smile += (want[0] - now.smile) * ease;
      const chatter = this.talk > 0 ? 0.35 + 0.65 * Math.abs(Math.sin(t * 17) * Math.sin(t * 7.3 + 1)) : want[1];
      now.open += (chatter - now.open) * (1 - Math.exp(-dt * 22));
      now.brow += (want[2] - now.brow) * ease;
      now.bow += (want[3] - now.bow) * ease;
      now.bounce += ((mood === 'glad' ? 1 : 0) - now.bounce) * ease;
      curve.rotation.z = now.smile >= 0 ? Math.PI * 1.14 : Math.PI * 0.14;
      curve.scale.set(1, Math.max(0.12, Math.abs(now.smile)), 1);
      curve.position.y = now.smile >= 0 ? -5 + now.smile * 0.6 : -7.2;
      curve.visible = now.open < 0.25;
      gap.visible = !curve.visible;
      gap.scale.set(2.4 + now.smile * 0.5, 0.4 + now.open * 1.9, 0.75);
      teeth.visible = now.open > 0.4;
      brows.forEach((b, i) => { b.position.y = 4.6 + now.brow * 0.9; b.rotation.z = Math.PI / 2 + (i ? 1 : -1) * (now.brow < 0 ? now.brow * -0.35 : now.brow * 0.12); });
      blink -= dt;
      if (blink < -0.13) blink = 1.5 + Math.random() * 3.5;
      // Look at what matters: the striker, a rolling coin, or the player.
      gaze.lerp(this.gaze, ease);
      const to = Math.atan2(gaze.x * -1 || 0, 40) * -1;
      const down = THREE.MathUtils.clamp((62 - gaze.z) / 90, -0.05, 0.62);
      head.rotation.set(down * 0.55 + now.bow, to * 0.6, Math.sin(t * 0.7) * 0.03);
      for (const { e, pupil, lid } of eyes) { pupil.position.x = to * 1.1; pupil.position.y = -down * 0.9; lid.position.y = blink < 0 ? 0 : 2 - down * 0.75; lid.position.z = blink < 0 ? 0.25 : -0.05; e.visible = true; }
      body.position.y = Math.sin(t * 1.6) * 0.22 + Math.abs(Math.sin(t * 9)) * now.bounce * 1.6;
      body.rotation.z = Math.sin(t * 0.6) * 0.012 + Math.sin(t * 9) * now.bounce * 0.025;

      const lean = this.reach ? 1 : 0;
      body.rotation.x += ((lean ? 0.16 : 0) - body.rotation.x) * ease;
      this.flick = Math.max(0, this.flick - dt);
      body.updateMatrix();
      level.copy(body.matrix).invert();
      for (const a of arms) {
        const busy = this.reach && a.s === (this.reach.x > 6 ? 1 : -1);
        // The body leans, so undo that first or the hand ends up inside the board.
        if (busy) a.want.set(this.reach.x, this.reach.y + 2.2, this.reach.z - 6.2 * k).applyMatrix4(level);
        else if (mood === 'think' && a.s === 1) a.want.set(5, 33, 11);
        else if (mood === 'glad') a.want.set(a.s * 20, 36 + Math.sin(t * 9 + a.s) * 3, 12);
        else a.want.set((a.s * 15) / k, 8.4 / k, 17.5 / k); // resting on the edge of the board
        a.at.lerp(a.want, 1 - Math.exp(-dt * 9));
        // Two bones: find the elbow.
        const d = a.at.clone().sub(a.shoulder);
        const len = Math.min(47.5, d.length());
        const mid = a.shoulder.clone().addScaledVector(d.normalize(), len / 2);
        const out = Math.sqrt(Math.max(0, 24 * 24 - (len / 2) ** 2));
        const side = v(a.s * 0.8, busy ? 0.35 : -0.5, -0.15).normalize();
        side.addScaledVector(d, -side.dot(d)).normalize();
        const elbow = mid.addScaledVector(side, out);
        a.upper(a.shoulder, elbow);
        a.lower(elbow, a.at);
        a.g.position.copy(a.at);
        a.turn += ((busy ? this.reach.turn : 0) - a.turn) * ease;
        a.g.rotation.set(busy ? 0.12 : mood === 'glad' ? -1.2 : mood === 'think' ? -0.9 : 0.05, a.turn, 0);
        a.fingers.forEach((f, i) => { const curl = busy ? (i === 1 ? (this.flick > 0 ? -0.15 : 1.05) : 0.75) : 0.35 + i * 0.05; f.rotation.x += (curl - f.rotation.x) * (1 - Math.exp(-dt * (busy ? 40 : 10))); });
      }
    },
  };
}
