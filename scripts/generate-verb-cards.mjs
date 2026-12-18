/**
 * 《司辰方寸 · 4:44》全套卡牌资产生成器 (v3.2 铜版晒纸与黄铜司辰框全兼容定稿版)
 *
 * 生成资产：
 *  - public/cards/01.svg .. 15.svg   十五张风物动词牌（内嵌高清铜版彩绘原画 + 矢量黄铜司辰框/双轴表盘/八角动词钮/四边蒸汽铜嘴）
 *  - public/cards/art/01.jpg .. 15.jpg 独立原画资产拷贝
 *  - public/cards/w1.svg .. w8.svg (+ _b) 八张象牙晒纸试压白牌
 *  - public/cards/blank.svg          标准局 0/0 蒸汽裁讫空白废纸
 *  - public/cards/blank_ash.svg      死灰局 3/3 锅炉焦烬死灰废纸
 *  - public/cards/back.svg           4:44 六线星盘玑镂黄铜牌背
 *  - public/cards/index.json         卡牌索引清单
 *
 * 说明：全部采用纯 SVG 1.1 矢量投影与精确基线定位（零 feDropShadow 滤镜依赖、零 dominant-baseline 跨引擎偏差），
 * 在 Chrome / Safari / WebKit / Firefox / Three.js CanvasTexture / librsvg / UE5 中 100% 一致渲染。
 *
 * 运行：npm run cards
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARDS, WHITE_CARDS } from '../src/game/cards.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'public/cards');
const OUT_ART = resolve(OUT, 'art');
const SRC_ART = resolve(ROOT, 'scripts/card-art');

mkdirSync(OUT, { recursive: true });
mkdirSync(OUT_ART, { recursive: true });

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

const SERIF_NUM = "Baskerville, 'Palatino Linotype', 'Book Antiqua', Georgia, 'Times New Roman', serif";
const SERIF_CJK = "'Songti SC', 'STSong', 'Noto Serif CJK SC', 'Source Han Serif SC', 'SimSun', serif";

/** 计算无跨平台偏差的精确字母基线 Y 坐标（光学中心 cy -> alphabetic baseline） */
const numBaseY = (cy, fontSize) => (cy + fontSize * 0.35).toFixed(1);
const cjkBaseY = (cy, fontSize) => (cy + fontSize * 0.36).toFixed(1);

/* ------------------------------------------------------------------ */
/* 几何辅助函数                                                         */
/* ------------------------------------------------------------------ */

function gearPath(cx, cy, r, teeth = 16, depth = 0.16) {
  const pts = [];
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i += 1) {
    const a = i * step;
    const add = (rr, ang) => pts.push([cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr]);
    add(r, a - step * 0.36);
    add(r * (1 + depth), a - step * 0.2);
    add(r * (1 + depth), a + step * 0.2);
    add(r, a + step * 0.36);
  }
  return `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L')} Z`;
}

