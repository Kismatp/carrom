// Textures, all drawn on canvases: plywood, the board's markings, the tablecloth, shop signs.
import * as THREE from 'three';
import { HALF, BASE, REACH, COIN, POCKET } from './physics.js';

export function drawing(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
let seed = 5;
const rnd = (a = 1, b = 0) => { seed = (seed * 16807) % 2147483647; return b + (seed / 2147483647) * (a - b); };

export function grain(c, w, h, base, dark, lines, strength) {
  c.fillStyle = base;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < lines; i++) {
    c.strokeStyle = dark;
    c.globalAlpha = rnd(strength, strength * 0.2);
    c.lineWidth = rnd(3.5, 0.6);
    const y = rnd(h);
    const bend = rnd(14, -14);
    c.beginPath();
    c.moveTo(-10, y);
    c.bezierCurveTo(w * 0.3, y + bend, w * 0.6, y - bend, w + 10, y + rnd(10, -10));
    c.stroke();
  }
  c.globalAlpha = 1;
}
const RED = '#b3231d';
const INK = '#1d1410';

export const boardTop = () => drawing(2048, 2048, (c, W) => {
  grain(c, W, W, '#d9ae6c', '#8a5520', 420, 0.18);
  const k = W / (HALF * 2);
  c.setTransform(k, 0, 0, k, W / 2, W / 2);
  // Years of powder and thumbs have polished the middle.
  const worn = c.createRadialGradient(0, 0, 4, 0, 0, 40);
  worn.addColorStop(0, 'rgb(250 226 180 / .3)');
  worn.addColorStop(1, 'rgb(120 66 20 / .2)');
  c.fillStyle = worn;
  c.fillRect(-HALF, -HALF, HALF * 2, HALF * 2);
  const ring = (x, y, r, w, col = INK) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); };
  const dot = (x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
  // Centre: a flower of eight petals, as painted on the old boards.
  ring(0, 0, 8.5, 0.34);
  ring(0, 0, 7.95, 0.12, RED);
  for (let i = 0; i < 8; i++) {
    c.save();
    c.rotate((i * Math.PI) / 4);
    c.beginPath();
    c.moveTo(0, -1.9);
    c.bezierCurveTo(2.5, -3.6, 1.8, -6.2, 0, -7.6);
    c.bezierCurveTo(-1.8, -6.2, -2.5, -3.6, 0, -1.9);
    c.fillStyle = i % 2 ? RED : INK;
    c.globalAlpha = 0.9;
    c.fill();
    c.globalAlpha = 1;
    c.strokeStyle = '#e8c48a';
    c.lineWidth = 0.14;
    c.beginPath();
    c.moveTo(0, -2.9);
    c.lineTo(0, -6.4);
    c.stroke();
    c.restore();
  }
  dot(0, 0, COIN.r, RED);
  ring(0, 0, COIN.r, 0.16);
  for (let i = 0; i < 4; i++) {
    c.save();
    c.rotate((i * Math.PI) / 2);
    // The line the striker sits on.
    c.strokeStyle = INK;
    c.lineWidth = 0.5;
    c.beginPath(); c.moveTo(-REACH, BASE + COIN.r); c.lineTo(REACH, BASE + COIN.r); c.stroke();
    c.lineWidth = 0.16;
    c.beginPath(); c.moveTo(-REACH, BASE - COIN.r); c.lineTo(REACH, BASE - COIN.r); c.stroke();
    for (const x of [-REACH, REACH]) { dot(x, BASE, COIN.r, '#d9ae6c'); dot(x, BASE, 1.15, RED); ring(x, BASE, COIN.r - 0.05, 0.16); }
    // Arrows that point into the pockets.
    c.rotate(Math.PI / 4);
    c.lineWidth = 0.18;
    c.beginPath(); c.moveTo(0, 17.5); c.lineTo(0, 41.5); c.stroke();
    c.fillStyle = INK;
    c.beginPath(); c.moveTo(0, 43.6); c.lineTo(-0.75, 41.2); c.lineTo(0.75, 41.2); c.fill();
    c.lineWidth = 0.2;
    c.beginPath(); c.arc(0, 19.6, 3.1, Math.PI * 0.62, Math.PI * 2.38, false); c.stroke();
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 1.15, 22.5); c.lineTo(s * 2.35, 22.9); c.lineTo(s * 1.6, 21.6); c.fill(); }
    c.restore();
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    const g = c.createRadialGradient(x * POCKET.at, y * POCKET.at, POCKET.r, x * POCKET.at, y * POCKET.at, POCKET.r + 1.6);
    g.addColorStop(0, 'rgb(50 22 8 / .75)');
    g.addColorStop(1, 'rgb(50 22 8 / 0)');
    c.fillStyle = g;
    c.beginPath(); c.arc(x * POCKET.at, y * POCKET.at, POCKET.r + 1.6, 0, 7); c.fill();
  }
});
export const darkWood = () => drawing(1024, 256, (c, w, h) => grain(c, w, h, '#4d2112', '#1a0703', 150, 0.4));
export const planks = () => drawing(1024, 1024, (c, w, h) => { grain(c, w, h, '#39495a', '#141d29', 260, 0.35); c.fillStyle = '#0f161f'; for (let i = 0; i < 6; i++) c.fillRect(0, (i * h) / 6, w, 5); }, [2, 1]);
/** Plastic table cover, blue checks, the kind every tea shop has. */
export const cloth = () => drawing(512, 512, (c, w) => {
  c.fillStyle = '#e9e4d2';
  c.fillRect(0, 0, w, w);
  const n = w / 4;
  for (let i = 0; i < 4; i += 2) { c.fillStyle = 'rgb(35 84 140 / .72)'; c.fillRect(i * n, 0, n, w); c.fillRect(0, i * n, w, n); }
  c.fillStyle = 'rgb(255 255 255 / .12)';
  for (let i = 0; i < 128; i++) c.fillRect(0, i * 4, w, 1);
}, [11, 11]);
export const strikerTop = () => drawing(256, 256, (c, w) => {
  c.translate(w / 2, w / 2);
  c.fillStyle = '#f7f1de'; c.beginPath(); c.arc(0, 0, 128, 0, 7); c.fill();
  c.strokeStyle = '#0f6d63'; c.lineWidth = 9; c.beginPath(); c.arc(0, 0, 100, 0, 7); c.stroke();
  c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 86, 0, 7); c.stroke();
  for (let i = 0; i < 8; i++) { c.rotate(Math.PI / 4); c.fillStyle = i % 2 ? '#d5452f' : '#0f6d63'; c.beginPath(); c.moveTo(0, -20); c.lineTo(14, -48); c.lineTo(0, -78); c.lineTo(-14, -48); c.fill(); }
  c.fillStyle = '#e8a92c'; c.beginPath(); c.arc(0, 0, 18, 0, 7); c.fill();
});
export const coinTop = (base, line) => drawing(256, 256, (c, w) => {
  grain(c, w, w, base, line, 40, 0.3);
  c.translate(w / 2, w / 2);
  c.strokeStyle = line;
  for (const [r, l] of [[104, 6], [74, 5], [44, 5], [14, 6]]) { c.globalAlpha = 0.7; c.lineWidth = l; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); }
});
export const sign = (text, back, ink, w = 1024, h = 256, font = 150) => drawing(w, h, (c) => {
  c.fillStyle = back; c.fillRect(0, 0, w, h);
  c.strokeStyle = ink; c.lineWidth = 8; c.strokeRect(16, 16, w - 32, h - 32);
  c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `400 ${font}px "Rozha One"`;
  c.fillText(text, w / 2, h / 2 + font * 0.06, w - 80);
});
export const soft = () => drawing(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgb(255 255 255 / 1)'); g.addColorStop(1, 'rgb(255 255 255 / 0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
