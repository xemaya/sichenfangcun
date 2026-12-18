/**
 * 司辰方寸 · 3D 牌桌
 * ------------------------------------------------------------
 * 真实 Three.js 场景：橡木桌、深绿丝绒、黄铜九宫、六块倾斜压力表、
 * 煤油灯、红茶、后手微调夹、可翻面裁剪的厚卡牌，以及过载时的电弧与铜屑。
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CARDS, WHITE_CARDS, CARD_BY_ID, BOILER_ACTIONS } from '../game/cards.js';
import {
  LINE_IDS,
  LINE_META,
  computeAllLines,
  cellRow,
  cellCol,
  rotateDirection,
  directionFromTo,
  portNeighbor,
} from '../game/engine.js';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

export const TABLE_GEO = Object.freeze({
  cellX: 2.0,
  cellZ: 2.12,
  cardW: 1.27,
  cardH: 1.80,
  slotW: 1.86,
  slotD: 2.02,
  boardW: 6.40,
  boardD: 6.76,
  boardY: 0.10,
  boardTop: 0.21,
  cardY: 0.236,
  rowGaugeX: 4.30,
  colGaugeZ: 4.10,
  gaugeMax: 28,
});

const CAMERA = {
  fov: 35,
  elevation: 62 * DEG,
  coverage: 9.2,
  // v1.1 把手牌坞加高后，把整张桌子往上抬一点，给压力表与表下标签留出呼吸位。
  target: new THREE.Vector3(0, 0.16, 0.45),
  // 左手牌栏让牌桌变窄之后，不再因为宽高比而过度拉远镜头。
  fitAspect: 1.26,
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t) => 1 + 2.3 * Math.pow(t - 1, 3) + 1.3 * Math.pow(t - 1, 2);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function rngFrom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function rrPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawGear2D(ctx, cx, cy, r, teeth = 12, depth = 0.2, rot = 0) {
  ctx.beginPath();
  const step = TAU / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step + rot;
    const points = [
      [r, a - step * 0.5],
      [r, a - step * 0.3],
      [r * (1 + depth), a - step * 0.2],
      [r * (1 + depth), a + step * 0.2],
      [r, a + step * 0.3],
    ];
    for (const [rr, aa] of points) {
      const x = cx + Math.cos(aa) * rr;
      const y = cy + Math.sin(aa) * rr;
      if (i === 0 && rr === r && aa === a - step * 0.5) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }
  ctx.closePath();
}

function strokeRoundRect(ctx, x, y, w, h, r, stroke, lw = 2) {
  rrPath(ctx, x, y, w, h, r);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lw;
  ctx.stroke();
}

/* ------------------------------------------------------------------ */
/* 程序化贴图                                                            */
/* ------------------------------------------------------------------ */

function makeWoodTexture({ size = 1024, base = '#54371f', dark = '#2d1c10', light = '#906038', seed = 1, repeat = [1, 1], density = 1 }) {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rand = rngFrom(seed);
  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, base);
  g.addColorStop(0.5, dark);
  g.addColorStop(1, base);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  // broad color bands
  for (let i = 0; i < 11; i++) {
    const y = rand() * size;
    const grad = ctx.createLinearGradient(0, y - 70, 0, y + 70);
    const col = rand() > 0.5 ? light : dark;
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.5, col + (rand() > 0.5 ? '22' : '33'));
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y - 70, size, 140);
  }
  // long grain lines
  const count = Math.floor(230 * density);
  for (let i = 0; i < count; i++) {
    const y = rand() * size;
    const amp = 2 + rand() * 11;
    const freq = 0.003 + rand() * 0.007;
    const phase = rand() * TAU;
    const color = rand() > 0.42 ? light : dark;
    ctx.strokeStyle = color + Math.floor(14 + rand() * 35).toString(16).padStart(2, '0');
    ctx.lineWidth = 0.45 + rand() * 2.1;
    ctx.beginPath();
    for (let x = -20; x <= size + 20; x += 20) {
      const yy = y + Math.sin(x * freq + phase) * amp + Math.sin(x * freq * 2.7 + phase * 1.3) * amp * 0.3;
      if (x === -20) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  // a few knots
  for (let k = 0; k < 4; k++) {
    const kx = rand() * size;
    const ky = rand() * size;
    for (let r = 4; r < 36; r += 3.2) {
      ctx.strokeStyle = dark + (r < 15 ? '66' : '22');
      ctx.lineWidth = 1 + rand();
      ctx.beginPath();
      ctx.ellipse(kx, ky, r * 2.2, r * 0.75, rand() * 0.2, 0, TAU);
      ctx.stroke();
    }
  }
  // soft speckle
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,220,170,.035)' : 'rgba(0,0,0,.06)';
    ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 3, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = 8;
  return tex;
}

function makeClothTexture() {
  const w = 1024;
  const h = 860;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const rand = rngFrom(73);
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#2a5e4d');
  g.addColorStop(0.45, '#1b4b3d');
  g.addColorStop(0.78, '#143a31');
  g.addColorStop(1, '#0c2a23');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // woven threads
  for (let x = 0; x < w; x += 3) {
    ctx.strokeStyle = `rgba(${rand() > 0.5 ? '132,170,140' : '4,24,18'},${0.025 + rand() * 0.045})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + rand() * 2, 0);
    ctx.lineTo(x + rand() * 2, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 3) {
    ctx.strokeStyle = `rgba(${rand() > 0.5 ? '136,166,137' : '5,22,17'},${0.02 + rand() * 0.04})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y + rand() * 2);
    ctx.lineTo(w, y + rand() * 2);
    ctx.stroke();
  }
  // nap / wear
  for (let i = 0; i < 2800; i++) {
    const x = rand() * w;
    const y = rand() * h;
    ctx.fillStyle = rand() > 0.45 ? 'rgba(160,190,150,.035)' : 'rgba(0,0,0,.055)';
    ctx.beginPath();
    ctx.ellipse(x, y, 2 + rand() * 9, 0.6 + rand() * 1.5, rand() * TAU, 0, TAU);
    ctx.fill();
  }
  // soft yellow pool from the lamp
  const pool = ctx.createRadialGradient(w * 0.35, h * 0.32, 30, w * 0.35, h * 0.32, w * 0.6);
  pool.addColorStop(0, 'rgba(214,186,105,.18)');
  pool.addColorStop(0.55, 'rgba(120,140,100,.05)');
  pool.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = pool;
  ctx.fillRect(0, 0, w, h);
  // stitched brass border
  ctx.save();
  ctx.setLineDash([9, 9]);
  strokeRoundRect(ctx, 22, 22, w - 44, h - 44, 38, 'rgba(202,165,100,.4)', 2.2);
  ctx.restore();
  strokeRoundRect(ctx, 34, 34, w - 68, h - 68, 32, 'rgba(221,188,124,.34)', 1.2);
  strokeRoundRect(ctx, 42, 42, w - 84, h - 84, 28, 'rgba(0,0,0,.3)', 1.3);
  // corner flourishes
  for (const [cx, cy, sx, sy] of [[58, 58, 1, 1], [w - 58, 58, -1, 1], [58, h - 58, 1, -1], [w - 58, h - 58, -1, -1]]) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sx, sy);
    ctx.strokeStyle = 'rgba(221,187,120,.55)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 46);
    ctx.lineTo(0, 10);
    ctx.quadraticCurveTo(0, 0, 10, 0);
    ctx.lineTo(46, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(18, 18, 9, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
  // vignette
  const v = ctx.createRadialGradient(w * 0.52, h * 0.46, w * 0.2, w * 0.52, h * 0.46, w * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,.5)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeSlotTexture(cell) {
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rr = cellRow(cell);
  const cc = cellCol(cell);
  const label = `R${rr + 1}  ·  C${cc + 1}`;
  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#403427');
  bg.addColorStop(0.42, '#2a221a');
  bg.addColorStop(1, '#1b1612');
  rrPath(ctx, 6, 6, size - 12, size - 12, 40);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.save();
  rrPath(ctx, 6, 6, size - 12, size - 12, 40);
  ctx.clip();
  const pool = ctx.createRadialGradient(205, 160, 8, 250, 250, 300);
  pool.addColorStop(0, 'rgba(227,179,103,.16)');
  pool.addColorStop(0.5, 'rgba(194,149,83,.05)');
  pool.addColorStop(1, 'rgba(0,0,0,.24)');
  ctx.fillStyle = pool;
  ctx.fillRect(0, 0, size, size);
  const rand = rngFrom(cell * 17 + 9);
  for (let i = 0; i < 540; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,230,180,.035)' : 'rgba(0,0,0,.16)';
    ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 2, 1 + rand() * 3);
  }
  // etched compass rosette
  const cx = 256;
  const cy = 248;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(223,184,116,.35)';
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(0, 0, 166 - i * 14, 0, TAU);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(223,184,116,.26)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    const r1 = i % 4 === 0 ? 122 : 132;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.lineTo(Math.cos(a) * 160, Math.sin(a) * 160);
    ctx.stroke();
  }
  drawGear2D(ctx, 0, 0, 108, 24, 0.12, 0.05);
  ctx.strokeStyle = 'rgba(228,189,120,.44)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 78, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(228,189,120,.25)';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 24, Math.sin(a) * 24);
    ctx.lineTo(Math.cos(a) * 74, Math.sin(a) * 74);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(229,193,125,.34)';
  ctx.font = '700 34px Baskerville, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(['XII', 'III', 'VI', 'IX'][(rr + cc) % 4], 0, -48);
  ctx.restore();
  // coordinates
  ctx.fillStyle = 'rgba(224,189,124,.56)';
  ctx.font = '600 27px "Songti SC", "STSong", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '6px';
  ctx.fillText(label, 256, 461);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.fillStyle = 'rgba(225,190,122,.28)';
  ctx.font = '700 17px Baskerville, Georgia, serif';
  ctx.fillText('THE HOUR OF BRASS', 256, 84);
  ctx.restore();
  strokeRoundRect(ctx, 6, 6, size - 12, size - 12, 40, 'rgba(211,173,106,.55)', 4);
  strokeRoundRect(ctx, 18, 18, size - 36, size - 36, 31, 'rgba(231,200,140,.16)', 1.4);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeBrushedTexture() {
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rand = rngFrom(12);
  ctx.fillStyle = '#6c6c6c';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 420; i++) {
    const y = rand() * size;
    ctx.strokeStyle = rand() > 0.48 ? `rgba(230,230,230,${0.04 + rand() * 0.17})` : `rgba(15,15,15,${0.04 + rand() * 0.18})`;
    ctx.lineWidth = 0.5 + rand() * 1.6;
    ctx.beginPath();
    for (let x = 0; x <= size; x += 32) {
      const yy = y + Math.sin(x * 0.012 + rand() * 0.2) * 2.3;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 35; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const g = ctx.createRadialGradient(x, y, 2, x, y, 18 + rand() * 30);
    g.addColorStop(0, 'rgba(15,26,20,.32)');
    g.addColorStop(1, 'rgba(15,26,20,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 55, y - 55, 110, 110);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function drawGaugeFace(ctx, meta, threshold, weld) {
  const S = 512;
  ctx.clearRect(0, 0, S, S);
  const bg = ctx.createRadialGradient(236, 210, 12, 256, 256, 290);
  bg.addColorStop(0, '#f0e3c4');
  bg.addColorStop(0.62, '#d9c49b');
  bg.addColorStop(1, '#9a825e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);
  const rand = rngFrom(100 + meta.index);
  for (let i = 0; i < 950; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,250,225,.05)' : 'rgba(65,40,20,.055)';
    ctx.fillRect(rand() * S, rand() * S, 1 + rand() * 2, 1 + rand() * 2);
  }
  ctx.save();
  ctx.translate(0, 0);
  // outer hairlines
  ctx.strokeStyle = 'rgba(83,53,28,.65)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(256, 256, 244, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(245,220,170,.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(256, 256, 235, 0, TAU);
  ctx.stroke();

  const start = 135 * DEG;
  const end = 405 * DEG;
  const sweep = 270 * DEG;
  const angleOf = (v) => start + clamp(v / TABLE_GEO.gaugeMax, 0, 1) * sweep;
  const thresholdAngle = angleOf(threshold);

  // danger band
  if (!weld) {
    ctx.beginPath();
    ctx.arc(256, 256, 197, thresholdAngle, end, false);
    ctx.strokeStyle = 'rgba(172,49,37,.88)';
    ctx.lineWidth = 25;
    ctx.lineCap = 'butt';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(256, 256, 197, thresholdAngle, end, false);
    ctx.strokeStyle = 'rgba(245,172,98,.4)';
    ctx.lineWidth = 4;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(256, 256, 197, start, end, false);
    ctx.strokeStyle = 'rgba(44,86,93,.8)';
    ctx.lineWidth = 20;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(256, 256, 197, start, end, false);
    ctx.strokeStyle = 'rgba(206,207,173,.42)';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 8]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // dark inner arc
  ctx.beginPath();
  ctx.arc(256, 256, 164, start, end, false);
  ctx.strokeStyle = 'rgba(58,38,24,.7)';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // ticks + numerals
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let v = 0; v <= TABLE_GEO.gaugeMax; v++) {
    const a = angleOf(v);
    const major = v % 4 === 0;
    const r1 = major ? 158 : 170;
    const r2 = major ? 183 : 180;
    ctx.strokeStyle = major ? 'rgba(50,31,18,.92)' : 'rgba(75,51,28,.62)';
    ctx.lineWidth = major ? 4.2 : 2.2;
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(a) * r1, 256 + Math.sin(a) * r1);
    ctx.lineTo(256 + Math.cos(a) * r2, 256 + Math.sin(a) * r2);
    ctx.stroke();
    if (major) {
      ctx.fillStyle = '#3f2b1b';
      ctx.font = '700 25px Baskerville, Georgia, serif';
      ctx.fillText(String(v), 256 + Math.cos(a) * 128, 256 + Math.sin(a) * 128);
    }
  }
  // threshold hairline on the band
  if (!weld) {
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(thresholdAngle) * 174, 256 + Math.sin(thresholdAngle) * 174);
    ctx.lineTo(256 + Math.cos(thresholdAngle) * 222, 256 + Math.sin(thresholdAngle) * 222);
    ctx.strokeStyle = '#fff2ce';
    ctx.lineWidth = 4.5;
    ctx.stroke();
  }
  // name and label plaque
  ctx.fillStyle = 'rgba(42,29,19,.86)';
  ctx.font = '800 28px "Songti SC", "STSong", serif';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
  ctx.fillText(`${meta.short} · ${meta.type === 'row' ? '横行' : '纵列'}`, 256, 146);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  rrPath(ctx, 165, 376, 182, 43, 14);
  ctx.fillStyle = weld ? 'rgba(24,45,46,.92)' : 'rgba(41,26,17,.9)';
  ctx.fill();
  ctx.strokeStyle = weld ? 'rgba(142,199,198,.6)' : 'rgba(231,194,128,.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = weld ? '#c4e4dd' : '#f0d096';
  ctx.font = '700 25px "Songti SC", "STSong", serif';
  ctx.fillText(weld ? '已焊死' : `过载红线 ${threshold}`, 256, 399);
  ctx.restore();
}