function dialTicks(cx, cy, rInner, rOuter, count = 12, majorEvery = 3, color = '#e6c17a', sw = 1.4, opacity = 0.75) {
  let out = '';
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2;
    const major = i % majorEvery === 0;
    const r1 = major ? rInner - 2.5 : rInner;
    const x1 = cx + Math.sin(a) * r1;
    const y1 = cy - Math.cos(a) * r1;
    const x2 = cx + Math.sin(a) * rOuter;
    const y2 = cy - Math.cos(a) * rOuter;
    out += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="${major ? (sw * 1.65).toFixed(1) : sw}" stroke-linecap="round" opacity="${major ? Math.min(1, opacity + 0.18).toFixed(2) : opacity}"/>`;
  }
  return out;
}

function octPath(cx, cy, w, h, cut = 13) {
  const x0 = cx - w / 2;
  const x1 = cx + w / 2;
  const y0 = cy - h / 2;
  const y1 = cy + h / 2;
  return `M${x0 + cut} ${y0} H${x1 - cut} L${x1} ${y0 + cut} V${y1 - cut} L${x1 - cut} ${y1} H${x0 + cut} L${x0} ${y1 - cut} V${y0 + cut} Z`;
}

/* ------------------------------------------------------------------ */
/* 稀有度与动词主题配置                                                  */
/* ------------------------------------------------------------------ */

const RARITY_THEME = {
  common: {
    label: '普通',
    outerTrim: '#a88451',
    channelFill: '#241911',
    innerStroke: '#c9a166',
    gemFill: '#b89464',
    gemStroke: '#f0d5a3',
    plaqueBg1: '#231912',
    plaqueBg2: '#130d09',
  },
  rare: {
    label: '稀有',
    outerTrim: '#d8b06c',
    channelFill: '#132d31',
    innerStroke: '#6db6bf',
    gemFill: '#3b9aa6',
    gemStroke: '#d9f4f5',
    plaqueBg1: '#152b2e',
    plaqueBg2: '#0c181a',
  },
  mythic: {
    label: '传说',
    outerTrim: '#f3cc81',
    channelFill: '#3e1712',
    innerStroke: '#e7a95c',
    gemFill: '#cf4232',
    gemStroke: '#ffe3a8',
    plaqueBg1: '#311510',
    plaqueBg2: '#180a07',
  },
};

function verbTheme(card) {
  const mag = card.verb === 'rotate' ? '90°' : `${card.n > 0 ? '+' : '−'}${Math.abs(card.n)}`;
  if (card.verb === 'rotate') {
    return {
      mag,
      label: '拨向',
      bg1: '#173b3a',
      bg2: '#0c1f20',
      rim: '#79d6ca',
      accent: '#aef0e6',
      nozzleGlow: '#7fe2d5',
      pillBg: '#102929',
    };
  }
  if (card.verb === 'value') {
    const up = card.n >= 0;
    return up
      ? {
          mag,
          label: '校码',
          bg1: '#3e2810',
          bg2: '#201307',
          rim: '#f1c26d',
          accent: '#ffe2a4',
          nozzleGlow: '#f5c975',
          pillBg: '#291a0a',
        }
      : {
          mag,
          label: '校码',
          bg1: '#23273b',
          bg2: '#121522',
          rim: '#94b8e6',
          accent: '#cbe0fa',
          nozzleGlow: '#95bee8',
          pillBg: '#171a29',
        };
  }
  const drop = card.n < 0;
  return drop
    ? {
        mag,
        label: '调阀',
        bg1: '#481913',
        bg2: '#240b08',
        rim: '#f4845f',
        accent: '#ffc3ab',
        nozzleGlow: '#ff8962',
        pillBg: '#2d0f0b',
      }
    : {
        mag,
        label: '调阀',
        bg1: '#342613',
        bg2: '#1c1409',
        rim: '#e9a863',
        accent: '#ffd8aa',
        nozzleGlow: '#eea962',
        pillBg: '#24190c',
      };
}

/* ------------------------------------------------------------------ */
/* 矢量精密动词图标                                                      */
/* ------------------------------------------------------------------ */

function verbMechanismSvg(card, vt) {
  if (card.verb === 'rotate') {
    return `<g transform="translate(0 -10)">
      <g transform="rotate(-14)">
        <rect x="-9.5" y="-12.5" width="19" height="25" rx="3" fill="none" stroke="${vt.accent}" stroke-width="2.1"/>
        <line x1="-6.5" y1="-8.5" x2="6.5" y2="8.5" stroke="${vt.rim}" stroke-width="1.3" opacity=".75"/>
        <circle cx="3.8" cy="-5.5" r="2" fill="${vt.accent}"/>
        <circle cx="-3.8" cy="5.5" r="2" fill="${vt.rim}"/>
      </g>
      <path d="M-20 -3 A20 20 0 0 1 15 -12.5" fill="none" stroke="${vt.accent}" stroke-width="2.7" stroke-linecap="round"/>
      <path d="M11.5 -18.5 L18.5 -11.5 L9.5 -9.5 Z" fill="${vt.accent}"/>
      <path d="M20 3 A20 20 0 0 1 -15 12.5" fill="none" stroke="${vt.rim}" stroke-width="2.4" stroke-linecap="round" opacity=".88"/>
      <path d="M-11.5 18.5 L-18.5 11.5 L-9.5 9.5 Z" fill="${vt.rim}" opacity=".88"/>
    </g>`;
  }
  if (card.verb === 'value') {
    const isPlus = card.n >= 0;
    return `<g transform="translate(0 -10)">
      <circle r="18.5" fill="none" stroke="${vt.rim}" stroke-width="1.5" stroke-dasharray="2.5 3.5" opacity=".78"/>
      <path d="M-17 -8 V-14.5 H-8.5 M17 -8 V-14.5 H8.5 M-17 8 V14.5 H-8.5 M17 8 V14.5 H8.5" fill="none" stroke="${vt.rim}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      ${
        isPlus
          ? `<path d="M-9.5 -2 H9.5 M0 -11.5 V7.5" stroke="${vt.accent}" stroke-width="3.4" stroke-linecap="round"/>
             <path d="M-7.5 12.5 H7.5" stroke="${vt.rim}" stroke-width="2.4" stroke-linecap="round" opacity=".85"/>`
          : `<path d="M-10.5 -1 H10.5" stroke="${vt.accent}" stroke-width="3.6" stroke-linecap="round"/>
             <path d="M-5.5 -8.5 L0 -13.5 L5.5 -8.5 M-5.5 6.5 L0 11.5 L5.5 6.5" fill="none" stroke="${vt.rim}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>`
      }
    </g>`;
  }
  return `<g transform="translate(0 -10)">
    <path d="M-20 -8.5 A22 22 0 0 1 20 -8.5" fill="none" stroke="#ff6e4a" stroke-width="3.2" stroke-linecap="round"/>
    <circle r="16" fill="none" stroke="${vt.accent}" stroke-width="2.8"/>
    <circle r="11" fill="none" stroke="${vt.rim}" stroke-width="1.1" opacity=".7"/>
    <g stroke="${vt.rim}" stroke-width="2.2" stroke-linecap="round">
      <line x1="-14.5" y1="0" x2="14.5" y2="0"/>
      <line x1="-7.2" y1="-12.5" x2="7.2" y2="12.5"/>
      <line x1="7.2" y1="-12.5" x2="-7.2" y2="12.5"/>
    </g>
    <circle r="4.6" fill="${vt.bg1}" stroke="${vt.accent}" stroke-width="2.2"/>
    <circle r="1.7" fill="${vt.accent}"/>
  </g>`;
}

/* ------------------------------------------------------------------ */
/* 四边铸造黄铜蒸汽铜嘴（与 3D 牌桌边缘阀嘴 1:1 对位）                     */
/* ------------------------------------------------------------------ */

const NOZZLE_ANCHOR = {
  up: { x: 240, y: 21, rot: 0 },
  right: { x: 459, y: 340, rot: 90 },
  down: { x: 240, y: 659, rot: 180 },
  left: { x: 21, y: 340, rot: 270 },
};

function brassNozzlesSvg(ports, vt) {
  if (!ports || !ports.length) return '';
  let conduits = '';
  if (ports.includes('up')) {
    conduits += `<line x1="158" y1="21" x2="322" y2="21" stroke="url(#brassBright)" stroke-width="3" opacity=".88"/>`;
  }
  if (ports.includes('down')) {
    conduits += `<line x1="158" y1="659" x2="322" y2="659" stroke="url(#brassBright)" stroke-width="3" opacity=".88"/>`;
  }
  if (ports.includes('left')) {
    conduits += `<line x1="21" y1="236" x2="21" y2="444" stroke="url(#brassBright)" stroke-width="3" opacity=".88"/>`;
  }
  if (ports.includes('right')) {
    conduits += `<line x1="459" y1="236" x2="459" y2="444" stroke="url(#brassBright)" stroke-width="3" opacity=".88"/>`;
  }

  const items = ports
    .map((dir) => {
      const { x, y, rot } = NOZZLE_ANCHOR[dir];
      return `<g transform="translate(${x} ${y}) rotate(${rot})">
      <rect x="-36" y="-4" width="72" height="20" rx="6" fill="#070402" opacity=".52"/>
      <rect x="-34" y="-8" width="68" height="19" rx="5" fill="url(#brassDark)" stroke="#140c06" stroke-width="2"/>
      <rect x="-29" y="-5" width="58" height="13" rx="3.5" fill="url(#brassBright)" opacity=".92"/>
      <circle cx="-23" cy="1.5" r="2.3" fill="#23160c"/>
      <circle cx="23" cy="1.5" r="2.3" fill="#23160c"/>
      <path d="M-19 2 L-14 -17 H14 L19 2 Z" fill="url(#brassBright)" stroke="#140c06" stroke-width="2.2" stroke-linejoin="round"/>
      <rect x="-16" y="-20" width="32" height="5" rx="2" fill="#f9e3af" stroke="#1a1008" stroke-width="1.6"/>
      <path d="M0 -15 L10 -3 H4 V7 H-4 V-3 H-10 Z" fill="${vt.nozzleGlow}" stroke="#140c06" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M0 -13 L6 -5 H-6 Z" fill="#fff7df" opacity=".78"/>
    </g>`;
    })
    .join('');

  return `<g class="card-nozzles">${conduits}${items}</g>`;
}

/* ------------------------------------------------------------------ */
/* 右上横行表盘 & 左下纵列表盘                                           */
/* ------------------------------------------------------------------ */

function axisDialSvg({ cx, cy, value, axis }) {
  const isRow = axis === 'row';
  const rimGrad = isRow ? 'url(#brassBright)' : 'url(#tealBrass)';
  const faceGrad = isRow ? 'url(#rowDialFace)' : 'url(#colDialFace)';
  const ringColor = isRow ? '#f0b660' : '#74c8d4';
  const arrowFill = isRow ? '#ffd38a' : '#a4eaf2';
  const numFill = isRow ? '#fff3d6' : '#edf9fa';
  const fontSize = 58;

  const pointerFlange = isRow
    ? `<g>
        <path d="M${cx + 32} ${cy - 12} L${cx + 58} ${cy + 4} L${cx + 32} ${cy + 20} Z" fill="#070402" opacity=".48"/>
        <path d="M${cx + 32} ${cy - 16} L${cx + 57} ${cy} L${cx + 32} ${cy + 16} Z" fill="url(#brassBright)" stroke="#140c06" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M${cx + 37} ${cy - 8} L${cx + 50} ${cy} L${cx + 37} ${cy + 8} Z" fill="${arrowFill}"/>
      </g>`
    : `<g>
        <path d="M${cx - 16} ${cy + 36} L${cx} ${cy + 61} L${cx + 16} ${cy + 36} Z" fill="#070402" opacity=".48"/>
        <path d="M${cx - 16} ${cy + 32} L${cx} ${cy + 57} L${cx + 16} ${cy + 32} Z" fill="url(#tealBrass)" stroke="#0d1417" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M${cx - 8} ${cy + 37} L${cx} ${cy + 50} L${cx + 8} ${cy + 37} Z" fill="${arrowFill}"/>
      </g>`;

  const badgeX = isRow ? cx - 31 : cx + 31;
  const badgeY = cy - 31;
  const arrowGlyph = isRow
    ? `<path d="M-6 0 H5 M1 -4.5 L6 0 L1 4.5" fill="none" stroke="${arrowFill}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`
    : `<path d="M0 -6 V5 M-4.5 1 L0 6 L4.5 1" fill="none" stroke="${arrowFill}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;

  return `<g class="axis-dial">
    <circle cx="${cx}" cy="${cy + 5}" r="47.5" fill="#070402" opacity=".54"/>
    ${pointerFlange}
    <circle cx="${cx}" cy="${cy}" r="45" fill="#140d08" stroke="${rimGrad}" stroke-width="4.2"/>
    <circle cx="${cx}" cy="${cy}" r="40" fill="${faceGrad}" stroke="${ringColor}" stroke-width="1.5" opacity=".96"/>
    ${dialTicks(cx, cy, 32.5, 38, 12, 3, ringColor, 1.3, 0.68)}
    <circle cx="${cx}" cy="${cy}" r="29" fill="none" stroke="${ringColor}" stroke-width=".9" opacity=".38"/>
    <text x="${cx}" y="${numBaseY(cy, fontSize)}" text-anchor="middle" font-family="${SERIF_NUM}" font-weight="700" font-size="${fontSize}" fill="${numFill}" stroke="#0d0805" stroke-width="2" paint-order="stroke">${value}</text>
    <g transform="translate(${badgeX} ${badgeY})">
      <circle cy="2" r="12" fill="#070402" opacity=".48"/>
      <circle r="11.5" fill="#140e0a" stroke="${rimGrad}" stroke-width="1.8"/>
      ${arrowGlyph}
    </g>
  </g>`;
}

/* ------------------------------------------------------------------ */
/* 左上八角机械动词钮                                                    */
/* ------------------------------------------------------------------ */

function verbPlaqueSvg(card, vt) {
  const cx = 84;
  const cy = 86;
  const magSize = card.verb === 'rotate' ? 16 : 18;
  return `<g class="verb-plaque">
    <path d="${octPath(cx, cy + 5, 85, 95, 14.5)}" fill="#070402" opacity=".52"/>
    <path d="${octPath(cx, cy, 82, 92, 14)}" fill="#120c08" stroke="url(#brassBright)" stroke-width="3.6"/>
    <path d="${octPath(cx, cy, 74, 84, 11)}" fill="url(#verbGrad)" stroke="${vt.rim}" stroke-width="1.6"/>
    <g fill="#f3d59b" opacity=".84">
      <circle cx="${cx - 26}" cy="${cy - 33}" r="1.9"/>
      <circle cx="${cx + 26}" cy="${cy - 33}" r="1.9"/>
      <circle cx="${cx - 26}" cy="${cy + 33}" r="1.9"/>
      <circle cx="${cx + 26}" cy="${cy + 33}" r="1.9"/>
    </g>
    <g transform="translate(${cx} ${cy - 3})">
      ${verbMechanismSvg(card, vt)}
    </g>
    <rect x="${cx - 27}" y="${cy + 14}" width="54" height="22" rx="5" fill="${vt.pillBg}" stroke="${vt.rim}" stroke-width="1.4"/>
    <text x="${cx}" y="${numBaseY(cy + 25, magSize)}" text-anchor="middle" font-family="${SERIF_NUM}" font-weight="700" font-size="${magSize}" fill="${vt.accent}" letter-spacing=".4">${vt.mag}</text>
  </g>`;
}

/* ------------------------------------------------------------------ */
/* 底部一体式风物铭牌（融合稀有度宝石与右下微刻编号）                     */
/* ------------------------------------------------------------------ */

function nameplateSvg(card, rt) {
  const nameLen = card.name.length;
  const fontSize = nameLen >= 4 ? 18.5 : nameLen === 3 ? 20 : 21.5;
  const spacing = nameLen >= 4 ? 3 : 6;

  const gem =
    card.rarityKey === 'mythic'
      ? `<g transform="translate(240 580)">
          <path d="M0 -9.5 L10.5 0 L0 9.5 L-10.5 0 Z" fill="url(#brassBright)" stroke="#160d08" stroke-width="1.5"/>
          <path d="M0 -6 L6.8 0 L0 6 L-6.8 0 Z" fill="${rt.gemFill}" stroke="${rt.gemStroke}" stroke-width="1"/>
        </g>`
      : card.rarityKey === 'rare'
        ? `<g transform="translate(240 580)">
            <path d="M0 -8 L8.5 0 L0 8 L-8.5 0 Z" fill="${rt.gemFill}" stroke="${rt.gemStroke}" stroke-width="1.3"/>
          </g>`
        : `<circle cx="240" cy="580" r="4.5" fill="${rt.gemFill}" stroke="${rt.gemStroke}" stroke-width="1.2"/>`;

  return `<g class="card-nameplate">
    <path d="${octPath(240, 610, 200, 46, 10.5)}" fill="#070402" opacity=".54"/>
    <path d="${octPath(240, 605, 196, 44, 10)}" fill="url(#plaqueGrad)" stroke="url(#brassBright)" stroke-width="2.6"/>
    <path d="${octPath(240, 605, 188, 36, 7)}" fill="none" stroke="${rt.innerStroke}" stroke-width=".95" opacity=".72"/>
    <circle cx="154" cy="605" r="2.2" fill="#e9c888" opacity=".88"/>
    <circle cx="326" cy="605" r="2.2" fill="#e9c888" opacity=".88"/>
    ${gem}
    <text x="${(240 + spacing * 0.45).toFixed(1)}" y="${cjkBaseY(605, fontSize)}" text-anchor="middle" font-family="${SERIF_CJK}" font-weight="900" font-size="${fontSize}" fill="#f7e5be" letter-spacing="${spacing}">${esc(card.name)}</text>
  </g>
  <text x="436" y="641" text-anchor="end" font-family="${SERIF_NUM}" font-weight="700" font-size="11" fill="#e6c891" stroke="#160f09" stroke-width="2.4" paint-order="stroke" letter-spacing="1.2" opacity=".9">No.${card.id}</text>`;
}

/* ------------------------------------------------------------------ */
/* 四角星盘雕花与双轴刻度线                                              */
/* ------------------------------------------------------------------ */

function frameFiligreeSvg(card, rt) {
  const isMythic = card.rarityKey === 'mythic';
  const isRare = card.rarityKey === 'rare';

  let rowTicks = '';
  for (let x = 152; x <= 328; x += 16) {
    if (Math.abs(x - 240) < 38 && (card.ports || []).includes('up')) continue;
    const h = x % 32 === 0 ? 6 : 3.5;
    rowTicks += `<line x1="${x}" y1="31" x2="${x}" y2="${31 + h}" stroke="#f0be6e" stroke-width="1.1" opacity=".55"/>`;
  }
  for (let y = 154; y <= 526; y += 16) {
    if (Math.abs(y - 340) < 42 && (card.ports || []).includes('right')) continue;
    const w = y % 32 === 0 ? 6 : 3.5;
    rowTicks += `<line x1="${449 - w}" y1="${y}" x2="449" y2="${y}" stroke="#f0be6e" stroke-width="1.1" opacity=".55"/>`;
  }

  let colTicks = '';
  for (let y = 154; y <= 490; y += 16) {
    if (Math.abs(y - 340) < 42 && (card.ports || []).includes('left')) continue;
    const w = y % 32 === 0 ? 6 : 3.5;
    colTicks += `<line x1="31" y1="${y}" x2="${31 + w}" y2="${y}" stroke="#7bc6d0" stroke-width="1.1" opacity=".55"/>`;
  }
  for (let x = 148; x <= 344; x += 16) {
    if (Math.abs(x - 240) < 104) continue;
    const h = x % 32 === 0 ? 6 : 3.5;
    colTicks += `<line x1="${x}" y1="${649 - h}" x2="${x}" y2="649" stroke="#7bc6d0" stroke-width="1.1" opacity=".55"/>`;
  }

  const mythicCorners = isMythic
    ? `<g stroke="#f6d894" stroke-width="1.3" fill="none" opacity=".82">
        <path d="${gearPath(32, 32, 13, 10, 0.2)}" fill="#2e130e"/>
        <path d="${gearPath(448, 32, 13, 10, 0.2)}" fill="#2e130e"/>
        <path d="${gearPath(32, 648, 13, 10, 0.2)}" fill="#2e130e"/>
        <path d="${gearPath(448, 648, 13, 10, 0.2)}" fill="#2e130e"/>
      </g>`
    : isRare
      ? `<g fill="${rt.gemFill}" stroke="#e9cf99" stroke-width="1.1" opacity=".88">
          <path d="M32 25 l6 6 -6 6 -6 -6Z"/><path d="M448 25 l6 6 -6 6 -6 -6Z"/>
          <path d="M32 643 l6 6 -6 6 -6 -6Z"/><path d="M448 643 l6 6 -6 6 -6 -6Z"/>
        </g>`
      : `<g fill="#c9a166" opacity=".82">
          <circle cx="32" cy="32" r="3.2"/><circle cx="448" cy="32" r="3.2"/>
          <circle cx="32" cy="648" r="3.2"/><circle cx="448" cy="648" r="3.2"/>
        </g>`;

  return `<g class="frame-filigree">
    ${rowTicks}
    ${colTicks}
    <line x1="20" y1="20" x2="44" y2="44" stroke="#f3d497" stroke-width="1.8" opacity=".7"/>
    <line x1="436" y1="636" x2="460" y2="660" stroke="#f3d497" stroke-width="1.8" opacity=".7"/>
    ${mythicCorners}
  </g>`;
}

/* ------------------------------------------------------------------ */
/* 完整动词风物卡 SVG (01..15)                                           */
/* ------------------------------------------------------------------ */

function buildVerbCardSvg(card, artDataUri) {
  const rt = RARITY_THEME[card.rarityKey] || RARITY_THEME.common;
  const vt = verbTheme(card);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1020" viewBox="0 0 480 680">
  <defs>
    <linearGradient id="brassBright" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fbf0c9"/>
      <stop offset=".26" stop-color="#dfb46e"/>
      <stop offset=".55" stop-color="#9e7139"/>
      <stop offset=".8" stop-color="#e7c17e"/>
      <stop offset="1" stop-color="#f7dfa8"/>
    </linearGradient>
    <linearGradient id="brassDark" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#7c582e"/>
      <stop offset=".5" stop-color="#4b3319"/>
      <stop offset="1" stop-color="#291a0c"/>
    </linearGradient>
    <linearGradient id="tealBrass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#d7f0f2"/>
      <stop offset=".3" stop-color="#7abcc6"/>
      <stop offset=".62" stop-color="#3c737d"/>
      <stop offset="1" stop-color="#bfe5e8"/>
    </linearGradient>
    <radialGradient id="rowDialFace" cx=".38" cy=".32" r=".72">
      <stop offset="0" stop-color="#362212"/>
      <stop offset=".58" stop-color="#1d1209"/>
      <stop offset="1" stop-color="#0e0804"/>
    </radialGradient>
    <radialGradient id="colDialFace" cx=".38" cy=".32" r=".72">
      <stop offset="0" stop-color="#1a3740"/>
      <stop offset=".58" stop-color="#0e2026"/>
      <stop offset="1" stop-color="#071115"/>
    </radialGradient>
    <linearGradient id="verbGrad" x1="0" y1="0" x2=".8" y2="1">
      <stop offset="0" stop-color="${vt.bg1}"/>
      <stop offset="1" stop-color="${vt.bg2}"/>
    </linearGradient>
    <linearGradient id="plaqueGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${rt.plaqueBg1}"/>
      <stop offset="1" stop-color="${rt.plaqueBg2}"/>
    </linearGradient>
    <radialGradient id="artInnerVignette" cx=".5" cy=".48" r=".68">
      <stop offset="0" stop-color="#000" stop-opacity="0"/>
      <stop offset=".78" stop-color="#1a1108" stop-opacity="0"/>
      <stop offset="1" stop-color="#160e07" stop-opacity=".32"/>
    </radialGradient>
    <linearGradient id="bottomApron" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#140d08" stop-opacity="0"/>
      <stop offset=".72" stop-color="#140d08" stop-opacity=".14"/>
      <stop offset="1" stop-color="#120b07" stop-opacity=".54"/>
    </linearGradient>
    <clipPath id="artWindowClip">
      <rect x="28" y="28" width="424" height="624" rx="14"/>
    </clipPath>
  </defs>
  <title>${esc(card.name)}</title>

  <!-- 1. 外层黑胡桃漆木包边与稀有度珐琅槽 -->
  <rect width="480" height="680" rx="22" fill="#130d09"/>
  <rect x="6" y="6" width="468" height="668" rx="18" fill="${rt.channelFill}" stroke="${rt.outerTrim}" stroke-width="2.6"/>
  <rect x="13" y="13" width="454" height="654" rx="15" fill="#1b130d" stroke="url(#brassBright)" stroke-width="2"/>

  <!-- 2. 晒纸铜版画心视窗（完整纵向构图，无遮挡） -->
  <g clip-path="url(#artWindowClip)">
    <rect x="28" y="28" width="424" height="624" fill="#efe1c2"/>
    <image href="${artDataUri}" x="24" y="22" width="432" height="648" preserveAspectRatio="xMidYMid slice"/>
    <rect x="28" y="28" width="424" height="624" fill="url(#artInnerVignette)"/>
    <rect x="28" y="510" width="424" height="142" fill="url(#bottomApron)"/>
  </g>

  <!-- 3. 内层黄铜压纸线与稀有度双轴刻度框 -->
  <rect x="28" y="28" width="424" height="624" rx="14" fill="none" stroke="url(#brassBright)" stroke-width="3.2"/>
  <rect x="33" y="33" width="414" height="614" rx="11" fill="none" stroke="${rt.innerStroke}" stroke-width="1.1" opacity=".78"/>
  ${frameFiligreeSvg(card, rt)}

  <!-- 4. 四边铸造黄铜蒸汽铜嘴 -->
  ${brassNozzlesSvg(card.ports, vt)}

  <!-- 5. 左上：八角机械动词钮 -->
  ${verbPlaqueSvg(card, vt)}

  <!-- 6. 右上横行表盘 (→) & 左下纵列表盘 (↓) -->
  ${axisDialSvg({ cx: 394, cy: 86, value: card.row, axis: 'row' })}
  ${axisDialSvg({ cx: 86, cy: 552, value: card.col, axis: 'col' })}

  <!-- 7. 底部一体式风物铭牌与精刻编号 -->
  ${nameplateSvg(card, rt)}
</svg>`;
}

/* ------------------------------------------------------------------ */
/* 试压白牌 SVG (w1..w8 及 _b)                                           */
/* ------------------------------------------------------------------ */

function buildWhiteCardSvg(card, index, swapped = false) {
  const rowVal = swapped ? card.col : card.row;
  const colVal = swapped ? card.row : card.col;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1020" viewBox="0 0 480 680">
  <defs>
    <linearGradient id="brassBright" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#faefc8"/><stop offset=".3" stop-color="#d6ab67"/>
      <stop offset=".6" stop-color="#946936"/><stop offset="1" stop-color="#f2d69c"/>
    </linearGradient>
    <linearGradient id="tealBrass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#d5ecee"/><stop offset=".45" stop-color="#6daab4"/><stop offset="1" stop-color="#3b6e78"/>
    </linearGradient>
    <linearGradient id="ivoryPaper" x1="0" y1="0" x2=".35" y2="1">
      <stop offset="0" stop-color="#faf3e3"/>
      <stop offset=".52" stop-color="#efe2c6"/>
      <stop offset="1" stop-color="#dcc7a1"/>
    </linearGradient>
    <radialGradient id="rowDialFace" cx=".38" cy=".32" r=".72">
      <stop offset="0" stop-color="#362212"/><stop offset=".6" stop-color="#1d1209"/><stop offset="1" stop-color="#0e0804"/>
    </radialGradient>
    <radialGradient id="colDialFace" cx=".38" cy=".32" r=".72">
      <stop offset="0" stop-color="#1a3740"/><stop offset=".6" stop-color="#0e2026"/><stop offset="1" stop-color="#071115"/>
    </radialGradient>
    <pattern id="ragFiber" width="32" height="32" patternUnits="userSpaceOnUse">
      <circle cx="7" cy="9" r=".9" fill="#7c6342" opacity=".13"/>
      <circle cx="23" cy="21" r=".7" fill="#7c6342" opacity=".11"/>
      <path d="M3 26 Q11 23 18 27" fill="none" stroke="#8a6e4b" stroke-width=".5" opacity=".12"/>
    </pattern>
  </defs>
  <title>${esc(card.name)}</title>

  <rect width="480" height="680" rx="22" fill="#17100b"/>
  <rect x="6" y="6" width="468" height="668" rx="18" fill="#251b12" stroke="url(#brassBright)" stroke-width="2.5"/>
  <rect x="22" y="22" width="436" height="636" rx="14" fill="url(#ivoryPaper)" stroke="url(#brassBright)" stroke-width="2.8"/>
  <rect x="22" y="22" width="436" height="636" rx="14" fill="url(#ragFiber)"/>
  <rect x="30" y="30" width="420" height="620" rx="10" fill="none" stroke="#a88450" stroke-width="1.2" opacity=".7"/>

  <g transform="translate(240 322)" opacity=".36" stroke="#7d5d34" fill="none">
    <circle r="138" stroke-width="1.5"/>
    <circle r="126" stroke-width="1" stroke-dasharray="3 8"/>
    <circle r="92" stroke-width="1.6"/>
    <path d="${gearPath(0, 0, 68, 18, 0.14)}" stroke-width="1.6"/>
    <line x1="-152" y1="0" x2="152" y2="0" stroke-width="1"/>
    <line x1="0" y1="-152" x2="0" y2="152" stroke-width="1"/>
    <line x1="-108" y1="-108" x2="108" y2="108" stroke-width="1.3" stroke-dasharray="5 6"/>
  </g>
  <g transform="translate(240 322)">
    <circle cy="4" r="40" fill="#070402" opacity=".32"/>
    <circle r="38" fill="#241911" stroke="url(#brassBright)" stroke-width="2.4"/>
    <circle r="31" fill="none" stroke="#c9a56d" stroke-width=".9" opacity=".6"/>
    <text x="1.5" y="${cjkBaseY(-6, 16)}" text-anchor="middle" font-family="${SERIF_CJK}" font-weight="900" font-size="16" fill="#f4e2c2" letter-spacing="3">试压</text>
    <text x="0" y="${numBaseY(12, 10.5)}" text-anchor="middle" font-family="${SERIF_NUM}" font-weight="700" font-size="10.5" fill="#d3af76" letter-spacing="1.8">4:44</text>
  </g>

  <g transform="translate(84 86)">
    <path d="${octPath(0, 4, 75, 57, 10.5)}" fill="#070402" opacity=".32"/>
    <path d="${octPath(0, 0, 72, 54, 10)}" fill="#261b12" stroke="url(#brassBright)" stroke-width="2.2"/>
    <text x="1" y="${cjkBaseY(-6, 14)}" text-anchor="middle" font-family="${SERIF_CJK}" font-weight="800" font-size="14" fill="#ebd6b0" letter-spacing="2">白牌</text>
    <text x="0" y="${numBaseY(11, 9.5)}" text-anchor="middle" font-family="${SERIF_NUM}" font-weight="700" font-size="9.5" fill="#b89561" letter-spacing="1.5">PLAIN</text>
  </g>

  ${axisDialSvg({ cx: 394, cy: 86, value: rowVal, axis: 'row' })}
  ${axisDialSvg({ cx: 86, cy: 552, value: colVal, axis: 'col' })}

  <g>
    <path d="${octPath(240, 610, 184, 42, 9.5)}" fill="#070402" opacity=".35"/>
    <path d="${octPath(240, 606, 180, 40, 9)}" fill="#261b12" stroke="url(#brassBright)" stroke-width="2.2"/>
    <text x="242" y="${cjkBaseY(606, 18)}" text-anchor="middle" font-family="${SERIF_CJK}" font-weight="800" font-size="18" fill="#f4e2bf" letter-spacing="4">白牌 ${index}</text>
  </g>
  <text x="434" y="639" text-anchor="end" font-family="${SERIF_NUM}" font-weight="700" font-size="11" fill="#735838" letter-spacing="1.4">W-0${index}</text>
</svg>`;
}

/* ------------------------------------------------------------------ */
/* 空白废纸 (0/0) 与 死灰废纸 (3/3)                                      */
/* ------------------------------------------------------------------ */

function buildBlankOrAshSvg(value = 0) {
  const big = Number(value) || 0;
  const isAsh = big > 0;

  if (!isAsh) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1020" viewBox="0 0 480 680">
  <defs>
    <linearGradient id="voidPaper" x1="0" y1="0" x2=".8" y2="1">
      <stop offset="0" stop-color="#cec0a8"/>
      <stop offset=".52" stop-color="#a89982"/>
      <stop offset="1" stop-color="#7c6e5b"/>
    </linearGradient>
    <pattern id="voidSpeck" width="28" height="28" patternUnits="userSpaceOnUse">
      <circle cx="6" cy="8" r="1" fill="#463b2f" opacity=".18"/>
      <circle cx="20" cy="19" r=".9" fill="#fff6e6" opacity=".2"/>
    </pattern>
  </defs>
  <title>空白废纸</title>
  <rect width="480" height="680" rx="22" fill="#17130f"/>
  <rect x="8" y="8" width="464" height="664" rx="18" fill="#25201a" stroke="#6c5d4b" stroke-width="2"/>
  <path d="M28 26 H198 L210 38 L224 26 H452 V654 H268 L254 640 L240 654 H28 V364 L40 348 L28 332 Z" fill="url(#voidPaper)" stroke="#5c4e3e" stroke-width="2.4"/>
  <rect x="28" y="26" width="424" height="628" fill="url(#voidSpeck)"/>

  <!-- 蒸汽裁刀斜切压痕与残断齿轮印 -->
  <line x1="42" y1="54" x2="438" y2="626" stroke="#473c30" stroke-width="4" opacity=".42"/>
  <line x1="42" y1="54" x2="438" y2="626" stroke="#efe3cd" stroke-width="1.2" stroke-dasharray="7 6" opacity=".45"/>
  <g transform="translate(240 326)" opacity=".36" stroke="#41362a" fill="none">
    <path d="${gearPath(0, 0, 108, 20, 0.14)}" stroke-width="2.4"/>
    <circle r="84" stroke-width="1.6" stroke-dasharray="6 6"/>
    <line x1="-68" y1="-68" x2="68" y2="68" stroke-width="5"/>
    <line x1="68" y1="-68" x2="-68" y2="68" stroke-width="5"/>
  </g>

  <!-- 中心裁讫钢印 -->
  <g transform="translate(240 326) rotate(-7)">
    <circle r="76" fill="#312921" fill-opacity=".9" stroke="#6e5e4b" stroke-width="2.6"/>
    <circle r="67" fill="none" stroke="#b5a38a" stroke-width="1.1" stroke-dasharray="5 4"/>
    <text x="2.5" y="${cjkBaseY(-10, 24)}" text-anchor="middle" font-family="${SERIF_CJK}" font-weight="900" font-size="24" fill="#dfd2bc" letter-spacing="4">裁讫废纸</text>
    <text x="0" y="${numBaseY(18, 12.5)}" text-anchor="middle" font-family="${SERIF_NUM}" font-weight="700" font-size="12.5" fill="#b4a289" letter-spacing="2.2">0 / 0 · VOID</text>
  </g>

  <!-- 归零双盘 -->
  <g>
    <circle cx="394" cy="90" r="42" fill="#17130f" opacity=".36"/>
    <circle cx="394" cy="86" r="41" fill="#2c251e" stroke="#6d5d4a" stroke-width="2.8"/>
    <line x1="368" y1="112" x2="420" y2="60" stroke="#8c7962" stroke-width="2" opacity=".6"/>
    <text x="394" y="${numBaseY(86, 52)}" text-anchor="middle" font-family="${SERIF_NUM}" font-weight="700" font-size="52" fill="#bfb09a">0</text>

    <circle cx="86" cy="556" r="42" fill="#17130f" opacity=".36"/>
    <circle cx="86" cy="552" r="41" fill="#2c251e" stroke="#6d5d4a" stroke-width="2.8"/>
    <line x1="60" y1="578" x2="112" y2="526" stroke="#8c7962" stroke-width="2" opacity=".6"/>
    <text x="86" y="${numBaseY(552, 52)}" text-anchor="middle" font-family="${SERIF_NUM}" font-weight="700" font-size="52" fill="#bfb09a">0</text>
  </g>

  <path d="${octPath(240, 608, 178, 36, 8)}" fill="#2c251e" stroke="#6d5d4a" stroke-width="2"/>
  <text x="242.5" y="${cjkBaseY(608, 16)}" text-anchor="middle" font-family="${SERIF_CJK}" font-weight="800" font-size="16" fill="#cfc1ab" letter-spacing="5">空白废纸</text>
</svg>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1020" viewBox="0 0 480 680">
  <defs>
    <linearGradient id="charcoalBg" x1="0" y1="0" x2=".75" y2="1">
      <stop offset="0" stop-color="#382d25"/>
      <stop offset=".5" stop-color="#231c17"/>
      <stop offset="1" stop-color="#14100d"/>
    </linearGradient>
    <radialGradient id="emberCore" cx=".5" cy=".48" r=".58">
      <stop offset="0" stop-color="#ea6b38" stop-opacity=".36"/>
      <stop offset=".55" stop-color="#8f3619" stop-opacity=".15"/>
      <stop offset="1" stop-color="#000" stop-opacity="0"/>
    </radialGradient>
    <pattern id="sootSpeck" width="24" height="24" patternUnits="userSpaceOnUse">
      <circle cx="5" cy="7" r="1.1" fill="#f29b63" opacity=".22"/>
      <circle cx="16" cy="15" r="1.2" fill="#000" opacity=".42"/>
      <circle cx="11" cy="21" r=".7" fill="#d0b798" opacity=".15"/>
    </pattern>
  </defs>
  <title>死灰废纸</title>
  <rect width="480" height="680" rx="22" fill="#0e0b09"/>
  <rect x="7" y="7" width="466" height="666" rx="18" fill="#1b1410" stroke="#705540" stroke-width="2.4"/>
  <!-- 焦灼残边纸心 -->
  <path d="M24 28 Q120 20 218 27 L232 43 L248 25 Q352 20 456 28 Q460 182 453 324 L439 340 L455 356 Q460 502 454 652 Q342 658 240 652 Q132 658 25 650 Q20 492 26 352 L39 336 L24 318 Z" fill="url(#charcoalBg)" stroke="#8b5e3e" stroke-width="2.2"/>
  <rect x="24" y="24" width="432" height="630" rx="12" fill="url(#sootSpeck)"/>
  <rect x="24" y="24" width="432" height="630" rx="12" fill="url(#emberCore)"/>

  <!-- 不规则灼烧余烬龟裂纹 -->
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M64 134 L118 192 L106 220 L168 278 L204 272 L240 326 L294 394 L322 386 L392 496" stroke="#080604" stroke-width="7.5" opacity=".78"/>
    <path d="M64 134 L118 192 L106 220 L168 278 L204 272 L240 326 L294 394 L322 386 L392 496" stroke="#f27a44" stroke-width="2.1" opacity=".76"/>
    <path d="M388 152 L332 212 L344 238 L282 288 L240 326 L186 382 L196 410 L122 486" stroke="#080604" stroke-width="6.5" opacity=".72"/>
    <path d="M388 152 L332 212 L344 238 L282 288 L240 326 L186 382 L196 410 L122 486" stroke="#e56c38" stroke-width="1.8" opacity=".68"/>
    <path d="M168 278 L124 306 M294 394 L352 368 M186 382 L134 366" stroke="#f48e56" stroke-width="1.3" opacity=".55"/>
  </g>

  <!-- 中央铸铁死灰残压封印 -->
  <g transform="translate(240 326)">
    <path d="${gearPath(0, 0, 92, 18, 0.13)}" fill="#19130f" stroke="#9b6a48" stroke-width="2.8"/>
    <circle r="72" fill="#130e0b" stroke="#df7647" stroke-width="2" opacity=".92"/>
    <circle r="63" fill="none" stroke="#8a6c53" stroke-width="1" stroke-dasharray="4 4"/>
    <text x="3" y="${cjkBaseY(-14, 29)}" text-anchor="middle" font-family="${SERIF_CJK}" font-weight="900" font-size="29" fill="#e0c4a3" letter-spacing="6">死灰</text>
    <text x="0" y="${cjkBaseY(15, 15.5)}" text-anchor="middle" font-family="${SERIF_CJK}" font-weight="700" font-size="15.5" fill="#f09162" letter-spacing="1.8">残压 ${big} / ${big}</text>
    <text x="0" y="${numBaseY(37, 9.5)}" text-anchor="middle" font-family="${SERIF_NUM}" font-weight="700" font-size="9.5" fill="#9a8168" letter-spacing="2.2">LOCKED · 0 PTS</text>
  </g>

  <!-- 锁死残压双盘 3 / 3 -->
  <g>
    <circle cx="394" cy="91" r="45.5" fill="#070504" opacity=".55"/>
    <circle cx="394" cy="86" r="44" fill="#18120e" stroke="#966e4e" stroke-width="3.4"/>
    <circle cx="394" cy="86" r="37" fill="none" stroke="#e47747" stroke-width="1.3" stroke-dasharray="3.5 4" opacity=".78"/>
    <text x="394" y="${numBaseY(86, 54)}" text-anchor="middle" font-family="${SERIF_NUM}" font-weight="700" font-size="54" fill="#dec2a0">${big}</text>

    <circle cx="86" cy="557" r="45.5" fill="#070504" opacity=".55"/>
    <circle cx="86" cy="552" r="44" fill="#18120e" stroke="#966e4e" stroke-width="3.4"/>
    <circle cx="86" cy="552" r="37" fill="none" stroke="#e47747" stroke-width="1.3" stroke-dasharray="3.5 4" opacity=".78"/>
    <text x="86" y="${numBaseY(552, 54)}" text-anchor="middle" font-family="${SERIF_NUM}" font-weight="700" font-size="54" fill="#dec2a0">${big}</text>
  </g>

  <path d="${octPath(240, 608, 182, 38, 8)}" fill="#19130f" stroke="#85654b" stroke-width="2"/>
  <text x="242.5" y="${cjkBaseY(608, 16.5)}" text-anchor="middle" font-family="${SERIF_CJK}" font-weight="800" font-size="16.5" fill="#cbb090" letter-spacing="5">死灰废纸</text>
</svg>`;
}