function makePlaqueTexture() {
  const w = 1536;
  const h = 256;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#0e1f1d');
  g.addColorStop(0.5, '#18312d');
  g.addColorStop(1, '#0c1a18');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(218,178,101,.78)';
  ctx.lineWidth = 7;
  rrPath(ctx, 12, 12, w - 24, h - 24, 34);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(218,178,101,.34)';
  ctx.lineWidth = 2;
  rrPath(ctx, 28, 28, w - 56, h - 56, 24);
  ctx.stroke();
  // central title
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const shine = ctx.createLinearGradient(0, 50, 0, 190);
  shine.addColorStop(0, '#f8e5b4');
  shine.addColorStop(0.45, '#d7ad68');
  shine.addColorStop(1, '#8b6539');
  ctx.fillStyle = shine;
  ctx.font = '900 116px "Songti SC", "STSong", serif';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '26px';
  ctx.fillText('司辰方寸', w / 2 + 12, 110);
  ctx.fillStyle = 'rgba(216,176,105,.86)';
  ctx.font = '600 30px Baskerville, Georgia, serif';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '10px';
  ctx.fillText('4 : 4 4   ·   西 堤 街 坊 局', w / 2, 199);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  // corner gear ornaments
  ctx.strokeStyle = 'rgba(219,181,110,.55)';
  ctx.lineWidth = 4;
  for (const cx of [112, w - 112]) {
    drawGear2D(ctx, cx, h / 2, 42, 14, 0.25, 0.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, h / 2, 20, 0, TAU);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeEnvironment(renderer) {
  const w = 1024;
  const h = 512;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#27221d');
  bg.addColorStop(0.45, '#1b1612');
  bg.addColorStop(1, '#090706');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  // warm lamp pools
  const blobs = [
    [170, 160, 170, '#ffd18a', 0.9],
    [520, 104, 130, '#ffbe6e', 0.55],
    [870, 218, 160, '#f7a454', 0.5],
    [720, 320, 110, '#b87438', 0.35],
  ];
  for (const [x, y, r, color, a] of blobs) {
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(0.25, color + 'aa');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = a;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1;
  // cool rainy window reflection
  for (const [x, n] of [[0, 4], [250, 3]]) {
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = `rgba(122,179,196,${0.26 + i * 0.04})`;
      ctx.fillRect(x + i * 54, 60, 26, 150);
    }
  }
  // bright horizon slits
  ctx.fillStyle = 'rgba(255,214,147,.13)';
  ctx.fillRect(0, 250, w, 5);
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const env = pmrem.fromEquirectangular(tex).texture;
  tex.dispose();
  pmrem.dispose();
  return env;
}

function makeRadialTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)', size = 128) {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.45, inner.replace(/[\d.]+\)$/, '0.55)'));
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ------------------------------------------------------------------ */
/* Shape helpers                                                        */
/* ------------------------------------------------------------------ */

function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  const rad = Math.min(r, w / 2, h / 2);
  s.moveTo(x + rad, y);
  s.lineTo(x + w - rad, y);
  s.quadraticCurveTo(x + w, y, x + w, y + rad);
  s.lineTo(x + w, y + h - rad);
  s.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  s.lineTo(x + rad, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - rad);
  s.lineTo(x, y + rad);
  s.quadraticCurveTo(x, y, x + rad, y);
  s.closePath();
  return s;
}

function roundedRectPath(w, h, r) {
  const p = new THREE.Path();
  const x = -w / 2;
  const y = -h / 2;
  const rad = Math.min(r, w / 2, h / 2);
  p.moveTo(x + rad, y);
  p.lineTo(x + w - rad, y);
  p.quadraticCurveTo(x + w, y, x + w, y + rad);
  p.lineTo(x + w, y + h - rad);
  p.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  p.lineTo(x + rad, y + h);
  p.quadraticCurveTo(x, y + h, x, y + h - rad);
  p.lineTo(x, y + rad);
  p.quadraticCurveTo(x, y, x + rad, y);
  p.closePath();
  return p;
}

function frameShape(wOuter, hOuter, rOuter, wInner, hInner, rInner) {
  const shape = roundedRectShape(wOuter, hOuter, rOuter);
  shape.holes.push(roundedRectPath(wInner, hInner, rInner));
  return shape;
}

function frameGeometry(wOuter, hOuter, rOuter, wInner, hInner, rInner) {
  const geo = new THREE.ShapeGeometry(frameShape(wOuter, hOuter, rOuter, wInner, hInner, rInner), 24);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function flatShapeGeometry(shape, curveSegments = 24) {
  const geo = new THREE.ShapeGeometry(shape, curveSegments);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function gearShape(radius, teeth = 12, depth = 0.24, hole = 0.28) {
  const outer = new THREE.Shape();
  const step = TAU / teeth;
  const r1 = radius * (1 + depth);
  let first = true;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const pts = [
      [radius, a - step * 0.5],
      [radius, a - step * 0.3],
      [r1, a - step * 0.22],
      [r1, a + step * 0.22],
      [radius, a + step * 0.3],
    ];
    for (const [rr, aa] of pts) {
      const x = Math.cos(aa) * rr;
      const y = Math.sin(aa) * rr;
      if (first) {
        outer.moveTo(x, y);
        first = false;
      } else outer.lineTo(x, y);
    }
  }
  outer.closePath();
  if (hole > 0) {
    const h = new THREE.Path();
    h.absarc(0, 0, radius * hole, 0, TAU, true);
    outer.holes.push(h);
  }
  return outer;
}

function flatGearGeometry(radius, teeth, depth = 0.22, thickness = 0.035, hole = 0.28) {
  const shape = gearShape(radius, teeth, depth, hole);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelSize: thickness * 0.22,
    bevelThickness: thickness * 0.22,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`图片加载失败：${src}`));
    img.src = src;
  });
}

/* ------------------------------------------------------------------ */
/* TableScene                                                          */
/* ------------------------------------------------------------------ */

export class TableScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.parent = canvas.parentElement;
    this.ready = false;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090706);
    this.scene.fog = new THREE.FogExp2(0x090706, 0.018);
    this.camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.1, 70);
    this.renderer = null;
    this.tweens = [];
    this.effects = [];
    this.trembles = new Map();
    this.cardGroups = Array(9).fill(null);
    this.gauges = {};
    this.displayState = null;
    this.displayStats = null;
    this.ghost = null;
    this.hoverFrame = null;
    this.time = 0;
    this._lastFrame = performance.now();
    this.pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    this.cameraState = { dist: 14.6, basePos: new THREE.Vector3(), target: CAMERA.target.clone() };
    this.shake = 0;
    this.ambientTick = 0;
    this.lastGaugeUiUpdate = 0;
    this.onFrame = null;
    this._width = 1;
    this._height = 1;
    this._unit = 1;
    this._needsResize = true;
    this._boundLoop = this._loop.bind(this);
    this._onPointerMove = (e) => {
      this.pointer.tx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      this.pointer.ty = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    };
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
  }

  async init() {
    this._initRenderer();
    await this._loadTextures();
    this._buildMaterials();
    this.scene.environment = makeEnvironment(this.renderer);
    this.scene.environmentIntensity = 1.05;
    this._buildStatic();
    this._buildGauges();
    this._resize();
    this._ro = new ResizeObserver(() => this._resize());
    this._ro.observe(this.parent);
    window.addEventListener('resize', () => this._resize(), { passive: true });
    this.ready = true;
    this._lastFrame = performance.now();
    requestAnimationFrame(this._boundLoop);
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.27;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
  }

  async _loadTextures() {
    const whiteIds = WHITE_CARDS.map((c) => c.id);
    const ids = [...CARDS.map((c) => c.id), ...whiteIds, 'blank', 'blank_ash', 'back'];
    const entries = await Promise.all(
      ids.map(async (id) => {
        const img = await loadImage(`cards/${id}.svg`);
        const c = makeCanvas(720, 1020);
        c.getContext('2d').drawImage(img, 0, 0, 720, 1020);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
        tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.needsUpdate = true;
        return [id, tex];
      }),
    );
    this.textures = Object.fromEntries(entries);
    this.tex = {
      wood: makeWoodTexture({ size: 1024, base: '#4e331e', dark: '#27170d', light: '#8b5d38', seed: 9, repeat: [2.4, 1.8], density: 1.1 }),
      boardWood: makeWoodTexture({ size: 768, base: '#6e4a2a', dark: '#3d2716', light: '#a77a4d', seed: 21, repeat: [1, 1], density: 0.8 }),
      cloth: makeClothTexture(),
      brushed: makeBrushedTexture(),
      steam: makeRadialTexture('rgba(232,225,209,0.8)', 'rgba(232,225,209,0)', 128),
      glowWarm: makeRadialTexture('rgba(255,223,166,0.9)', 'rgba(255,160,70,0)', 128),
      glowCool: makeRadialTexture('rgba(149,222,240,0.85)', 'rgba(80,150,200,0)', 128),
      spark: makeRadialTexture('rgba(255,239,193,1)', 'rgba(255,150,62,0)', 64),
      dust: makeRadialTexture('rgba(255,231,184,0.8)', 'rgba(255,231,184,0)', 32),
      plaque: makePlaqueTexture(),
      slot: Array.from({ length: 9 }, (_, cell) => makeSlotTexture(cell)),
    };
  }

  _buildMaterials() {
    const r = this.tex.brushed;
    this.mat = {
      brass: new THREE.MeshStandardMaterial({ color: 0xd0a057, metalness: 0.94, roughness: 1, roughnessMap: r, envMapIntensity: 1.42 }),
      brassDark: new THREE.MeshStandardMaterial({ color: 0x896237, metalness: 0.86, roughness: 1, roughnessMap: r, envMapIntensity: 1.2 }),
      brassBright: new THREE.MeshStandardMaterial({ color: 0xedc17a, metalness: 0.96, roughness: 0.34, envMapIntensity: 1.68 }),
      iron: new THREE.MeshStandardMaterial({ color: 0x34312d, metalness: 0.7, roughness: 0.62, envMapIntensity: 0.7 }),
      wood: new THREE.MeshStandardMaterial({ map: this.tex.wood, color: 0xffffff, roughness: 0.72, metalness: 0.02 }),
      boardWood: new THREE.MeshStandardMaterial({ map: this.tex.boardWood, color: 0xffffff, roughness: 0.64, metalness: 0.02 }),
      cloth: new THREE.MeshStandardMaterial({
        map: this.tex.cloth,
        color: 0xb2dfcb,
        roughness: 0.98,
        metalness: 0,
        emissive: new THREE.Color(0x0a2b24),
        emissiveIntensity: 0.24,
      }),
      leather: new THREE.MeshStandardMaterial({ map: this.tex.slot[0], color: 0x45382a, roughness: 0.78, metalness: 0.25 }),
      paperBody: new THREE.MeshStandardMaterial({ color: 0xd2bd96, roughness: 0.8, metalness: 0 }),
      rimRed: new THREE.MeshStandardMaterial({ color: 0xb63c2b, metalness: 0.46, roughness: 0.32, emissive: 0x5e0d07, emissiveIntensity: 0.7 }),
      rimBlue: new THREE.MeshStandardMaterial({ color: 0x26698f, metalness: 0.46, roughness: 0.32, emissive: 0x062b43, emissiveIntensity: 0.7 }),
      rimAsh: new THREE.MeshStandardMaterial({ color: 0x665b4e, metalness: 0.08, roughness: 0.92, emissive: 0x000000, emissiveIntensity: 0 }),
      cornerRed: new THREE.MeshStandardMaterial({ color: 0xe6a277, metalness: 0.9, roughness: 0.3, emissive: 0x38170b, emissiveIntensity: 0.3 }),
      cornerBlue: new THREE.MeshStandardMaterial({ color: 0x9ac8df, metalness: 0.9, roughness: 0.27, emissive: 0x071e2d, emissiveIntensity: 0.3 }),
      ledRed: new THREE.MeshStandardMaterial({ color: 0x8f2418, metalness: 0.25, roughness: 0.22, emissive: 0xff4e2e, emissiveIntensity: 1.45 }),
      ledBlue: new THREE.MeshStandardMaterial({ color: 0x164762, metalness: 0.25, roughness: 0.22, emissive: 0x51b5ff, emissiveIntensity: 1.45 }),
      ledOff: new THREE.MeshStandardMaterial({ color: 0x4a3b2b, metalness: 0.45, roughness: 0.38, emissive: 0x000000, emissiveIntensity: 0 }),
      needle: new THREE.MeshStandardMaterial({ color: 0x2b1c13, metalness: 0.6, roughness: 0.36, envMapIntensity: 0.9 }),
      ceramic: new THREE.MeshStandardMaterial({ color: 0xdcd0b9, roughness: 0.32, metalness: 0.02, envMapIntensity: 0.75 }),
      tea: new THREE.MeshPhysicalMaterial({ color: 0x4d2214, roughness: 0.11, metalness: 0.05, clearcoat: 0.8, clearcoatRoughness: 0.08 }),
      glass: new THREE.MeshPhysicalMaterial({ color: 0xd4dfd3, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.19, depthWrite: false, clearcoat: 1, clearcoatRoughness: 0.04 }),
      flame: new THREE.MeshBasicMaterial({ color: 0xffd27d, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }),
      flameCore: new THREE.MeshBasicMaterial({ color: 0xfff5c2, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }),
    };
    this.geos = {
      rivet: new THREE.SphereGeometry(0.032, 12, 8),
      gearCorner: flatGearGeometry(0.255, 14, 0.22, 0.035, 0.26),
      hubSmall: new THREE.CylinderGeometry(0.072, 0.072, 0.06, 20),
      cardRim: frameGeometry(TABLE_GEO.cardW + 0.085, TABLE_GEO.cardH + 0.085, 0.085, TABLE_GEO.cardW - 0.025, TABLE_GEO.cardH - 0.025, 0.045),
      cardBody: new RoundedBoxGeometry(TABLE_GEO.cardW + 0.03, 0.048, TABLE_GEO.cardH + 0.03, 3, 0.04),
      cardTop: new THREE.PlaneGeometry(TABLE_GEO.cardW, TABLE_GEO.cardH),
      cardCorner: new RoundedBoxGeometry(0.105, 0.018, 0.105, 2, 0.028),
      portNozzle: new THREE.CylinderGeometry(0.038, 0.064, 0.14, 12),
      portCollar: new THREE.CylinderGeometry(0.07, 0.072, 0.04, 14),
      arrowGear: flatGearGeometry(0.115, 14, 0.24, 0.03, 0.3),
      arrowHead: (() => {
        const s = new THREE.Shape();
        s.moveTo(0, 0.17);
        s.lineTo(0.083, 0.065);
        s.lineTo(0.034, 0.065);
        s.lineTo(0.034, -0.025);
        s.lineTo(-0.034, -0.025);
        s.lineTo(-0.034, 0.065);
        s.lineTo(-0.083, 0.065);
        s.closePath();
        return flatShapeGeometry(s);
      })(),
      gaugeRim: new THREE.TorusGeometry(0.4, 0.035, 10, 64),
      gaugeCasing: new THREE.CylinderGeometry(0.43, 0.48, 0.14, 48),
      gaugeBase: new THREE.CylinderGeometry(0.5, 0.53, 0.06, 48),
      dial: new THREE.CircleGeometry(0.392, 64),
      glowRing: new THREE.RingGeometry(0.33, 0.4, 48),
      led: new THREE.SphereGeometry(0.058, 16, 10),
      ledBezel: new THREE.TorusGeometry(0.072, 0.014, 8, 22),
    };
  }

  /* ------------------------------------------------------------------ */
  /* 场景搭建                                                              */
  /* ------------------------------------------------------------------ */

  _buildStatic() {
    const G = TABLE_GEO;
    const scene = this.scene;

    // lights
    this.hemi = new THREE.HemisphereLight(0xafc9d5, 0x382317, 1.38);
    scene.add(this.hemi);
    this.keyLight = new THREE.DirectionalLight(0xffe1b6, 4.05);
    this.keyLight.position.set(-4.5, 10, 5.5);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.left = -7;
    this.keyLight.shadow.camera.right = 7;
    this.keyLight.shadow.camera.top = 7;
    this.keyLight.shadow.camera.bottom = -7;
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 24;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    scene.add(this.keyLight);
    this.rimLight = new THREE.DirectionalLight(0x7da9be, 1.32);
    this.rimLight.position.set(6, 5, -6);
    scene.add(this.rimLight);
    this.frontFill = new THREE.DirectionalLight(0xffd5a2, 0.95);
    this.frontFill.position.set(2.5, 6, 6.5);
    scene.add(this.frontFill);
    this.ambientLift = new THREE.AmbientLight(0x7a6249, 0.24);
    scene.add(this.ambientLift);

    // table
    const table = new THREE.Mesh(new THREE.PlaneGeometry(30, 22), this.mat.wood);
    table.rotation.x = -Math.PI / 2;
    table.position.y = 0;
    table.receiveShadow = true;
    scene.add(table);

    // green baize mat
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 8.9), this.mat.cloth);
    mat.rotation.x = -Math.PI / 2;
    mat.position.set(0, 0.006, 0.22);
    mat.receiveShadow = true;
    scene.add(mat);

    // dark under-mat edge (gives the cloth a stitched physical rim)
    const matEdge = new THREE.Mesh(
      new RoundedBoxGeometry(10.86, 0.028, 8.96, 4, 0.09),
      new THREE.MeshStandardMaterial({ color: 0x16100b, roughness: 0.88, metalness: 0.02 }),
    );
    // 深色包边要压在绿绒布下面，否则会遮住整块台布（0.028 高的盒顶曾是 0.007）。
    matEdge.position.set(0, -0.013, 0.22);
    matEdge.receiveShadow = true;
    scene.add(matEdge);

    // board (reassigned in _buildBoard to keep the function readable)
    this._buildBoard();

    // props
    this._buildLamp();
    this._buildTea();
    this._buildClamp();
    this._buildDeckStack();
    this._buildAtmosphere();
  }

  _buildBoard() {
    const G = TABLE_GEO;
    const scene = this.scene;
    const boardGroup = new THREE.Group();
    boardGroup.name = 'board';
    scene.add(boardGroup);
    this.boardGroup = boardGroup;

    const base = new THREE.Mesh(new RoundedBoxGeometry(G.boardW, 0.22, G.boardD, 5, 0.095), this.mat.boardWood);
    base.position.y = G.boardY;
    base.castShadow = true;
    base.receiveShadow = true;
    boardGroup.add(base);

    // leather inlay
    const inlay = new THREE.Mesh(new THREE.PlaneGeometry(G.boardW - 0.32, G.boardD - 0.32), new THREE.MeshStandardMaterial({ color: 0x1c1712, roughness: 0.8, metalness: 0.08 }));
    inlay.rotation.x = -Math.PI / 2;
    inlay.position.y = 0.213;
    inlay.receiveShadow = true;
    boardGroup.add(inlay);

    // outer brass frame
    const outerFrame = new THREE.Mesh(frameGeometry(G.boardW - 0.055, G.boardD - 0.055, 0.1, G.boardW - 0.29, G.boardD - 0.29, 0.065), this.mat.brass);
    outerFrame.position.y = 0.224;
    outerFrame.castShadow = true;
    outerFrame.receiveShadow = true;
    boardGroup.add(outerFrame);

    const innerLine = new THREE.Mesh(frameGeometry(G.boardW - 0.315, G.boardD - 0.315, 0.06, G.boardW - 0.34, G.boardD - 0.34, 0.05), this.mat.brassDark);
    innerLine.position.y = 0.225;
    boardGroup.add(innerLine);

    // nine engraved slot plates + frames
    for (let cell = 0; cell < 9; cell++) {
      const x = (cellCol(cell) - 1) * G.cellX;
      const z = (cellRow(cell) - 1) * G.cellZ;
      const mat = new THREE.MeshStandardMaterial({
        map: this.tex.slot[cell],
        transparent: true,
        alphaTest: 0.1,
        roughness: 0.68,
        metalness: 0.32,
        envMapIntensity: 0.8,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(G.slotW, G.slotD), mat);
      plate.rotation.x = -Math.PI / 2;
      plate.position.set(x, 0.218, z);
      plate.receiveShadow = true;
      boardGroup.add(plate);

      const frame = new THREE.Mesh(frameGeometry(G.slotW + 0.04, G.slotD + 0.04, 0.085, G.slotW - 0.02, G.slotD - 0.02, 0.06), this.mat.brass);
      frame.position.set(x, 0.224, z);
      frame.castShadow = true;
      boardGroup.add(frame);
    }

    // grid bars
    for (const x of [-G.cellX / 2, G.cellX / 2]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.014, G.boardD - 0.52), this.mat.brassDark);
      bar.position.set(x, 0.226, 0);
      boardGroup.add(bar);
    }
    for (const z of [-G.cellZ / 2, G.cellZ / 2]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(G.boardW - 0.52, 0.014, 0.032), this.mat.brassDark);
      bar.position.set(0, 0.226, z);
      boardGroup.add(bar);
    }

    // rivets
    const rivets = [];
    for (const x of [-(G.boardW / 2 - 0.115), G.boardW / 2 - 0.115]) {
      for (const z of [-3.05, -1.54, 0, 1.54, 3.05]) rivets.push([x, 0.246, z]);
    }
    for (const z of [-(G.boardD / 2 - 0.115), G.boardD / 2 - 0.115]) {
      for (const x of [-2.72, -1.36, 1.36, 2.72]) rivets.push([x, 0.246, z]);
    }
    for (const [x, y, z] of rivets) {
      const rv = new THREE.Mesh(this.geos.rivet, this.mat.brassBright);
      rv.position.set(x, y, z);
      rv.scale.y = 0.55;
      rv.castShadow = true;
      boardGroup.add(rv);
    }

    // corner ornamental gears (slowly turning)
    this.gearOrnaments = [];
    for (const [x, z, spin] of [
      [-(G.boardW / 2 - 0.22), -(G.boardD / 2 - 0.22), 0.06],
      [G.boardW / 2 - 0.22, -(G.boardD / 2 - 0.22), -0.05],
      [-(G.boardW / 2 - 0.22), G.boardD / 2 - 0.22, -0.045],
      [G.boardW / 2 - 0.22, G.boardD / 2 - 0.22, 0.055],
    ]) {
      const gear = new THREE.Mesh(this.geos.gearCorner, this.mat.brass);
      gear.position.set(x, 0.226, z);
      gear.castShadow = true;
      boardGroup.add(gear);
      const hub = new THREE.Mesh(this.geos.hubSmall, this.mat.brassDark);
      hub.position.set(x, 0.27, z);
      boardGroup.add(hub);
      this.gearOrnaments.push({ mesh: gear, spin });
    }

    // corner filigree arcs
    for (const [x, z, ry] of [
      [-(G.boardW / 2 - 0.65), -(G.boardD / 2 - 0.65), 0],
      [G.boardW / 2 - 0.65, -(G.boardD / 2 - 0.65), Math.PI / 2],
      [G.boardW / 2 - 0.65, G.boardD / 2 - 0.65, Math.PI],
      [-(G.boardW / 2 - 0.65), G.boardD / 2 - 0.65, -Math.PI / 2],
    ]) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.013, 6, 28, Math.PI * 0.72), this.mat.brassDark);
      arc.rotation.x = -Math.PI / 2;
      arc.rotation.z = ry;
      arc.position.set(x, 0.228, z);
      boardGroup.add(arc);
    }

    // nameplate
    const plateBase = new THREE.Mesh(new RoundedBoxGeometry(3.08, 0.075, 0.56, 4, 0.055), this.mat.brass);
    plateBase.position.set(0, 0.205, -(G.boardD / 2 + 0.17));
    plateBase.castShadow = true;
    boardGroup.add(plateBase);
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(2.92, 0.487),
      new THREE.MeshStandardMaterial({ map: this.tex.plaque, roughness: 0.44, metalness: 0.28, envMapIntensity: 0.75 }),
    );
    plaque.rotation.x = -Math.PI / 2;
    plaque.position.set(0, 0.246, -(G.boardD / 2 + 0.17));
    boardGroup.add(plaque);
    this.nameplate = plaque;

    // card layer
    this.cardLayer = new THREE.Group();
    this.cardLayer.name = 'cards';
    scene.add(this.cardLayer);

    // ghost + hover ring
    this.hoverFrame = new THREE.Mesh(
      frameGeometry(G.slotW + 0.02, G.slotD + 0.02, 0.085, G.slotW - 0.07, G.slotD - 0.07, 0.06),
      new THREE.MeshBasicMaterial({ color: 0xffdc98, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.hoverFrame.position.y = 0.232;
    this.hoverFrame.visible = false;
    this.hoverFrame.renderOrder = 6;
    scene.add(this.hoverFrame);
  }

  _buildGauges() {
    const G = TABLE_GEO;
    for (const lid of LINE_IDS) {
      const meta = LINE_META[lid];
      const isRow = meta.type === 'row';
      const x = isRow ? G.rowGaugeX : (meta.index - 1) * G.cellX;
      const z = isRow ? (meta.index - 1) * G.cellZ : G.colGaugeZ;
      const group = new THREE.Group();
      group.position.set(x, 0.108, z);
      group.rotation.x = 0.34;
      group.name = `gauge-${lid}`;

      const base = new THREE.Mesh(this.geos.gaugeBase, this.mat.brassDark);
      base.position.y = -0.09;
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);
      const casing = new THREE.Mesh(this.geos.gaugeCasing, this.mat.brass);
      casing.position.y = -0.005;
      casing.castShadow = true;
      group.add(casing);

      const faceCanvas = makeCanvas(512, 512);
      const faceCtx = faceCanvas.getContext('2d');
      drawGaugeFace(faceCtx, meta, 14, false);
      const faceTex = new THREE.CanvasTexture(faceCanvas);
      faceTex.colorSpace = THREE.SRGBColorSpace;
      faceTex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      const dialMat = new THREE.MeshStandardMaterial({
        map: faceTex,
        roughness: 0.44,
        metalness: 0.18,
        emissive: new THREE.Color(0x000000),
        emissiveMap: faceTex,
        emissiveIntensity: 0,
        envMapIntensity: 0.55,
      });
      const dial = new THREE.Mesh(this.geos.dial, dialMat);
      dial.rotation.x = -Math.PI / 2;
      dial.position.y = 0.075;
      group.add(dial);

      const rim = new THREE.Mesh(this.geos.gaugeRim, this.mat.brassBright);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.076;
      rim.castShadow = true;
      group.add(rim);

      // 领地指示灯：当前这条线谁领先，表圈上的小灯就亮谁的阵营色。
      const ledPos = new THREE.Vector3(0.286, 0.097, -0.258);
      const ledBezel = new THREE.Mesh(this.geos.ledBezel, this.mat.brassDark);
      ledBezel.rotation.x = Math.PI / 2;
      ledBezel.position.copy(ledPos);
      group.add(ledBezel);
      const territoryLed = new THREE.Mesh(this.geos.led, this.mat.ledOff);
      territoryLed.position.copy(ledPos);
      territoryLed.position.y += 0.004;
      territoryLed.scale.y = 0.62;
      group.add(territoryLed);
      const territoryGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.tex.glowWarm,
          color: 0xff6a45,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      territoryGlow.position.set(ledPos.x, 0.17, ledPos.z);
      territoryGlow.scale.set(0.4, 0.4, 1);
      group.add(territoryGlow);

      // glass cover
      const glass = new THREE.Mesh(this.geos.dial, this.mat.glass);
      glass.rotation.x = -Math.PI / 2;
      glass.position.y = 0.092;
      glass.scale.set(0.985, 0.985, 1);
      glass.renderOrder = 3;
      group.add(glass);

      // needle
      const needle = new THREE.Group();
      needle.position.y = 0.088;
      const ns = new THREE.Shape();
      ns.moveTo(-0.11, 0.025);
      ns.lineTo(0.36, 0.0);
      ns.lineTo(-0.11, -0.025);
      ns.lineTo(-0.06, 0.0);
      ns.closePath();
      const needleGeo = new THREE.ShapeGeometry(ns);
      needleGeo.rotateX(-Math.PI / 2);
      const needleMesh = new THREE.Mesh(needleGeo, this.mat.needle);
      needleMesh.castShadow = true;
      needle.add(needleMesh);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.05, 0.03, 20), this.mat.brassBright);
      hub.position.y = 0.008;
      needle.add(hub);
      group.add(needle);

      const glow = new THREE.Mesh(
        this.geos.glowRing,
        new THREE.MeshBasicMaterial({ color: 0xff5e3b, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      glow.rotation.x = -Math.PI / 2;
      glow.position.y = 0.103;
      glow.renderOrder = 4;
      group.add(glow);

      this.scene.add(group);
      const g = {
        id: lid,
        meta,
        group,
        basePos: new THREE.Vector3(x, 0.108, z),
        faceCtx,
        faceTex,
        dialMat,
        needle,
        glow,
        glowMat: glow.material,
        territoryLed,
        territoryGlow,
        leader: undefined,
        currentAngle: 135 * DEG,
        targetAngle: 135 * DEG,
        danger: false,
        pressure: 0,
        threshold: 14,
        weld: false,
        lastThreshold: null,
        lastWeld: null,
        shakingUntil: 0,
        steamTimer: 0,
        phase: Math.random() * TAU,
      };
      this.gauges[lid] = g;
    }
  }

  _buildLamp() {
    const grp = new THREE.Group();
    grp.position.set(-4.22, 0.02, -2.83);
    grp.rotation.y = 0.34;
    this.scene.add(grp);
    const m = this.mat;

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.46, 0.11, 40), m.brassDark);
    base.position.y = 0.055;
    base.castShadow = true;
    base.receiveShadow = true;
    grp.add(base);
    const footRing = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 8, 40), m.brass);
    footRing.rotation.x = Math.PI / 2;
    footRing.position.y = 0.12;
    grp.add(footRing);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.11, 0.36, 24), m.brass);
    stem.position.y = 0.3;
    stem.castShadow = true;
    grp.add(stem);
    const tank = new THREE.Mesh(new THREE.SphereGeometry(0.26, 32, 20), m.brass);
    tank.scale.y = 0.8;
    tank.position.y = 0.58;
    tank.castShadow = true;
    grp.add(tank);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.036, 10, 40), m.brassBright);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.72;
    grp.add(collar);
    const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.17, 32), m.brassDark);
    burner.position.y = 0.83;
    grp.add(burner);

    // glass chimney
    const points = [
      new THREE.Vector2(0.12, 0.0),
      new THREE.Vector2(0.215, 0.0),
      new THREE.Vector2(0.235, 0.12),
      new THREE.Vector2(0.205, 0.36),
      new THREE.Vector2(0.135, 0.6),
      new THREE.Vector2(0.15, 0.7),
      new THREE.Vector2(0.13, 0.72),
    ];
    const chimney = new THREE.Mesh(new THREE.LatheGeometry(points, 40), m.glass);
    chimney.position.y = 0.9;
    chimney.material.side = THREE.DoubleSide;
    chimney.renderOrder = 2;
    grp.add(chimney);

    // flame
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.26, 16), m.flame);
    flame.position.y = 1.08;
    grp.add(flame);
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.17, 16), m.flameCore);
    core.position.y = 1.05;
    grp.add(core);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.glowWarm, color: 0xffbd73, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.position.y = 1.13;
    glow.scale.set(1.5, 1.5, 1);
    grp.add(glow);

    // handle
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.028, 10, 28, Math.PI * 1.08), m.brass);
    handle.position.set(0.29, 0.62, 0);
    handle.rotation.z = -Math.PI * 0.52;
    handle.rotation.y = 0.1;
    grp.add(handle);

    this.lampLight = new THREE.PointLight(0xffad67, 26, 9, 2);
    this.lampLight.position.set(-4.2, 1.15, -2.8);
    this.scene.add(this.lampLight);
    this.lamp = { group: grp, flame, core, glow, baseIntensity: 26 };

    // a little ink pot + loose stamps on the other side of the lamp
    const ink = new THREE.Group();
    ink.position.set(-4.0, 0.02, -2.0);
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.19, 28), new THREE.MeshStandardMaterial({ color: 0x191815, roughness: 0.28, metalness: 0.32 }));
    jar.position.y = 0.095;
    jar.castShadow = true;
    ink.add(jar);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.035, 28), m.brass);
    lid.position.y = 0.2;
    ink.add(lid);
    this.scene.add(ink);
  }

  _buildTea() {
    const grp = new THREE.Group();
    grp.position.set(4.38, 0.02, -3.02);
    this.scene.add(grp);
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.58, 0.035, 48), this.mat.ceramic);
    saucer.position.y = 0.035;
    saucer.castShadow = true;
    saucer.receiveShadow = true;
    grp.add(saucer);
    const saucerRing = new THREE.Mesh(new THREE.TorusGeometry(0.57, 0.02, 8, 48), this.mat.brassDark);
    saucerRing.rotation.x = Math.PI / 2;
    saucerRing.position.y = 0.056;
    grp.add(saucerRing);

    const cupOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.27, 0.36, 40, 1, true), this.mat.ceramic);
    cupOuter.material.side = THREE.DoubleSide;
    cupOuter.position.y = 0.24;
    cupOuter.castShadow = true;
    grp.add(cupOuter);
    const cupBottom = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.25, 0.04, 32), this.mat.ceramic);
    cupBottom.position.y = 0.075;
    grp.add(cupBottom);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.018, 8, 48), this.mat.brassBright);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.422;
    grp.add(rim);
    const tea = new THREE.Mesh(new THREE.CircleGeometry(0.365, 48), this.mat.tea);
    tea.rotation.x = -Math.PI / 2;
    tea.position.y = 0.376;
    grp.add(tea);
    // surface highlight
    const shine = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.16, 24, 1, 0.2, 1.1), new THREE.MeshBasicMaterial({ color: 0xffdba0, transparent: true, opacity: 0.2, side: THREE.DoubleSide }));
    shine.rotation.x = -Math.PI / 2;
    shine.position.y = 0.378;
    grp.add(shine);

    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.032, 10, 30, Math.PI * 1.45), this.mat.ceramic);
    handle.position.set(0.43, 0.25, 0);
    handle.rotation.z = -Math.PI * 0.64;
    grp.add(handle);

    // porcelain blue pattern on the cup (thin bands)
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.345, 0.008, 6, 48), new THREE.MeshBasicMaterial({ color: 0x31586a, transparent: true, opacity: 0.55 }));
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.3;
    grp.add(band);

    this.tea = { group: grp, spout: new THREE.Vector3(4.16, 0.48, -3.0) };
  }

  _buildClamp() {
    const grp = new THREE.Group();
    grp.position.set(-4.0, 0.035, 0.52);
    grp.rotation.y = 0.2;
    this.scene.add(grp);
    const m = this.mat;
    const mk = (geo, mat, x, y, z, cast = true) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = cast;
      grp.add(mesh);
      return mesh;
    };
    mk(new THREE.BoxGeometry(0.085, 0.12, 0.92), m.brass, -0.19, 0.09, 0.0);
    mk(new THREE.BoxGeometry(0.085, 0.12, 0.92), m.brass, 0.19, 0.09, 0.0);
    mk(new THREE.BoxGeometry(0.5, 0.12, 0.095), m.brass, 0, 0.09, -0.41);
    mk(new THREE.BoxGeometry(0.36, 0.04, 0.14), m.brassBright, 0, 0.16, -0.41);
    // threaded rod and handle
    const rod = mk(new THREE.CylinderGeometry(0.036, 0.036, 0.95, 20), m.brassDark, 0.35, 0.09, 0.28);
    rod.rotation.z = Math.PI / 2;
    const handleBar = mk(new THREE.CylinderGeometry(0.05, 0.05, 0.46, 20), m.brassBright, 0.8, 0.09, 0.28);
    handleBar.rotation.x = Math.PI / 2;
    for (const z of [0.05, 0.28, 0.5]) {
      const nut = mk(new THREE.TorusGeometry(0.055, 0.018, 8, 6), m.brassDark, 0.35, 0.09, z);
      nut.rotation.y = Math.PI / 2;
    }
    // small hinged pointer / lever
    const pointer = mk(new THREE.ConeGeometry(0.07, 0.3, 4), m.brassBright, 0.0, 0.22, -0.62);
    pointer.rotation.x = Math.PI / 2;
    // red-blue tiny beads to echo ±2
    const beadR = mk(new THREE.SphereGeometry(0.055, 16, 12), new THREE.MeshStandardMaterial({ color: 0xc34532, metalness: 0.3, roughness: 0.32, emissive: 0x541005, emissiveIntensity: 0.6 }), 0.04, 0.22, 0.45);
    const beadB = mk(new THREE.SphereGeometry(0.055, 16, 12), new THREE.MeshStandardMaterial({ color: 0x3e84a1, metalness: 0.3, roughness: 0.32, emissive: 0x092736, emissiveIntensity: 0.6 }), -0.1, 0.22, 0.45);
    this.clampRoot = grp;
    grp.visible = false;
  }

  _buildDeckStack() {
    const grp = new THREE.Group();
    grp.position.set(4.12, 0.025, 2.82);
    grp.rotation.y = -0.22;
    this.scene.add(grp);
    const bottom = new THREE.Mesh(new RoundedBoxGeometry(0.89, 0.3, 1.13, 4, 0.035), new THREE.MeshStandardMaterial({ color: 0x1a2220, roughness: 0.72, metalness: 0.15 }));
    bottom.position.y = 0.15;
    bottom.castShadow = true;
    grp.add(bottom);
    const backPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 1.06), new THREE.MeshStandardMaterial({ map: this.textures.back, roughness: 0.48, metalness: 0.1 }));
    backPlane.rotation.x = -Math.PI / 2;
    backPlane.position.y = 0.304;
    grp.add(backPlane);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.93, 0.02, 0.11), this.mat.brass);
    strap.position.y = 0.32;
    grp.add(strap);
    this.deckStack = grp;
  }

  _buildAtmosphere() {
    // dust motes
    const count = 180;
    const positions = new Float32Array(count * 3);
    const rand = rngFrom(55);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rand() - 0.5) * 14;
      positions[i * 3 + 1] = 0.4 + rand() * 4.8;
      positions[i * 3 + 2] = (rand() - 0.5) * 12;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: this.tex.dust,
      color: 0xffdda2,
      size: 0.055,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.dust = new THREE.Points(geo, mat);
    this.scene.add(this.dust);

    // gentle steam around the tea and lamps (loop sprites)
    this.steam = [];
    const bases = [
      ...Array.from({ length: 10 }, () => ({ x: 4.32 + (rand() - 0.5) * 0.25, y: 0.5, z: -3.03 + (rand() - 0.5) * 0.22, rise: 1.0 + rand() * 0.55, scale: 0.28 + rand() * 0.22, op: 0.14 + rand() * 0.1 })),
      { x: -4.14, y: 1.38, z: -2.83, rise: 0.9, scale: 0.25, op: 0.1 },
    ];
    for (const b of bases) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: this.tex.steam, color: 0xf0e7d4, transparent: true, opacity: 0, depthWrite: false, blending: THREE.NormalBlending }),
      );
      sprite.position.set(b.x, b.y, b.z);
      this.scene.add(sprite);
      this.steam.push({ sprite, ...b, phase: rand(), speed: 0.045 + rand() * 0.03 });
    }

    // lamp halo sprite already included; a cool top fill from the rainy window
    this.coolFill = new THREE.PointLight(0x80b8cc, 14, 10, 2);
    this.coolFill.position.set(-5.4, 3.1, -4.2);
    this.scene.add(this.coolFill);
  }

  /* ------------------------------------------------------------------ */
  /* 相机 / 尺寸                                                           */
  /* ------------------------------------------------------------------ */

  _resize() {
    const w = Math.max(320, this.parent.clientWidth || window.innerWidth);
    const h = Math.max(200, this.parent.clientHeight || window.innerHeight);
    this._width = w;
    this._height = h;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const aspect = w / h;
    const dist = (CAMERA.coverage * Math.max(1, CAMERA.fitAspect / aspect)) / (2 * Math.tan((CAMERA.fov * DEG) / 2));
    this.cameraState.dist = dist;
    this.cameraState.basePos.set(0, CAMERA.target.y + Math.sin(CAMERA.elevation) * dist, CAMERA.target.z + Math.cos(CAMERA.elevation) * dist);
    this.camera.fov = CAMERA.fov;
    this.camera.updateProjectionMatrix();
    this._unit = h / (CAMERA.coverage * Math.max(1, CAMERA.fitAspect / aspect));
    this._updateCamera(0);
    this._needsResize = false;
  }

  _updateCamera(dt) {
    const p = this.pointer;
    p.x = lerp(p.x, p.tx, 1 - Math.exp(-dt * 2.8));
    p.y = lerp(p.y, p.ty, 1 - Math.exp(-dt * 2.8));
    const base = this.cameraState.basePos;
    const target = this.cameraState.target;
    this.camera.position.set(base.x + p.x * 0.17, base.y + p.y * 0.055, base.z);
    this.camera.lookAt(target.x, target.y, target.z);
    if (this.shake > 0.002) {
      this.camera.position.x += Math.sin(this.time * 83) * 0.06 * this.shake;
      this.camera.position.y += Math.sin(this.time * 113 + 0.7) * 0.05 * this.shake;
      this.camera.position.z += Math.sin(this.time * 67 + 0.4) * 0.04 * this.shake;
      this.shake *= Math.exp(-dt * 5.5);
    } else {
      this.shake = 0;
    }
    this.camera.updateMatrixWorld();
  }

  projectWorld(vec3) {
    const p = vec3.clone().project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this._width, y: (-p.y * 0.5 + 0.5) * this._height };
  }

  projectPoint(x, y, z) {
    return this.projectWorld(new THREE.Vector3(x, y, z));
  }

  cellCenter(cell) {
    return { x: (cellCol(cell) - 1) * TABLE_GEO.cellX, z: (cellRow(cell) - 1) * TABLE_GEO.cellZ };
  }

  cellRect(cell) {
    const { x, z } = this.cellCenter(cell);
    const hw = TABLE_GEO.cellX / 2 - 0.025;
    const hd = TABLE_GEO.cellZ / 2 - 0.025;
    const y = 0.252;
    const pts = [
      this.projectPoint(x - hw, y, z - hd),
      this.projectPoint(x + hw, y, z - hd),
      this.projectPoint(x + hw, y, z + hd),
      this.projectPoint(x - hw, y, z + hd),
    ];
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  }

  gaugeScreenPoint(lid) {
    const g = this.gauges[lid];
    return this.projectWorld(new THREE.Vector3(g.basePos.x, 0.34, g.basePos.z));
  }

  gaugeTicketPoint(lid) {
    const meta = LINE_META[lid];
    const g = this.gauges[lid];
    if (!g) return { x: 0, y: 0 };
    const p = this.gaugeScreenPoint(lid);
    const u = this._unit;
    // 标签让开表盘：横排放表盘右侧，纵列放表盘正下方，露出指针、玻璃与蒸汽。
    const raw = meta.type === 'row'
      ? { x: p.x + 0.44 * u + 62, y: p.y - 0.04 * u }
      : { x: p.x, y: p.y + 0.43 * u + 16 };
    // 窄牌桌时把标签夹回可视区，避免被场景边缘裁掉。
    const halfW = 58;
    const halfH = 28;
    return {
      x: clamp(raw.x, halfW + 6, this._width - halfW - 6),
      y: clamp(raw.y, halfH + 6, this._height - halfH - 6),
    };
  }

  cardChipPoint(cell, rotation) {
    const { x, z } = this.cellCenter(cell);
    const localZ = TABLE_GEO.cardH / 2 - 0.085;
    const a = -rotation * (Math.PI / 2);
    const rx = Math.sin(a) * localZ;
    const rz = Math.cos(a) * localZ;
    return this.projectPoint(x + rx, 0.325, z + rz);
  }

  /* ------------------------------------------------------------------ */
  /* 贴图 -> 棋盘                                                         */
  /* ------------------------------------------------------------------ */

  _createCard(inst) {
    const G = TABLE_GEO;
    const card = CARD_BY_ID[inst.cardId];
    const root = new THREE.Group();
    root.name = `card-${inst.uid}`;
    const ownerRimMat = inst.owner === 'red' ? this.mat.rimRed : this.mat.rimBlue;
    const ownerCornerMat = inst.owner === 'red' ? this.mat.cornerRed : this.mat.cornerBlue;
    const body = new THREE.Mesh(this.geos.cardBody, inst.blank ? this.mat.rimAsh : ownerRimMat);
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);
    const texKey = inst.blank ? (Number(inst.ashValue) > 0 ? 'blank_ash' : 'blank') : inst.cardId;
    const topMat = new THREE.MeshStandardMaterial({
      map: this.textures[texKey],
      roughness: 0.62,
      metalness: 0.04,
      envMapIntensity: 0.5,
    });
    const top = new THREE.Mesh(this.geos.cardTop, topMat);
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0.0265;
    top.receiveShadow = true;
    root.add(top);
    const rimMat = inst.blank ? this.mat.rimAsh : inst.owner === 'red' ? this.mat.rimRed : this.mat.rimBlue;
    const rim = new THREE.Mesh(this.geos.cardRim, rimMat);
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.030;
    rim.castShadow = true;
    root.add(rim);

    // 红方：绯红漆边 + 红铜角标；蓝方：青金石蓝边 + 蓝钢角标。
    // 角标是四块压在纸边的金属包角，空白废纸会收起它们、褪成灰白。
    const corners = new THREE.Group();
    corners.name = 'owner-corners';
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cap = new THREE.Mesh(this.geos.cardCorner, ownerCornerMat);
        cap.position.set(sx * (G.cardW / 2 - 0.072), 0.039, sz * (G.cardH / 2 - 0.072));
        cap.castShadow = true;
        corners.add(cap);
      }
    }
    corners.visible = !inst.blank;
    root.add(corners);

    // 四边铜嘴：用真实的 3D 锥形阀嘴从边框探出，随卡牌整体顺时针转 90°。
    // 每个端口朝向都在卡面上有对应的黄铜指示标与 SVG 铜嘴。
    const portsGroup = new THREE.Group();
    portsGroup.name = 'port-nozzles';
    for (const dir of card.ports || []) {
      const nozzle = new THREE.Mesh(this.geos.portNozzle, this.mat.brassBright);
      const collar = new THREE.Mesh(this.geos.portCollar, this.mat.brassDark);
      const y = 0.061;
      if (dir === 'up') {
        nozzle.position.set(0, y, -(G.cardH / 2 + 0.02));
        nozzle.rotation.x = -Math.PI / 2;
        collar.position.set(0, 0.034, -(G.cardH / 2 + 0.002));
        collar.rotation.x = -Math.PI / 2;
      } else if (dir === 'down') {
        nozzle.position.set(0, y, G.cardH / 2 + 0.02);
        nozzle.rotation.x = Math.PI / 2;
        collar.position.set(0, 0.034, G.cardH / 2 + 0.002);
        collar.rotation.x = Math.PI / 2;
      } else if (dir === 'right') {
        nozzle.position.set(G.cardW / 2 + 0.02, y, 0);
        nozzle.rotation.z = -Math.PI / 2;
        collar.position.set(G.cardW / 2 + 0.002, 0.034, 0);
        collar.rotation.z = -Math.PI / 2;
      } else {
        nozzle.position.set(-(G.cardW / 2 + 0.02), y, 0);
        nozzle.rotation.z = Math.PI / 2;
        collar.position.set(-(G.cardW / 2 + 0.002), 0.034, 0);
        collar.rotation.z = Math.PI / 2;
      }
      nozzle.castShadow = true;
      collar.castShadow = true;
      portsGroup.add(collar, nozzle);
    }
    portsGroup.visible = !inst.blank;
    root.add(portsGroup);
    root.userData = {
      ...inst,
      rotation: inst.blank ? 0 : inst.rotation,
      top,
      topMat,
      rim,
      portsGroup,
      body,
      corners,
      cell: null,
      trembleUntil: 0,
      baseX: 0,
      baseZ: 0,
    };
    return root;
  }

  _placeCardGroup(group, cell) {
    const { x, z } = this.cellCenter(cell);
    const card = CARD_BY_ID[group.userData.cardId];
    const rot = card?.plain ? 0 : group.userData.rotation || 0;
    group.position.set(x, TABLE_GEO.cardY, z);
    group.rotation.set(0, -rot * (Math.PI / 2), 0);
    group.scale.setScalar(1);
    const ud = group.userData;
    ud.cell = cell;
    ud.baseX = x;
    ud.baseZ = z;
  }

  _disposeTremble(cell) {
    this.trembles.delete(cell);
    const g = this.cardGroups[cell];
    if (g) g.position.x = g.userData.baseX;
  }

  /** 同步棋盘、卡牌朝向/空白与压力表到一份状态快照。返回动画 Promise。 */
  async syncBoard(state, options = {}) {
    if (!this.ready) return;
    const animate = options.animate !== false;
    const entryCell = options.entryCell;
    const now = this.time;
    const promises = [];
    const seen = new Set();
    for (let cell = 0; cell < 9; cell++) {
      const inst = state.board[cell];
      if (!inst) continue;
      seen.add(cell);
      let group = this.cardGroups[cell];
      if (!group) {
        group = this._createCard(inst);
        this._placeCardGroup(group, cell);
        group.userData.cell = cell;
        this.cardLayer.add(group);
        this.cardGroups[cell] = group;
        if (animate && entryCell === cell) promises.push(this._animateDrop(group, cell));
      } else {
        const ud = group.userData;
        const wasBlank = ud.blank;
        const prevRotation = ud.rotation || 0;
        // texture / blank change
        if (!wasBlank && inst.blank) {
          ud.topMat.map = this.textures[Number(inst.ashValue) > 0 ? 'blank_ash' : 'blank'];
          ud.topMat.needsUpdate = true;
          ud.rim.material = this.mat.rimAsh;
          ud.body.material = this.mat.rimAsh;
          ud.corners.visible = false;
          ud.portsGroup.visible = false;
          ud.rotation = 0;
          group.rotation.y = 0;
          if (animate) promises.push(this._animateBlankCard(group, cell));
        } else if (wasBlank && !inst.blank) {
          ud.topMat.map = this.textures[inst.cardId];
          ud.topMat.needsUpdate = true;
          ud.rim.material = inst.owner === 'red' ? this.mat.rimRed : this.mat.rimBlue;
          ud.body.material = inst.owner === 'red' ? this.mat.rimRed : this.mat.rimBlue;
          ud.corners.visible = true;
          ud.portsGroup.visible = true;
        }
        const card = CARD_BY_ID[inst.cardId];
        const targetRotation = inst.blank ? 0 : inst.rotation;
        if (card?.plain) {
          // 白牌不物理转向：只切换 横放/纵放 的牌面数字，保持数字始终正立。
          const key = (targetRotation % 2 === 1) ? `${inst.cardId}_b` : inst.cardId;
          if (ud.topMat.map !== this.textures[key]) {
            ud.topMat.map = this.textures[key];
            ud.topMat.needsUpdate = true;
          }
          group.rotation.y = 0;
        } else if (!inst.blank && targetRotation !== prevRotation) {
          const steps = (targetRotation - prevRotation + 4) % 4;
          if (steps > 0 && animate) promises.push(this._animateCardRotation(group, steps));
          else group.rotation.y = -targetRotation * (Math.PI / 2);
        }
        ud.rotation = targetRotation;
        Object.assign(ud, { ...inst, rotation: ud.rotation, cell });
      }
    }
    // remove cards no longer on the board (new game / reset)
    for (let cell = 0; cell < 9; cell++) {
      if (!seen.has(cell) && this.cardGroups[cell]) {
        const g = this.cardGroups[cell];
        this.cardLayer.remove(g);
        this.cardGroups[cell] = null;
        this._disposeTremble(cell);
      }
    }
    this.displayState = state;
    this.displayStats = computeAllLines(state);
    this.setGaugeData(this.displayStats);
    if (this.clampRoot) this.clampRoot.visible = Boolean(state.clamp && state.clamp.available);
    if (animate) await Promise.all(promises);
  }

  _animateDrop(group, cell) {
    return this._tween({
      duration: 420,
      ease: easeOutBack,
      update: (k) => {
        const y = lerp(TABLE_GEO.cardY + 1.05, TABLE_GEO.cardY, k);
        group.position.y = y;
        const s = lerp(0.84, 1, Math.min(1, k * 1.3));
        group.scale.setScalar(s);
      },
      complete: () => {
        group.position.y = TABLE_GEO.cardY;
        group.scale.setScalar(1);
        // little landing puff
        const { x, z } = this.cellCenter(cell);
        this.spawnRing(x, z, 0xd3ab6d, { startScale: 0.85, endScale: 1.35, duration: 0.45, y: 0.3, opacity: 0.36 });
        // 落子瞬间所有铜嘴一起朝各自的朝向喷一口白汽——这是“响应指示标”的 3D 回声。
        this._ventPorts(cell, group.userData.rotation || 0, CARD_BY_ID[group.userData.cardId].ports || []);
      },
    });
  }

  _ventPorts(cell, rotation, basePorts, color = 0xf1ddb4) {
    const { x, z } = this.cellCenter(cell);
    for (const baseDir of basePorts) {
      const dir = rotateDirection(baseDir, rotation);
      const ux = dir === 'right' ? 1 : dir === 'left' ? -1 : 0;
      const uz = dir === 'down' ? 1 : dir === 'up' ? -1 : 0;
      const ox = ux * (ux ? TABLE_GEO.cardW / 2 + 0.08 : 0);
      const oz = uz * (uz ? TABLE_GEO.cardH / 2 + 0.08 : 0);
      this.emitSteam(x + ox, 0.36, z + oz, 3, 0.16, 0.55);
      this.spawnRing(x + ox, z + oz, color, {
        startScale: 0.18,
        endScale: 0.62,
        duration: 0.3,
        y: 0.32,
        opacity: 0.5,
      });
    }
  }

  _animateCardRotation(group, steps) {
    const start = group.rotation.y;
    const delta = -steps * (Math.PI / 2);
    const ud = group.userData;
    return this._tween({
      duration: 320 + Math.min(steps - 1, 2) * 50,
      ease: easeInOutCubic,
      update: (k) => {
        group.rotation.y = start + delta * k;
      },
      complete: () => {
        const rot = ud.rotation;
        group.rotation.y = -rot * (Math.PI / 2);
      },
    });
  }

  _animateBlankCard(group, cell) {
    const { x, z } = this.cellCenter(cell);
    const ud = group.userData;
    return this._tween({
      duration: 360,
      ease: easeOutCubic,
      update: (k) => {
        const s = 1 + Math.sin(k * Math.PI) * 0.075;
        group.scale.setScalar(s);
      },
      complete: () => {
        group.scale.setScalar(1);
        group.position.y = TABLE_GEO.cardY;
      },
    });
  }

  _animateInPlaceTremble(group, cell, duration = 0.45) {
    group.userData.trembleUntil = this.time + duration;
    this.trembles.set(cell, group);
  }

  /* ------------------------------------------------------------------ */
  /* 压力表                                                                */
  /* ------------------------------------------------------------------ */

  _angleForValue(v) {
    return (135 + clamp(v / TABLE_GEO.gaugeMax, 0, 1) * 270) * DEG;
  }

  _redrawGaugeFace(g, threshold, weld) {
    drawGaugeFace(g.faceCtx, g.meta, threshold, weld);
    g.faceTex.needsUpdate = true;
  }

  setGaugeData(stats) {
    for (const lid of LINE_IDS) {
      const g = this.gauges[lid];
      const d = stats[lid];
      if (!g || !d) continue;
      if (g.lastThreshold !== d.threshold || g.lastWeld !== d.weld) {
        this._redrawGaugeFace(g, d.threshold, d.weld);
        g.lastThreshold = d.threshold;
        g.lastWeld = d.weld;
      }
      g.threshold = d.threshold;
      g.weld = d.weld;
      g.pressure = d.total;
      g.danger = Boolean(d.overloaded);
      g.targetAngle = this._angleForValue(d.total);
      const leader = d.red > d.blue ? 'red' : d.blue > d.red ? 'blue' : null;
      if (g.leader !== leader) {
        g.leader = leader;
        g.territoryLed.material = leader === 'red' ? this.mat.ledRed : leader === 'blue' ? this.mat.ledBlue : this.mat.ledOff;
        g.territoryGlow.material.color.setHex(leader === 'red' ? 0xff6242 : 0x56b4ff);
      }
    }
  }

  restoreGauges() {
    if (this.displayStats) this.setGaugeData(this.displayStats);
  }

  shakeGauge(lid, duration = 0.55) {
    const g = this.gauges[lid];
    if (g) g.shakingUntil = this.time + duration;
  }

  /* ------------------------------------------------------------------ */
  /* 幽灵预览                                                              */
  /* ------------------------------------------------------------------ */

  showGhost(cardId, cell, rotation = 0) {
    this.clearGhost();
    const card = CARD_BY_ID[cardId];
    const { x, z } = this.cellCenter(cell);
    const root = new THREE.Group();
    root.position.set(x, 0.29, z);
    root.rotation.y = 0;
    const texKey = cardId;
    const mat = new THREE.MeshBasicMaterial({ map: this.textures[texKey], transparent: true, opacity: 0.98, depthWrite: false, side: THREE.DoubleSide });
    const plane = new THREE.Mesh(this.geos.cardTop, mat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = 0.06;
    plane.renderOrder = 8;
    root.add(plane);
    this.scene.add(root);
    this.ghost = root;
    this.hoverFrame.position.set(x, 0.233, z);
    this.hoverFrame.visible = true;
    this.hoverFrame.userData.phase = 0;
  }

  clearGhost() {
    if (this.ghost) {
      this.scene.remove(this.ghost);
      this.ghost.traverse((o) => {
        if (o.isMesh && o.material && o.material !== this.mat.brassBright) o.material.dispose?.();
      });
      this.ghost = null;
    }
    if (this.hoverFrame) this.hoverFrame.visible = false;
  }

  /* ------------------------------------------------------------------ */
  /* 落子预演：从四边铜嘴拉出发光管路，指向将受影响的格 / 压力表          */
  /* ------------------------------------------------------------------ */

  showPortPreview(cell, cardId, rotation = 0) {
    this.clearPortPreview();
    const card = CARD_BY_ID[cardId];
    if (!card || !card.ports?.length) return;
    const action = BOILER_ACTIONS[card.action] || BOILER_ACTIONS.boost;
    const color = new THREE.Color(action.color).getHex();
    const group = new THREE.Group();
    group.name = 'port-preview';
    const { x, z } = this.cellCenter(cell);
    const ports = card.ports.map((d) => rotateDirection(d, rotation));

    for (const dir of ports) {
      const target = portNeighbor(cell, dir);
      const ux = dir === 'right' ? 1 : dir === 'left' ? -1 : 0;
      const uz = dir === 'down' ? 1 : dir === 'up' ? -1 : 0;
      const sx = x + ux * (ux ? TABLE_GEO.cardW / 2 + 0.02 : 0);
      const sz = z + uz * (uz ? TABLE_GEO.cardH / 2 + 0.02 : 0);
      const tx = target >= 0 ? this.cellCenter(target).x : x + ux * (TABLE_GEO.cellX * 0.98);
      const tz = target >= 0 ? this.cellCenter(target).z : z + uz * (TABLE_GEO.cellZ * 0.98);
      const from = new THREE.Vector3(sx, 0.315, sz);
      const to = new THREE.Vector3(tx, 0.315, tz);

      const lineGeo = new THREE.BufferGeometry().setFromPoints([from, to]);
      const lineMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false });
      const line = new THREE.Line(lineGeo, lineMat);
      line.renderOrder = 6;
      group.add(line);

      // 铜嘴口的一小段亮管
      const stub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 0.16, 8),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }),
      );
      stub.position.copy(from);
      if (ux) stub.rotation.z = Math.PI / 2;
      else stub.rotation.x = Math.PI / 2;
      group.add(stub);

      if (target < 0) continue;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.2, 0.245, 32),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(tx, 0.258, tz);
      ring.renderOrder = 7;
      group.add(ring);

      const arrow = new THREE.Mesh(
        new THREE.ConeGeometry(0.075, 0.19, 8),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }),
      );
      arrow.position.set(from.x + (to.x - from.x) * 0.55, 0.34, from.z + (to.z - from.z) * 0.55);
      if (ux > 0) arrow.rotation.z = -Math.PI / 2;
      else if (ux < 0) arrow.rotation.z = Math.PI / 2;
      else if (uz > 0) arrow.rotation.x = Math.PI / 2;
      else arrow.rotation.x = -Math.PI / 2;
      group.add(arrow);
    }

    // 改表型动作：从落子格再拉一根线到对应的压力表
    for (const lid of LINE_IDS) {
      const meta = LINE_META[lid];
      const onAxis = meta.type === 'row' ? ports.some((d) => d === 'left' || d === 'right') : ports.some((d) => d === 'up' || d === 'down');
      if (!onAxis) continue;
      const g = this.gauges[lid];
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x, 0.32, z),
        new THREE.Vector3(g.basePos.x, 0.36, g.basePos.z),
      ]);
      const line = new THREE.Line(
        lineGeo,
        new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.42, depthWrite: false }),
      );
      line.renderOrder = 6;
      group.add(line);
    }

    this.previewGroup = group;
    this.scene.add(group);
  }

  clearPortPreview() {
    if (!this.previewGroup) return;
    this.scene.remove(this.previewGroup);
    this.previewGroup.traverse((o) => {
      o.geometry?.dispose?.();
      o.material?.dispose?.();
    });
    this.previewGroup = null;
  }

  /* ------------------------------------------------------------------ */
  /* 演出：爆表 / 事件 / 粒子                                               */
  /* ------------------------------------------------------------------ */

  async chargeBurst(event) {
    this.shake = Math.max(this.shake, 0.86);
    this.shakeGauge(event.line, 0.6);
    const g = this.gauges[event.line];
    g.danger = true;
    if (g) {
      g.glowMat.opacity = 0.95;
      g.dialMat.emissive.setHex(0x9b2e1b);
    }
    for (const cell of event.cutCells || []) {
      const cg = this.cardGroups[cell];
      if (cg) this._animateInPlaceTremble(cg, cell, 0.5);
    }
    for (const cell of event.shieldCells || []) {
      const cg = this.cardGroups[cell];
      if (cg) this._animateInPlaceTremble(cg, cell, 0.36);
    }
    // arcs from gauge toward each affected card
    const from = new THREE.Vector3(g.basePos.x + 0.1, 0.42, g.basePos.z);
    const targets = [...(event.cutCells || []), ...(event.shieldCells || [])];
    for (const cell of targets) {
      const { x, z } = this.cellCenter(cell);
      this.spawnArc(from, new THREE.Vector3(x, 0.33, z), (event.shieldCells || []).includes(cell) ? 0x9de5d8 : 0xffd17b, 0.42);
    }
    this.spawnRing(g.basePos.x, g.basePos.z, 0xff7a4e, { startScale: 1.0, endScale: 2.8, duration: 0.6, y: 0.28, opacity: 0.8 });
    this.emitSteam(g.basePos.x, 0.3, g.basePos.z, 8, 0.6, 1.6);
    await sleep(260);
  }

  async releaseBurst(event) {
    this.shake = Math.max(this.shake, 0.62);
    for (const cell of event.cutCells || []) {
      const { x, z } = this.cellCenter(cell);
      this.spawnRing(x, z, 0xffc876, { startScale: 0.9, endScale: 2.3, duration: 0.65, y: 0.31, opacity: 0.95 });
      this.spawnRing(x, z, 0xff5f3d, { startScale: 0.5, endScale: 1.7, duration: 0.5, y: 0.305, opacity: 0.85 });
      this.spawnSparks(x, 0.31, z, { count: 34, colorA: 0xffd992, colorB: 0x8b6a4a, speed: 1.45, up: 1.9, size: 0.075, gravity: 3.2, life: 0.95 });
      this.emitSteam(x, 0.32, z, 4, 0.35, 1.2);
    }
    for (const cell of event.shieldCells || []) {
      const { x, z } = this.cellCenter(cell);
      this.spawnRing(x, z, 0x9de7d5, { startScale: 0.7, endScale: 1.6, duration: 0.55, y: 0.31, opacity: 0.85 });
      this.spawnSparks(x, 0.31, z, { count: 16, colorA: 0xbef7ea, colorB: 0x78c4bd, speed: 0.9, up: 1.2, size: 0.055, gravity: 1.2, life: 0.7 });
    }
    for (const b of event.buffed || []) {
      const { x, z } = this.cellCenter(b.cell);
      this.spawnRing(x, z, 0xf4d386, { startScale: 0.6, endScale: 1.4, duration: 0.55, y: 0.31, opacity: 0.7 });
    }
    const g = this.gauges[event.line];
    if (g) this.spawnSparks(g.basePos.x, 0.33, g.basePos.z, { count: 24, colorA: 0xffe3a5, colorB: 0xff7a43, speed: 1.25, up: 1.45, size: 0.07, gravity: 2.8, life: 0.85 });
    await sleep(210);
  }

  _portJet(fromCell, targetCell, direction, color = 0xf1d6a3) {
    const a = this.cellCenter(fromCell);
    const b = this.cellCenter(targetCell);
    const ux = direction === 'right' ? 1 : direction === 'left' ? -1 : 0;
    const uz = direction === 'down' ? 1 : direction === 'up' ? -1 : 0;
    const sx = a.x + ux * (ux ? TABLE_GEO.cardW / 2 + 0.06 : 0);
    const sz = a.z + uz * (uz ? TABLE_GEO.cardH / 2 + 0.06 : 0);
    this.emitSteam(sx, 0.35, sz, 4, 0.15, 0.75);
    this.spawnRing(sx, sz, color, { startScale: 0.18, endScale: 0.66, duration: 0.32, y: 0.32, opacity: 0.58 });
    this.spawnArc(new THREE.Vector3(sx, 0.34, sz), new THREE.Vector3(b.x, 0.33, b.z), color, 0.25);
  }

  playSplash(splashed = []) {
    for (const s of splashed) {
      const a = this.cellCenter(s.fromCell);
      const b = this.cellCenter(s.targetCell);
      this.spawnArc(new THREE.Vector3(a.x, 0.36, a.z), new THREE.Vector3(b.x, 0.36, b.z), 0xffc87a, 0.3);
      this.spawnSparks(b.x, 0.34, b.z, { count: 10, colorA: 0xffe0a0, colorB: 0xe77a45, speed: 0.7, up: 1.0, size: 0.045, gravity: 1.2, life: 0.55 });
    }
  }

  async playEvents(events = []) {
    if (!events.length) return;
    let waited = false;
    for (const ev of events) {
      if (ev.direction && ev.targetCell != null && ['shield', 'inject', 'steal', 'rotate'].includes(ev.type)) {
        const color = ev.type === 'shield' ? 0xa9eadc : ev.type === 'inject' ? 0xffd28a : ev.type === 'steal' ? 0xc6e4f2 : 0xa9e6df;
        this._portJet(ev.cell, ev.targetCell, ev.direction, color);
        waited = true;
      }
      switch (ev.type) {
        case 'shield': {
          const { x, z } = this.cellCenter(ev.targetCell);
          this.spawnRing(x, z, 0xa9eadc, { startScale: 0.7, endScale: 1.55, duration: 0.6, y: 0.3, opacity: 0.85 });
          this.spawnRing(x, z, 0x7bc4be, { startScale: 0.4, endScale: 1.15, duration: 0.5, y: 0.3, opacity: 0.65 });
          waited = true;
          break;
        }
        case 'inject': {
          const { x, z } = this.cellCenter(ev.targetCell);
          this.spawnSparks(x, 0.33, z, { count: 12, colorA: 0xffe2a1, colorB: 0xdca064, speed: 0.8, up: 1.0, size: 0.05, gravity: 1.1, life: 0.7 });
          waited = true;
          break;
        }
        case 'boundary': {
          const { x, z } = this.cellCenter(ev.cell);
          this.spawnRing(x, z, 0xf4d99f, { startScale: 0.55, endScale: 1.3, duration: 0.5, y: 0.3, opacity: 0.7 });
          this.spawnSparks(x, 0.32, z, { count: 10, colorA: 0xffefc7, colorB: 0xd7b56e, speed: 0.55, up: 0.8, size: 0.045, gravity: 0.8, life: 0.6 });
          waited = true;
          break;
        }
        case 'steal': {
          const a = this.cellCenter(ev.targetCell);
          this.spawnSparks(a.x, 0.33, a.z, { count: 12, colorA: 0xd2efdf, colorB: 0x85b5a8, speed: 0.9, up: 1.1, size: 0.055, gravity: 1.2, life: 0.65 });
          waited = true;
          break;
        }
        case 'rotate': {
          waited = true;
          break;
        }
        case 'whirl': {
          const origin = this.cellCenter(ev.cell);
          for (const t of ev.targets) {
            const q = this.cellCenter(t.cell);
            this.spawnRing(q.x, q.z, 0x9edbd5, { startScale: 0.6, endScale: 1.25, duration: 0.45, y: 0.3, opacity: 0.55 });
            this._portJet(ev.cell, t.cell, t.direction, 0xa9e6df);
          }
          waited = true;
          break;
        }
        case 'alarm': {
          this.shakeGauge(ev.line, 0.55);
          const g = this.gauges[ev.line];
          this.spawnRing(g.basePos.x, g.basePos.z, 0xff6d45, { startScale: 1.0, endScale: 2.1, duration: 0.5, y: 0.26, opacity: 0.7 });
          const a = this.cellCenter(ev.cell);
          this.spawnArc(new THREE.Vector3(a.x, 0.34, a.z), new THREE.Vector3(g.basePos.x, 0.35, g.basePos.z), 0xff9b78, 0.32);
          this.emitSteam(a.x, 0.33, a.z, 4, 0.3, 1.0);
          waited = true;
          break;
        }
        case 'spark': {
          this.shakeGauge(ev.line, 0.45);
          const { x, z } = this.cellCenter(ev.cell);
          this.spawnSparks(x, 0.34, z, { count: 20, colorA: 0xffd179, colorB: 0xf58143, speed: 0.8, up: 1.5, size: 0.06, gravity: 1.5, life: 0.85 });
          const g = this.gauges[ev.line];
          this.spawnArc(new THREE.Vector3(x, 0.36, z), new THREE.Vector3(g.basePos.x, 0.35, g.basePos.z), 0xffb46d, 0.32);
          waited = true;
          break;
        }
        case 'reclaim': {
          const { x, z } = this.cellCenter(ev.cell);
          this.spawnSparks(x, 0.32, z, { count: 18, colorA: 0xffe2a1, colorB: 0xc9a05e, speed: 0.7, up: 1.0, size: 0.055, gravity: 0.6, life: 0.8 });
          for (const tc of ev.targetCells || []) {
            this._portJet(ev.cell, tc, directionFromTo(ev.cell, tc), 0xe6d2a6);
          }
          waited = true;
          break;
        }
        case 'weld': {
          for (const lid of ev.lines) {
            this.shakeGauge(lid, 0.64);
            const g = this.gauges[lid];
            this.spawnArc(new THREE.Vector3(g.basePos.x, 0.36, g.basePos.z), new THREE.Vector3(0, 0.37, 0), 0xaee1dc, 0.45);
            this.spawnRing(g.basePos.x, g.basePos.z, 0xb4e9e4, { startScale: 0.9, endScale: 2.25, duration: 0.7, y: 0.255, opacity: 0.85 });
            this.spawnSparks(g.basePos.x, 0.33, g.basePos.z, { count: 22, colorA: 0xd9f5ef, colorB: 0x6daeb2, speed: 1.0, up: 1.25, size: 0.06, gravity: 1.7, life: 0.85 });
          }
          waited = true;
          break;
        }
        case 'clamp': {
          this.shakeGauge(ev.line, 0.6);
          const g = this.gauges[ev.line];
          this.spawnRing(g.basePos.x, g.basePos.z, ev.value > 0 ? 0xff8457 : 0x96d6e3, { startScale: 0.9, endScale: 2.2, duration: 0.65, y: 0.27, opacity: 0.85 });
          waited = true;
          break;
        }
        case 'pepperRight': {
          const { x, z } = this.cellCenter(ev.targetCell);
          this.spawnSparks(x, 0.32, z, { count: 12, colorA: 0xffdb9c, colorB: 0xe79551, speed: 0.6, up: 0.85, size: 0.05, gravity: 0.8, life: 0.65 });
          waited = true;
          break;
        }
        default:
          break;
      }
    }
    if (waited) await sleep(260);
  }

  /* ------------------------------------------------------------------ */
  /* 粒子与特效                                                            */
  /* ------------------------------------------------------------------ */

  _addEffect(obj, update, dispose) {
    this.scene.add(obj);
    this.effects.push({ obj, age: 0, update, dispose });
  }

  _removeEffect(index) {
    const e = this.effects[index];
    if (!e) return;
    this.scene.remove(e.obj);
    e.dispose?.();
    e.obj.traverse?.((o) => {
      if (o.isMesh || o.isLine || o.isPoints || o.isSprite) {
        o.geometry?.dispose?.();
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose?.());
        else o.material?.dispose?.();
      }
    });
    this.effects.splice(index, 1);
  }

  spawnRing(x, z, color = 0xffd38c, { startScale = 0.8, endScale = 2.2, duration = 0.6, y = 0.31, opacity = 0.8 } = {}) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.31, 0.35, 40), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(startScale);
    mesh.renderOrder = 9;
    this._addEffect(mesh, (e, dt, k) => {
      mesh.scale.setScalar(lerp(startScale, endScale, easeOutCubic(k)));
      mat.opacity = (1 - k) * opacity;
    });
    this.effects[this.effects.length - 1].duration = duration;
  }

  spawnArc(from, to, color = 0xffd17b, duration = 0.32) {
    const pts = [];
    const steps = 14;
    const mid = from.clone().add(to).multiplyScalar(0.5);
    const perp = new THREE.Vector3(-(to.z - from.z), 0, to.x - from.x).normalize();
    const arch = Math.min(0.65, from.distanceTo(to) * 0.17);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const p = from.clone().lerp(to, t);
      const jitter = i === 0 || i === steps ? 0 : (Math.sin(t * Math.PI) * (0.07 + Math.random() * 0.14));
      p.addScaledVector(perp, Math.sin(t * Math.PI) * arch * (Math.random() - 0.5) * 1.7 + (Math.random() - 0.5) * jitter);
      p.y += 0.07 + Math.sin(t * Math.PI) * (0.25 + Math.random() * 0.2);
      pts.push(p.x, p.y, p.z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    const line = new THREE.Line(geo, mat);
    line.renderOrder = 10;
    this._addEffect(line, (e, dt, k) => {
      mat.opacity = Math.pow(1 - k, 1.3) * 0.95;
    });
    this.effects[this.effects.length - 1].duration = duration;
    // bright flash at destination
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.spark, color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    flash.position.copy(to).setY(to.y + 0.04);
    flash.scale.setScalar(0.45);
    this._addEffect(flash, (e, dt, k) => {
      flash.scale.setScalar(0.35 + k * 0.4);
      flash.material.opacity = (1 - k) * 0.85;
    });
    this.effects[this.effects.length - 1].duration = duration + 0.08;
  }

  spawnSparks(x, y, z, { count = 20, colorA = 0xffd485, colorB = 0xff733d, speed = 1.1, up = 1.5, size = 0.065, gravity = 2.4, life = 0.85 } = {}) {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const vels = [];
    const ca = new THREE.Color(colorA);
    const cb = new THREE.Color(colorB);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = x + (Math.random() - 0.5) * 0.2;
      positions[i * 3 + 1] = y + Math.random() * 0.05;
      positions[i * 3 + 2] = z + (Math.random() - 0.5) * 0.2;
      const a = Math.random() * TAU;
      const r = speed * (0.25 + Math.random() * 0.75);
      vels.push({ x: Math.cos(a) * r, y: up * (0.35 + Math.random() * 0.8), z: Math.sin(a) * r * 0.8 });
      const c = ca.clone().lerp(cb, Math.random() * 0.7);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({ size, map: this.tex.spark, vertexColors: true, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
    const points = new THREE.Points(geo, mat);
    points.renderOrder = 11;
    let last = 0;
    this._addEffect(
      points,
      (e, dt, k) => {
        const t = e.age;
        if (last === 0) last = t;
        const pos = geo.attributes.position.array;
        for (let i = 0; i < count; i++) {
          pos[i * 3] = pos[i * 3] + vels[i].x * dt;
          pos[i * 3 + 1] += vels[i].y * dt;
          pos[i * 3 + 2] += vels[i].z * dt;
          vels[i].y -= gravity * dt;
          vels[i].x *= 0.985;
          vels[i].z *= 0.985;
        }
        geo.attributes.position.needsUpdate = true;
        mat.opacity = Math.max(0, 1 - k) ** 0.7;
        mat.size = size * (1 - k * 0.45);
      },
    );
    this.effects[this.effects.length - 1].duration = life;
  }

  emitSteam(x, y, z, count = 6, spread = 0.35, rise = 1.2, opacityScale = 1) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({ map: this.tex.steam, color: 0xece3d2, transparent: true, opacity: 0, depthWrite: false, blending: THREE.NormalBlending });
      const sp = new THREE.Sprite(mat);
      const ox = (Math.random() - 0.5) * spread;
      const oz = (Math.random() - 0.5) * spread;
      sp.position.set(x + ox, y, z + oz);
      const s0 = 0.2 + Math.random() * 0.25;
      sp.scale.setScalar(s0);
      const dx = ox * 0.7 + (Math.random() - 0.5) * 0.15;
      const dz = oz * 0.6;
      const life = 0.85 + Math.random() * 0.6;
      const op = (0.15 + Math.random() * 0.1) * opacityScale;
      this._addEffect(
        sp,
        (e, dt, k) => {
          const t = e.age;
          sp.position.x = x + ox + dx * t;
          sp.position.y = y + rise * t;
          sp.position.z = z + oz + dz * t;
          sp.scale.setScalar(s0 * (0.7 + t * 1.6));
          mat.opacity = Math.sin(Math.min(1, t / life) * Math.PI) * op;
        },
      );
      this.effects[this.effects.length - 1].duration = life;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Tween / Loop                                                         */
  /* ------------------------------------------------------------------ */

  _tween({ duration, delay = 0, ease = easeOutCubic, update, complete }) {
    // 调用方用毫秒书写动画时长；引擎里的 dt 单位是秒，这里统一换算。
    const durSeconds = duration > 10 ? duration / 1000 : duration;
    return new Promise((resolve) => {
      this.tweens.push({ t: 0, delay, duration: durSeconds, ease, update, complete, resolve });
    });
  }

  _updateTweens(dt) {
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i];
      if (tw.delay > 0) {
        tw.delay -= dt;
        continue;
      }
      tw.t += dt;
      const k = Math.min(1, tw.t / tw.duration);
      try {
        tw.update?.(tw.ease(k), k);
      } catch (err) {
        console.error(err);
      }
      if (k >= 1) {
        this.tweens.splice(i, 1);
        try {
          tw.complete?.();
        } catch (err) {
          console.error(err);
        }
        tw.resolve();
      }
    }
  }

  _updateEffects(dt) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.age += dt;
      const k = clamp(e.age / (e.duration || 0.6), 0, 1);
      e.update(e, dt, k);
      if (e.age >= (e.duration || 0.6)) this._removeEffect(i);
    }
  }

  _updateAmbient(dt) {
    this.time += 0; // loop controls time increment; this function is called after time update
    const t = this.time;
    // lamp flicker
    if (this.lamp) {
      const fl = 1 + Math.sin(t * 13.3) * 0.055 + Math.sin(t * 23.7 + 1.3) * 0.035 + Math.sin(t * 7.1) * 0.04;
      this.lampLight.intensity = this.lamp.baseIntensity * fl;
      this.lamp.flame.scale.set(1 + Math.sin(t * 17.1) * 0.045, 1 + Math.sin(t * 14.2 + 0.4) * 0.08, 1);
      this.lamp.glow.material.opacity = 0.58 + Math.sin(t * 8.4) * 0.06;
      this.lamp.glow.scale.setScalar(1.45 + Math.sin(t * 11.2) * 0.08);
    }
    // dust drift
    if (this.dust) this.dust.rotation.y = Math.sin(t * 0.035) * 0.04;
    // steam loops
    for (const s of this.steam) {
      const k = (t * s.speed + s.phase) % 1;
      s.sprite.position.set(s.x + Math.sin(t * 0.8 + s.phase * 9) * 0.08 * k, s.y + k * s.rise, s.z + Math.cos(t * 0.6 + s.phase * 8) * 0.06 * k);
      s.sprite.scale.setScalar(s.scale * (0.55 + k * 1.55));
      s.sprite.material.opacity = Math.sin(k * Math.PI) * s.op;
      s.sprite.material.rotation = Math.sin(t * 0.35 + s.phase * 5) * 0.2;
    }
    // slow ornamental gears
    if (this.gearOrnaments) {
      for (const g of this.gearOrnaments) g.mesh.rotation.y = t * g.spin;
    }
    // ghost / hover frame pulse
    if (this.ghost) {
      this.ghost.position.y = 0.29 + Math.sin(t * 3.6) * 0.018;
      if (this.hoverFrame.visible) this.hoverFrame.material.opacity = 0.62 + Math.sin(t * 4.4) * 0.26;
    }
    // trembles
    for (const [cell, group] of [...this.trembles.entries()]) {
      if (t >= group.userData.trembleUntil) {
        group.position.x = group.userData.baseX;
        group.position.z = group.userData.baseZ;
        this.trembles.delete(cell);
      } else {
        group.position.x = group.userData.baseX + Math.sin(t * 89 + cell * 2.2) * 0.018;
        group.position.z = group.userData.baseZ + Math.cos(t * 74 + cell) * 0.012;
      }
    }
  }

  _updateGauges(dt) {
    for (const lid of LINE_IDS) {
      const g = this.gauges[lid];
      if (!g) continue;
      const jitter = g.danger ? 0.016 : g.threshold > 0 && g.pressure >= g.threshold - 3 ? 0.006 : 0;
      const target = g.targetAngle + Math.sin(this.time * 49 + g.phase) * jitter;
      g.currentAngle = lerp(g.currentAngle, target, 1 - Math.exp(-dt * 8.5));
      g.needle.rotation.y = -g.currentAngle;
      const ratio = g.threshold > 0 ? g.pressure / g.threshold : 0;
      const near = !g.weld && !g.danger && ratio >= 0.8;
      const targetGlow = g.danger
        ? 0.62 + Math.sin(this.time * 8.5 + g.phase) * 0.2
        : near
          ? 0.16 + Math.sin(this.time * 5.2 + g.phase) * 0.07
          : 0;
      g.glowMat.color.setHex(g.danger ? 0xff5e3b : near ? 0xffa45e : 0xff5e3b);
      g.glowMat.opacity = lerp(g.glowMat.opacity, targetGlow, 1 - Math.exp(-dt * 7));

      // 接近红线时表盘开始漏汽；越接近越频繁，爆表时再加量。
      if (ratio >= 0.8 && !g.weld) {
        g.steamTimer -= dt;
        if (g.steamTimer <= 0) {
          g.steamTimer = g.danger ? 0.08 : ratio >= 0.93 ? 0.12 : 0.2;
          const puffs = g.danger ? 3 : ratio >= 0.93 ? 2 : 1;
          this.emitSteam(g.basePos.x, 0.36, g.basePos.z, puffs + 2, 0.14, 1.35, g.danger ? 4 : 3.2);
          if (g.danger) this.shakeGauge(g.id, 0.18);
        }
      } else {
        g.steamTimer = 0;
      }

      const territoryTarget = g.leader ? 0.55 + Math.sin(this.time * 3.8 + g.phase) * 0.16 : 0;
      g.territoryGlow.material.opacity = lerp(
        g.territoryGlow.material.opacity,
        territoryTarget,
        1 - Math.exp(-dt * 5),
      );
      const e = g.danger ? 0.26 + Math.sin(this.time * 9 + g.phase) * 0.08 : 0;
      g.dialMat.emissive.setRGB(e * 0.6, e * 0.11, e * 0.05);
      g.dialMat.emissiveIntensity = g.danger ? 1 : 0;
      // gauge shake
      if (g.shakingUntil > this.time) {
        g.group.position.x = g.basePos.x + Math.sin(this.time * 91 + g.phase) * 0.022;
        g.group.position.z = g.basePos.z + Math.cos(this.time * 77 + g.phase) * 0.018;
      } else {
        g.group.position.x = g.basePos.x;
        g.group.position.z = g.basePos.z;
      }
    }
  }

  _loop() {
    requestAnimationFrame(this._boundLoop);
    if (!this.ready) return;
    const now = performance.now();
    const dt = Math.min(Math.max(0, (now - this._lastFrame) / 1000), 0.05);
    this._lastFrame = now;
    this.time += dt;
    this._updateCamera(dt);
    this._updateTweens(dt);
    this._updateGauges(dt);
    this._updateAmbient(dt);
    this._updateEffects(dt);
    this.renderer.render(this.scene, this.camera);
    this.onFrame?.();
  }

  /** 新开一局前清空所有临时动效（不销毁静态布景）。 */
  resetBoard() {
    for (let cell = 0; cell < 9; cell++) {
      if (this.cardGroups[cell]) {
        this.cardLayer.remove(this.cardGroups[cell]);
        this.cardGroups[cell] = null;
      }
    }
    this.trembles.clear();
    for (let i = this.effects.length - 1; i >= 0; i--) this._removeEffect(i);
    this.clearGhost();
    this.clearPortPreview();
    const pending = this.tweens.splice(0);
    for (const tw of pending) tw.resolve?.();
    this.shake = 0;
    this.displayState = null;
    this.displayStats = null;
    this.time = this.time;
  }
}