/* ------------------------------------------------------------------ */
/* 4:44 六线星盘玑镂黄铜牌背 (back.svg)                                   */
/* ------------------------------------------------------------------ */

function buildCardBackSvg() {
  const outerTicks = dialTicks(240, 340, 152, 166, 48, 4, '#e3be7a', 1.2, 0.72);
  const innerTicks = dialTicks(240, 340, 106, 115, 24, 6, '#f0d298', 1.3, 0.8);

  const sixBoilerSpokes = [0, 60, 120, 180, 240, 300]
    .map(
      (deg) => `<g transform="translate(240 340) rotate(${deg})">
        <line x1="0" y1="-148" x2="0" y2="-56" stroke="#d9b16b" stroke-width="2" opacity=".75"/>
        <path d="${gearPath(0, -130, 15, 10, 0.2)}" fill="#122825" stroke="#e4bf7c" stroke-width="1.6"/>
        <circle cx="0" cy="-130" r="5" fill="#d85b42" stroke="#f7dfb0" stroke-width="1.1"/>
      </g>`,
    )
    .join('');

  const cornerRosettes = [
    [58, 58],
    [422, 58],
    [58, 622],
    [422, 622],
  ]
    .map(
      ([x, y]) => `<g transform="translate(${x} ${y})">
        <path d="${gearPath(0, 0, 19, 12, 0.18)}" fill="#132926" stroke="url(#backBrass)" stroke-width="1.8"/>
        <circle r="10" fill="#0b1817" stroke="#e7c381" stroke-width="1.2"/>
        <circle r="4" fill="#c94935" stroke="#fbe3b5" stroke-width="1"/>
      </g>`,
    )
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1020" viewBox="0 0 480 680">
  <defs>
    <radialGradient id="backEmerald" cx=".5" cy=".48" r=".72">
      <stop offset="0" stop-color="#1d3f3a"/>
      <stop offset=".52" stop-color="#102523"/>
      <stop offset="1" stop-color="#071110"/>
    </radialGradient>
    <linearGradient id="backBrass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fbf0c9"/>
      <stop offset=".28" stop-color="#dab06b"/>
      <stop offset=".56" stop-color="#926734"/>
      <stop offset=".84" stop-color="#e5bf7c"/>
      <stop offset="1" stop-color="#f8e1ad"/>
    </linearGradient>
    <pattern id="guilloche" width="24" height="24" patternUnits="userSpaceOnUse">
      <path d="M12 0 L24 12 L12 24 L0 12 Z" fill="none" stroke="#9ec4b8" stroke-width=".65" opacity=".13"/>
      <circle cx="12" cy="12" r="2.2" fill="none" stroke="#d8b26e" stroke-width=".5" opacity=".14"/>
    </pattern>
  </defs>
  <title>司辰方寸 · 牌背</title>

  <rect width="480" height="680" rx="24" fill="#0a0e0d"/>
  <rect x="7" y="7" width="466" height="666" rx="20" fill="#121e1c" stroke="url(#backBrass)" stroke-width="3"/>
  <rect x="18" y="18" width="444" height="644" rx="15" fill="url(#backEmerald)" stroke="url(#backBrass)" stroke-width="2.4"/>
  <rect x="28" y="28" width="424" height="624" rx="11" fill="url(#guilloche)" stroke="#c9a263" stroke-width="1.2"/>

  <!-- 框内对称星轨拱线 -->
  <path d="M88 86 Q240 42 392 86" fill="none" stroke="#d6ae6a" stroke-width="1.4" stroke-dasharray="4 6" opacity=".62"/>
  <path d="M88 594 Q240 638 392 594" fill="none" stroke="#d6ae6a" stroke-width="1.4" stroke-dasharray="4 6" opacity=".62"/>

  ${cornerRosettes}
  <g stroke="#d7b16d" stroke-width="1.4" fill="none" opacity=".72">
    <path d="M36 94 V38 H92 M444 94 V38 H388 M36 586 V642 H92 M444 586 V642 H388"/>
  </g>

  <circle cx="240" cy="340" r="176" fill="none" stroke="url(#backBrass)" stroke-width="2.4" opacity=".88"/>
  <circle cx="240" cy="340" r="168" fill="none" stroke="#d8b26e" stroke-width="1" opacity=".5"/>
  ${outerTicks}
  ${sixBoilerSpokes}

  <circle cx="240" cy="340" r="118" fill="#0b1918" stroke="url(#backBrass)" stroke-width="3.6"/>
  ${innerTicks}
  <path d="${gearPath(240, 340, 78, 24, 0.12)}" fill="#132b28" stroke="url(#backBrass)" stroke-width="2.6"/>
  <circle cx="240" cy="340" r="56" fill="#0a1514" stroke="#e5c07c" stroke-width="2"/>

  <!-- 4:44 报时双针 -->
  <g transform="translate(240 340)" stroke="url(#backBrass)" stroke-linecap="round">
    <line x1="0" y1="0" x2="22" y2="27" stroke-width="5.2"/>
    <line x1="0" y1="0" x2="-41" y2="12" stroke-width="3.4"/>
    <circle r="7.5" fill="#c94935" stroke="#fae2b2" stroke-width="2"/>
  </g>

  <g transform="translate(240 122)">
    <path d="${octPath(0, 0, 168, 34, 8)}" fill="#0c1918" stroke="url(#backBrass)" stroke-width="2"/>
    <text x="3" y="${cjkBaseY(0, 18)}" text-anchor="middle" font-family="${SERIF_CJK}" font-weight="900" font-size="18" fill="#f2d8a3" letter-spacing="6">司辰方寸</text>
  </g>
  <g transform="translate(240 558)">
    <path d="${octPath(0, 0, 144, 30, 7)}" fill="#0c1918" stroke="url(#backBrass)" stroke-width="1.8"/>
    <text x="2" y="${numBaseY(0, 14)}" text-anchor="middle" font-family="${SERIF_NUM}" font-weight="700" font-size="14" fill="#d9bc87" letter-spacing="4">4 : 4 4</text>
  </g>
</svg>`;
}

/* ------------------------------------------------------------------ */
/* 批量生成落盘                                                         */
/* ------------------------------------------------------------------ */

for (const card of CARDS) {
  const jpgPath = resolve(SRC_ART, `${card.id}.jpg`);
  if (!existsSync(jpgPath)) {
    throw new Error(`缺少卡牌原画资产：${jpgPath}`);
  }
  copyFileSync(jpgPath, resolve(OUT_ART, `${card.id}.jpg`));
  const b64 = readFileSync(jpgPath).toString('base64');
  const dataUri = `data:image/jpeg;base64,${b64}`;
  writeFileSync(resolve(OUT, `${card.id}.svg`), buildVerbCardSvg(card, dataUri));
}

WHITE_CARDS.forEach((card, i) => {
  writeFileSync(resolve(OUT, `${card.id}.svg`), buildWhiteCardSvg(card, i + 1, false));
  writeFileSync(resolve(OUT, `${card.id}_b.svg`), buildWhiteCardSvg(card, i + 1, true));
});

writeFileSync(resolve(OUT, 'blank.svg'), buildBlankOrAshSvg(0));
writeFileSync(resolve(OUT, 'blank_ash.svg'), buildBlankOrAshSvg(3));
writeFileSync(resolve(OUT, 'back.svg'), buildCardBackSvg());

writeFileSync(
  resolve(OUT, 'index.json'),
  JSON.stringify(
    {
      version: '3.2.0',
      generated: new Date().toISOString(),
      cards: CARDS.map(({ id, name, row, col, verb, n, dirs, rarity, rarityKey }) => ({
        id,
        name,
        row,
        col,
        verb,
        n,
        dirs,
        rarity,
        rarityKey,
        art: `cards/art/${id}.jpg`,
      })),
      white: WHITE_CARDS.map(({ id, name, row, col }) => ({ id, name, row, col })),
    },
    null,
    2,
  ),
);

console.log(
  `Generated ${CARDS.length} horological verb cards + ${WHITE_CARDS.length} white test cards + blank + blank_ash + back -> public/cards/`,
);
