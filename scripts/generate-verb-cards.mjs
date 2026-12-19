/**
 * 《司辰方寸 · 4:44》全套卡牌资产生成器 (v4.0 正交侧翼双标 + 端口/导压管解耦版)
 *
 * 核心视觉语法：
 *  1. 正交侧翼双标（零记忆负担、三点一线直连压力表）：
 *     - 右缘暖铜梭形横标 (cy=340, ══▶)：直指右侧横行压力表 (R1–R3)
 *     - 底缘青钢钟摆纵标 (cx=240, ▼)：直指底部纵列压力表 (C1–C3)
 *     - 主计分值高亮：标准 max 局下较大值（终局计分值）自动放大并镶嵌双层亮金王冠外环与星芒锚点
 *  2. 端口造型解耦（一眼区分「打邻居牌」与「拧整线压力表」）：
 *     - 对牌动词（校码 / 拨向）：四边对应方位伸出锋利的圆锥射流尖嘴（▶/▲/▼/◀）
 *     - 对线动词（调阀）：取消单向尖嘴，改为贯穿整条横轴（╞══╡）、纵轴（╥/╨）或十字轴（╬）的平口法兰导压铜管轨
 *  3. 三动词直观徽章（左上八角机械钮）：
 *     - 拨向：暖铜横块与青钢纵块双向对调 +「横⇄纵」（去除误导旋转的 90°）
 *     - 校码：迷你卡牌准星 +「牌 +2」/「牌 −2」
 *     - 调阀：压力表红线扇区推移 +「限 +2」/「限 −2」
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

/** 右缘水平横标轮廓：左侧斜切收尾，右侧带向外突出的三角指针鼻 */
function rowShuttlePath(xLeft, cy, xRight, halfH, cut = 11, nose = 13) {
  const y0 = cy - halfH;
  const y1 = cy + halfH;
  return `M${xLeft + cut} ${y0} H${xRight} L${xRight + nose} ${cy} L${xRight} ${y1} H${xLeft + cut} L${xLeft} ${y1 - cut} V${y0 + cut} Z`;
}

/** 底缘垂直纵标轮廓：顶部斜切肩部，底部带向下垂落的钟摆指针鼻 */
function colPlumbPath(cx, yTop, yBot, halfW, cut = 11, nose = 13) {
  const x0 = cx - halfW;
  const x1 = cx + halfW;
  return `M${x0 + cut} ${yTop} H${x1 - cut} L${x1} ${yTop + cut} V${yBot} L${cx} ${yBot + nose} L${x0} ${yBot} V${yTop + cut} Z`;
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
  const signedN = `${card.n > 0 ? '+' : '−'}${Math.abs(card.n)}`;
  if (card.verb === 'rotate') {
    return {
      pillText: '横⇄纵',
      isCjkPill: true,
      label: '拨向',
      bg1: '#163d3b',
      bg2: '#0b1f20',
      rim: '#79d6ca',
      accent: '#b4f5ec',
      nozzleGlow: '#7fe5d8',
      pillBg: '#0f2a2a',
    };
  }
  if (card.verb === 'value') {
    const up = card.n >= 0;
    return up
      ? {
          pillText: `牌 ${signedN}`,
          isCjkPill: true,
          label: '校码',
          bg1: '#3f2910',
          bg2: '#201307',
          rim: '#f2c46d',
          accent: '#ffe5a8',
          nozzleGlow: '#f7cc78',
          pillBg: '#291a0a',
        }
      : {
          pillText: `牌 ${signedN}`,
          isCjkPill: true,
          label: '校码',
          bg1: '#1f283d',
          bg2: '#101522',
          rim: '#8eb8eb',
          accent: '#cde2fc',
          nozzleGlow: '#93bfe9',
          pillBg: '#151b2b',
        };
  }
  const drop = card.n < 0;
  return drop
    ? {
        pillText: `限 ${signedN}`,
        isCjkPill: true,
        label: '调阀',
        bg1: '#4a1913',
        bg2: '#240b08',
        rim: '#f5825d',
        accent: '#ffc6b0',
        nozzleGlow: '#ff855e',
        pillBg: '#2e0f0b',
      }
    : {
        pillText: `限 ${signedN}`,
        isCjkPill: true,
        label: '调阀',
        bg1: '#382712',
        bg2: '#1c1308',
        rim: '#eea95e',
        accent: '#ffdcaf',
        nozzleGlow: '#f0ab60',
        pillBg: '#25190b',
      };
}

/* ------------------------------------------------------------------ */
/* 左上八角机械动词钮：具象化三动词图标                                   */
/* ------------------------------------------------------------------ */

function verbMechanismSvg(card, vt) {
  if (card.verb === 'rotate') {
    // 拨向：右上暖铜横标块 与 左下青钢纵标块 沿双向弧线对调（直白表达横纵两数互换、牌不旋转）
    return `<g transform="translate(0 -11)">
      <!-- 右上暖铜横块 -->
      <path d="M2 -18 H18 L23 -12 L18 -6 H2 Z" fill="#d89b44" stroke="#ffe7b3" stroke-width="1.5" stroke-linejoin="round"/>
      <line x1="6" y1="-12" x2="15" y2="-12" stroke="#1d1106" stroke-width="2" stroke-linecap="round"/>
      <!-- 左下青钢纵块 -->
      <path d="M-19 -2 H-7 V12 L-13 17 L-19 12 Z" fill="#3a7f8c" stroke="#c4f2f7" stroke-width="1.5" stroke-linejoin="round"/>
      <line x1="-13" y1="2" x2="-13" y2="10" stroke="#081518" stroke-width="2" stroke-linecap="round"/>
      <!-- 双向对调弧线箭头 -->
      <path d="M-14 -8 A 15 15 0 0 1 -2 -16" fill="none" stroke="${vt.accent}" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M-5 -20 L1 -16 L-5 -11 Z" fill="${vt.accent}"/>
      <path d="M15 0 A 15 15 0 0 1 -3 11" fill="none" stroke="#ffd58a" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M0 15 L-6 11 L0 6 Z" fill="#ffd58a"/>
    </g>`;
  }
  if (card.verb === 'value') {
    // 校码：迷你卡牌轮廓 + 四角校准准星 + 牌心大号加/减印记
    const isPlus = card.n >= 0;
    return `<g transform="translate(0 -11)">
      <path d="M-18 -13 V-18 H-12 M18 -13 V-18 H12 M-18 13 V18 H-12 M18 13 V18 H12" fill="none" stroke="${vt.rim}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>
      <rect x="-12" y="-15" width="24" height="30" rx="3.5" fill="${vt.pillBg}" stroke="${vt.accent}" stroke-width="2"/>
      ${
        isPlus
          ? `<path d="M-6.5 0 H6.5 M0 -6.5 V6.5" stroke="${vt.accent}" stroke-width="3.2" stroke-linecap="round"/>`
          : `<path d="M-6.5 0 H6.5" stroke="${vt.accent}" stroke-width="3.4" stroke-linecap="round"/>`
      }
    </g>`;
  }
  // 调阀：半圆压力表盘 + 红色警戒红线弧推远(+2)/压近(-2) + 底部阀门轴心
  const isUp = card.n >= 0;
  return `<g transform="translate(0 -9)">
    <!-- 表盘底弧 -->
    <path d="M-20 8 A 20 20 0 0 1 20 8" fill="none" stroke="${vt.rim}" stroke-width="2.2" stroke-linecap="round" opacity=".65"/>
    <!-- 红色过载红线扇弧 -->
    <path d="${isUp ? 'M8 -10.4 A 20 20 0 0 1 20 8' : 'M-3 -19.7 A 20 20 0 0 1 20 8'}" fill="none" stroke="#ff5e3a" stroke-width="4.4" stroke-linecap="round"/>
    <!-- 红线阈值白刻度线 -->
    <line x1="${isUp ? 6 : -2}" y1="${isUp ? -8 : -15}" x2="${isUp ? 11 : -4}" y2="${isUp ? -14 : -23}" stroke="#fff4d2" stroke-width="2.2" stroke-linecap="round"/>
    <!-- 指针与手轮中心 -->
    <line x1="0" y1="8" x2="${isUp ? 10 : -5}" y2="${isUp ? -4 : -8}" stroke="${vt.accent}" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="0" cy="8" r="5.2" fill="${vt.pillBg}" stroke="${vt.accent}" stroke-width="2"/>
    <circle cx="0" cy="8" r="1.8" fill="${vt.accent}"/>
  </g>`;
}

function verbPlaqueSvg(card, vt) {
  const cx = 86;
  const cy = 86;
  const pillFontSize = 14.5;
  return `<g class="verb-plaque">
    <path d="${octPath(cx, cy + 5, 89, 99, 14.5)}" fill="#070402" opacity=".52"/>
    <path d="${octPath(cx, cy, 86, 96, 14)}" fill="#120c08" stroke="url(#brassBright)" stroke-width="3.6"/>
    <path d="${octPath(cx, cy, 78, 88, 11)}" fill="url(#verbGrad)" stroke="${vt.rim}" stroke-width="1.6"/>
    <g fill="#f3d59b" opacity=".84">
      <circle cx="${cx - 27}" cy="${cy - 34}" r="1.9"/>
      <circle cx="${cx + 27}" cy="${cy - 34}" r="1.9"/>
      <circle cx="${cx - 27}" cy="${cy + 34}" r="1.9"/>
      <circle cx="${cx + 27}" cy="${cy + 34}" r="1.9"/>
    </g>
    <g transform="translate(${cx} ${cy - 2})">
      ${verbMechanismSvg(card, vt)}
    </g>
    <rect x="${cx - 31}" y="${cy + 14}" width="62" height="23" rx="5.5" fill="${vt.pillBg}" stroke="${vt.rim}" stroke-width="1.5"/>
    <text x="${cx}" y="${cjkBaseY(cy + 25.5, pillFontSize)}" text-anchor="middle" font-family="${SERIF_CJK}" font-weight="900" font-size="${pillFontSize}" fill="${vt.accent}" letter-spacing=".6">${esc(vt.pillText)}</text>
  </g>`;
}

/* ------------------------------------------------------------------ */
/* 解耦边缘硬件：对牌射流尖嘴 (校码/拨向) vs 贯通导压法兰铜管 (调阀)       */
/* ------------------------------------------------------------------ */

const NOZZLE_ANCHOR = {
  up: { x: 240, y: 21, rot: 0 },
  right: { x: 459, y: 340, rot: 90 },
  down: { x: 240, y: 659, rot: 180 },
  left: { x: 21, y: 340, rot: 270 },
};

/** 对牌动词（校码/拨向）：只在指定方向伸出锋利的锥形射流尖嘴 */
function cardJetNozzlesSvg(ports, vt) {
  if (!ports || !ports.length) return '';
  const items = ports
    .map((dir) => {
      const { x, y, rot } = NOZZLE_ANCHOR[dir];
      return `<g transform="translate(${x} ${y}) rotate(${rot})">
      <rect x="-29" y="-3" width="58" height="17" rx="5" fill="#070402" opacity=".52"/>
      <rect x="-27" y="-7" width="54" height="16" rx="4.5" fill="url(#brassDark)" stroke="#140c06" stroke-width="2"/>
      <rect x="-22" y="-4.5" width="44" height="11" rx="3" fill="url(#brassBright)" opacity=".92"/>
      <circle cx="-17" cy="1" r="2" fill="#23160c"/>
      <circle cx="17" cy="1" r="2" fill="#23160c"/>
      <!-- 锥形聚能尖嘴 -->
      <path d="M-15 2 L-8 -18 H8 L15 2 Z" fill="url(#brassBright)" stroke="#140c06" stroke-width="2.1" stroke-linejoin="round"/>
      <path d="M0 -22 L11 -6 H4.2 V6 H-4.2 V-6 H-11 Z" fill="${vt.nozzleGlow}" stroke="#140c06" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M0 -19.5 L6 -8 H-6 Z" fill="#fff9e6" opacity=".84"/>
    </g>`;
    })
    .join('');
  return `<g class="card-jet-nozzles">${items}</g>`;
}

/** 对线动词（调阀）：沿整条横轴/纵轴铺设边框导压双铜管 + 两端平口锅炉法兰管箍（无尖嘴） */
function lineThroughPipesSvg(ports, vt) {
  if (!ports || !ports.length) return '';
  const hasH = ports.includes('left') || ports.includes('right');
  const hasV = ports.includes('up') || ports.includes('down');
  let rails = '';
  let flanges = '';

  const flangeUnit = (x, y, rot) => `<g transform="translate(${x} ${y}) rotate(${rot})">
    <rect x="-44" y="-5" width="88" height="22" rx="5" fill="#070402" opacity=".54"/>
    <!-- 宽体平口锅炉管道法兰盘 -->
    <rect x="-42" y="-9" width="84" height="20" rx="4" fill="url(#brassDark)" stroke="#140c06" stroke-width="2.2"/>
    <rect x="-38" y="-6" width="76" height="14" rx="2.5" fill="url(#brassBright)" opacity=".88"/>
    <!-- 两侧法兰螺栓 -->
    <circle cx="-31" cy="1" r="2.5" fill="#1d1209" stroke="#f8dfa6" stroke-width=".8"/>
    <circle cx="31" cy="1" r="2.5" fill="#1d1209" stroke="#f8dfa6" stroke-width=".8"/>
    <!-- 平口粗导压管颈（直通表盘，绝不带尖刺箭头） -->
    <rect x="-22" y="-18" width="44" height="13" rx="2.5" fill="url(#brassDark)" stroke="#140c06" stroke-width="2"/>
    <rect x="-25" y="-21" width="50" height="6" rx="2" fill="url(#brassBright)" stroke="#140c06" stroke-width="1.8"/>
    <!-- 管口红线蒸汽辉光条 -->
    <rect x="-18" y="-14" width="36" height="5.5" rx="2" fill="${vt.nozzleGlow}" stroke="#140c06" stroke-width="1.2"/>
    <line x1="-13" y1="-11.3" x2="13" y2="-11.3" stroke="#fff6de" stroke-width="1.4" stroke-linecap="round" opacity=".82"/>
  </g>`;

  if (hasH) {
    // 上下外框槽内贯通横向导压铜轨，表明整条横行连通
    rails += `
      <rect x="64" y="15" width="352" height="5.5" rx="2.5" fill="url(#brassBright)" stroke="#1a1008" stroke-width="1.2" opacity=".92"/>
      <line x1="82" y1="17.7" x2="398" y2="17.7" stroke="${vt.nozzleGlow}" stroke-width="1.6" stroke-dasharray="14 8" opacity=".85"/>
      <rect x="64" y="659.5" width="352" height="5.5" rx="2.5" fill="url(#brassBright)" stroke="#1a1008" stroke-width="1.2" opacity=".92"/>
      <line x1="82" y1="662.2" x2="398" y2="662.2" stroke="${vt.nozzleGlow}" stroke-width="1.6" stroke-dasharray="14 8" opacity=".85"/>
    `;
    flanges += flangeUnit(21, 340, 270) + flangeUnit(459, 340, 90);
  }

  if (hasV) {
    // 左右外框槽内贯通纵向导压铜轨，表明整条纵列连通
    rails += `
      <rect x="15" y="142" width="5.5" height="428" rx="2.5" fill="url(#tealBrass)" stroke="#0e171a" stroke-width="1.2" opacity=".92"/>
      <line x1="17.7" y1="158" x2="17.7" y2="554" stroke="${vt.nozzleGlow}" stroke-width="1.6" stroke-dasharray="14 8" opacity=".85"/>
      <rect x="459.5" y="142" width="5.5" height="428" rx="2.5" fill="url(#tealBrass)" stroke="#0e171a" stroke-width="1.2" opacity=".92"/>
      <line x1="462.2" y1="158" x2="462.2" y2="554" stroke="${vt.nozzleGlow}" stroke-width="1.6" stroke-dasharray="14 8" opacity=".85"/>
    `;
    flanges += flangeUnit(240, 21, 0) + flangeUnit(240, 659, 180);
  }

  return `<g class="line-through-pipes">${rails}${flanges}</g>`;
}

/* ------------------------------------------------------------------ */
/* 正交侧翼双标：右缘横标 (cy=340, ══▶) + 底缘纵标 (cx=240, ▼)          */
/* ------------------------------------------------------------------ */

function rowEdgeTabSvg(value, isPrimary) {
  const cy = 340;
  const xRight = 434;
  const xLeft = isPrimary ? 334 : 346;
  const halfH = isPrimary ? 40 : 34;
  const nose = 12;
  const numX = isPrimary ? 386 : 391;
  const fontSize = isPrimary ? 56 : 46;

  const crownHalo = isPrimary
    ? `<path d="${rowShuttlePath(xLeft - 4, cy, xRight + 2, halfH + 4, 13, nose + 2)}" fill="none" stroke="#ffe7a8" stroke-width="1.8" opacity=".88"/>
       <path d="M${numX} ${cy - halfH - 7} L${numX + 5.5} ${cy - halfH - 1.5} L${numX} ${cy - halfH + 4} L${numX - 5.5} ${cy - halfH - 1.5} Z" fill="#ffe6a3" stroke="#1a1006" stroke-width="1.2"/>`
    : '';

  return `<g class="axis-tab-row">
    <!-- 投影 -->
    <path d="${rowShuttlePath(xLeft - 2, cy + 5, xRight + 1, halfH + 1.5, 12, nose + 1)}" fill="#070402" opacity=".56"/>
    <!-- 铸造暖铜梭形外壳 -->
    <path d="${rowShuttlePath(xLeft, cy, xRight, halfH, 11, nose)}" fill="#160e07" stroke="url(#brassBright)" stroke-width="${isPrimary ? 3.8 : 2.8}" stroke-linejoin="round"/>
    <path d="${rowShuttlePath(xLeft + 5, cy, xRight - 3, halfH - 5, 8, nose - 3)}" fill="url(#rowDialFace)" stroke="${isPrimary ? '#f7c978' : '#c69854'}" stroke-width="1.3" stroke-linejoin="round"/>
    ${crownHalo}
    <!-- 右端实心指向箭头尖 -->
    <path d="M${xRight - 5} ${cy - 10.5} L${xRight + 6.5} ${cy} L${xRight - 5} ${cy + 10.5} Z" fill="#ffd891"/>
    <!-- 左肩微型轴向刻字「横→」 -->
    <text x="${xLeft + 17}" y="${cjkBaseY(cy - 9, 10.5)}" text-anchor="middle" font-family="${SERIF_CJK}" font-weight="800" font-size="10.5" fill="#eab96e" opacity=".92">横</text>
    <path d="M${xLeft + 11} ${cy + 8} H${xLeft + 22} M${xLeft + 18.5} ${cy + 4.5} L${xLeft + 23} ${cy + 8} L${xLeft + 18.5} ${cy + 11.5}" fill="none" stroke="#ffd891" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
    <line x1="${xLeft + 29}" y1="${cy - halfH + 10}" x2="${xLeft + 29}" y2="${cy + halfH - 10}" stroke="#e6b467" stroke-width="1" opacity=".38"/>
    <!-- 横行点数大字 -->
    <text x="${numX + 7}" y="${numBaseY(cy, fontSize)}" text-anchor="middle" font-family="${SERIF_NUM}" font-weight="700" font-size="${fontSize}" fill="${isPrimary ? '#fff6dd' : '#ecd9b4'}" stroke="#0d0804" stroke-width="2" paint-order="stroke">${value}</text>
  </g>`;
}

function colEdgeTabSvg(value, isPrimary) {
  const cx = 240;
  const yBot = 634;
  const yTop = isPrimary ? 538 : 550;
  const halfW = isPrimary ? 41 : 35;
  const nose = 12;
  const numY = isPrimary ? 593 : 598;
  const fontSize = isPrimary ? 56 : 46;

  const crownHalo = isPrimary
    ? `<path d="${colPlumbPath(cx, yTop - 4, yBot + 2, halfW + 4, 13, nose + 2)}" fill="none" stroke="#ffe7a8" stroke-width="1.8" opacity=".88"/>
       <path d="M${cx + halfW + 1.5} ${numY - 5.5} L${cx + halfW + 7} ${numY} L${cx + halfW + 1.5} ${numY + 5.5} L${cx + halfW - 4} ${numY} Z" fill="#ffe6a3" stroke="#0c1518" stroke-width="1.2"/>`
    : '';

  return `<g class="axis-tab-col">
    <!-- 投影 -->
    <path d="${colPlumbPath(cx, yTop - 1, yBot + 5, halfW + 1.5, 12, nose + 1)}" fill="#070402" opacity=".56"/>
    <!-- 铸造青钢钟摆外壳 -->
    <path d="${colPlumbPath(cx, yTop, yBot, halfW, 11, nose)}" fill="#0b1518" stroke="url(#tealBrass)" stroke-width="${isPrimary ? 3.8 : 2.8}" stroke-linejoin="round"/>
    <path d="${colPlumbPath(cx, yTop + 5, yBot - 3, halfW - 5, 8, nose - 3)}" fill="url(#colDialFace)" stroke="${isPrimary ? '#9ce5ee' : '#5fa6b2'}" stroke-width="1.3" stroke-linejoin="round"/>
    ${crownHalo}
    <!-- 底端实心指向箭头尖 -->
    <path d="M${cx - 10.5} ${yBot - 5} L${cx} ${yBot + 6.5} L${cx + 10.5} ${yBot - 5} Z" fill="#a8eef6"/>
    <!-- 顶肩微型轴向刻字「↓纵」 -->
    <path d="M${cx - 10} ${yTop + 11} V${yTop + 21} M${cx - 13.5} ${yTop + 17.5} L${cx - 10} ${yTop + 22} L${cx - 6.5} ${yTop + 17.5}" fill="none" stroke="#a8eef6" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="${cx + 8}" y="${cjkBaseY(yTop + 16, 10.5)}" text-anchor="middle" font-family="${SERIF_CJK}" font-weight="800" font-size="10.5" fill="#8fd7e2" opacity=".94">纵</text>
    <line x1="${cx - halfW + 10}" y1="${yTop + 27}" x2="${cx + halfW - 10}" y2="${yTop + 27}" stroke="#79c8d4" stroke-width="1" opacity=".36"/>
    <!-- 纵列点数大字 -->
    <text x="${cx}" y="${numBaseY(numY + 3, fontSize)}" text-anchor="middle" font-family="${SERIF_NUM}" font-weight="700" font-size="${fontSize}" fill="${isPrimary ? '#f2fcfe' : '#cae4e8'}" stroke="#061014" stroke-width="2" paint-order="stroke">${value}</text>
  </g>`;
}

/* ------------------------------------------------------------------ */
/* 左下风物铭牌（让出底边中轴给纵列垂标）                                */
/* ------------------------------------------------------------------ */

function nameplateSvg(card, rt) {
  const cx = 110;
  const cy = 616;
  const w = 144;
  const h = 40;
  const nameLen = card.name.length;
  const fontSize = nameLen >= 4 ? 17 : nameLen === 3 ? 18.5 : 20;
  const spacing = nameLen >= 4 ? 2 : 5;

  const gemY = cy - h / 2;
  const gem =
    card.rarityKey === 'mythic'
      ? `<g transform="translate(${cx} ${gemY})">
          <path d="M0 -8.5 L9.5 0 L0 8.5 L-9.5 0 Z" fill="url(#brassBright)" stroke="#160d08" stroke-width="1.4"/>
          <path d="M0 -5.2 L5.8 0 L0 5.2 L-5.8 0 Z" fill="${rt.gemFill}" stroke="${rt.gemStroke}" stroke-width="1"/>
        </g>`
      : card.rarityKey === 'rare'
        ? `<g transform="translate(${cx} ${gemY})">
            <path d="M0 -7 L7.5 0 L0 7 L-7.5 0 Z" fill="${rt.gemFill}" stroke="${rt.gemStroke}" stroke-width="1.2"/>
          </g>`
        : `<circle cx="${cx}" cy="${gemY}" r="4" fill="${rt.gemFill}" stroke="${rt.gemStroke}" stroke-width="1.1"/>`;

  return `<g class="card-nameplate">
    <path d="${octPath(cx, cy + 4, w + 4, h + 2, 9)}" fill="#070402" opacity=".52"/>
    <path d="${octPath(cx, cy, w, h, 8.5)}" fill="url(#plaqueGrad)" stroke="url(#brassBright)" stroke-width="2.4"/>
    <path d="${octPath(cx, cy, w - 8, h - 8, 6)}" fill="none" stroke="${rt.innerStroke}" stroke-width=".9" opacity=".72"/>
    <circle cx="${cx - w / 2 + 11}" cy="${cy}" r="1.9" fill="#e9c888" opacity=".86"/>
    <circle cx="${cx + w / 2 - 11}" cy="${cy}" r="1.9" fill="#e9c888" opacity=".86"/>
    ${gem}
    <text x="${(cx + spacing * 0.45).toFixed(1)}" y="${cjkBaseY(cy + 1, fontSize)}" text-anchor="middle" font-family="${SERIF_CJK}" font-weight="900" font-size="${fontSize}" fill="#f7e5be" letter-spacing="${spacing}">${esc(card.name)}</text>
  </g>
  <text x="436" y="640" text-anchor="end" font-family="${SERIF_NUM}" font-weight="700" font-size="11" fill="#e6c891" stroke="#160f09" stroke-width="2.4" paint-order="stroke" letter-spacing="1.2" opacity=".9">No.${card.id}</text>`;
}

/* ------------------------------------------------------------------ */
/* 四角稀有度星盘雕花与双轴标尺线                                        */
/* ------------------------------------------------------------------ */

function frameFiligreeSvg(card, rt) {
  const isMythic = card.rarityKey === 'mythic';
  const isRare = card.rarityKey === 'rare';

  let rowTicks = '';
  for (let y = 112; y <= 548; y += 18) {
    if (Math.abs(y - 340) < 58) continue;
    const w = y % 36 === 0 ? 6 : 3.5;
    rowTicks += `<line x1="${449 - w}" y1="${y}" x2="449" y2="${y}" stroke="#f0be6e" stroke-width="1.1" opacity=".52"/>`;
  }

  let colTicks = '';
  for (let x = 296; x <= 416; x += 18) {
    const h = x % 36 === 0 ? 6 : 3.5;
    colTicks += `<line x1="${x}" y1="${649 - h}" x2="${x}" y2="649" stroke="#7bc6d0" stroke-width="1.1" opacity=".52"/>`;
  }

  const mythicCorners = isMythic
    ? `<g stroke="#f6d894" stroke-width="1.3" fill="none" opacity=".84">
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
    ${mythicCorners}
  </g>`;
}

/* ------------------------------------------------------------------ */
/* 完整动词风物卡 SVG (01..15)                                           */
/* ------------------------------------------------------------------ */

function buildVerbCardSvg(card, artDataUri) {
  const rt = RARITY_THEME[card.rarityKey] || RARITY_THEME.common;
  const vt = verbTheme(card);
  const isRowPrimary = card.row >= card.col;
  const isColPrimary = card.col >= card.row;

  const edgeHardware =
    card.verb === 'valve' ? lineThroughPipesSvg(card.ports, vt) : cardJetNozzlesSvg(card.ports, vt);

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
    <radialGradient id="rowDialFace" cx=".38" cy=".32" r=".78">
      <stop offset="0" stop-color="#3d2613"/>
      <stop offset=".58" stop-color="#211409"/>
      <stop offset="1" stop-color="#100904"/>
    </radialGradient>
    <radialGradient id="colDialFace" cx=".38" cy=".32" r=".78">
      <stop offset="0" stop-color="#1b3c46"/>
      <stop offset=".58" stop-color="#0f2329"/>
      <stop offset="1" stop-color="#071216"/>
    </radialGradient>
    <linearGradient id="verbGrad" x1="0" y1="0" x2=".8" y2="1">
      <stop offset="0" stop-color="${vt.bg1}"/>
      <stop offset="1" stop-color="${vt.bg2}"/>
    </linearGradient>
    <linearGradient id="plaqueGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${rt.plaqueBg1}"/>
      <stop offset="1" stop-color="${rt.plaqueBg2}"/>
    </linearGradient>
    <radialGradient id="artInnerVignette" cx=".5" cy=".46" r=".7">
      <stop offset="0" stop-color="#000" stop-opacity="0"/>
      <stop offset=".8" stop-color="#1a1108" stop-opacity="0"/>
      <stop offset="1" stop-color="#160e07" stop-opacity=".3"/>
    </radialGradient>
    <linearGradient id="bottomApron" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#140d08" stop-opacity="0"/>
      <stop offset=".68" stop-color="#140d08" stop-opacity=".16"/>
      <stop offset="1" stop-color="#120b07" stop-opacity=".56"/>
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
    <rect x="28" y="514" width="424" height="138" fill="url(#bottomApron)"/>
  </g>

  <!-- 3. 内层黄铜压纸线与稀有度边框 -->
  <rect x="28" y="28" width="424" height="624" rx="14" fill="none" stroke="url(#brassBright)" stroke-width="3.2"/>
  <rect x="33" y="33" width="414" height="614" rx="11" fill="none" stroke="${rt.innerStroke}" stroke-width="1.1" opacity=".78"/>
  ${frameFiligreeSvg(card, rt)}

  <!-- 4. 解耦边缘硬件（对牌尖嘴喷管 vs 对线贯通法兰导压管） -->
  ${edgeHardware}

  <!-- 5. 左上：八角机械动词钮 -->
  ${verbPlaqueSvg(card, vt)}

  <!-- 6. 正交侧翼双标：右缘横标 (cy=340, →) + 底缘纵标 (cx=240, ↓) -->
  ${rowEdgeTabSvg(card.row, isRowPrimary)}
  ${colEdgeTabSvg(card.col, isColPrimary)}

  <!-- 7. 左下风物铭牌与右下微刻编号 -->
  ${nameplateSvg(card, rt)}
</svg>`;
}

/* ------------------------------------------------------------------ */
/* 试压白牌 SVG (w1..w8 及 _b) — 同步采用正交侧翼双标                    */
/* ------------------------------------------------------------------ */

function buildWhiteCardSvg(card, index, swapped = false) {
  const rowVal = swapped ? card.col : card.row;
  const colVal = swapped ? card.row : card.col;
  const isRowPrimary = rowVal >= colVal;
  const isColPrimary = colVal >= rowVal;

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
    <radialGradient id="rowDialFace" cx=".38" cy=".32" r=".78">
      <stop offset="0" stop-color="#3d2613"/><stop offset=".6" stop-color="#211409"/><stop offset="1" stop-color="#100904"/>
    </radialGradient>
    <radialGradient id="colDialFace" cx=".38" cy=".32" r=".78">
      <stop offset="0" stop-color="#1b3c46"/><stop offset=".6" stop-color="#0f2329"/><stop offset="1" stop-color="#071216"/>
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

  <g transform="translate(226 320)" opacity=".34" stroke="#7d5d34" fill="none">
    <circle r="128" stroke-width="1.5"/>
    <circle r="116" stroke-width="1" stroke-dasharray="3 8"/>
    <circle r="86" stroke-width="1.6"/>
    <path d="${gearPath(0, 0, 64, 18, 0.14)}" stroke-width="1.6"/>
    <line x1="-142" y1="0" x2="142" y2="0" stroke-width="1"/>
    <line x1="0" y1="-142" x2="0" y2="142" stroke-width="1"/>
  </g>
  <g transform="translate(226 320)">
    <circle cy="4" r="39" fill="#070402" opacity=".3"/>
    <circle r="37" fill="#241911" stroke="url(#brassBright)" stroke-width="2.4"/>
    <circle r="30" fill="none" stroke="#c9a56d" stroke-width=".9" opacity=".6"/>
    <text x="1.5" y="${cjkBaseY(-6, 16)}" text-anchor="middle" font-family="${SERIF_CJK}" font-weight="900" font-size="16" fill="#f4e2c2" letter-spacing="3">试压</text>
    <text x="0" y="${numBaseY(12, 10.5)}" text-anchor="middle" font-family="${SERIF_NUM}" font-weight="700" font-size="10.5" fill="#d3af76" letter-spacing="1.8">4:44</text>
  </g>

  <g transform="translate(84 86)">
    <path d="${octPath(0, 4, 75, 57, 10.5)}" fill="#070402" opacity=".32"/>
    <path d="${octPath(0, 0, 72, 54, 10)}" fill="#261b12" stroke="url(#brassBright)" stroke-width="2.2"/>
    <text x="1" y="${cjkBaseY(-6, 14)}" text-anchor="middle" font-family="${SERIF_CJK}" font-weight="800" font-size="14" fill="#ebd6b0" letter-spacing="2">白牌</text>
    <text x="0" y="${numBaseY(11, 9.5)}" text-anchor="middle" font-family="${SERIF_NUM}" font-weight="700" font-size="9.5" fill="#b89561" letter-spacing="1.5">PLAIN</text>
  </g>

  ${rowEdgeTabSvg(rowVal, isRowPrimary)}
  ${colEdgeTabSvg(colVal, isColPrimary)}

  <g>
    <path d="${octPath(110, 620, 146, 40, 8.5)}" fill="#070402" opacity=".32"/>
    <path d="${octPath(110, 616, 142, 38, 8)}" fill="#261b12" stroke="url(#brassBright)" stroke-width="2.2"/>
    <text x="112" y="${cjkBaseY(617, 17)}" text-anchor="middle" font-family="${SERIF_CJK}" font-weight="800" font-size="17" fill="#f4e2bf" letter-spacing="4">白牌 ${index}</text>
  </g>
  <text x="434" y="639" text-anchor="end" font-family="${SERIF_NUM}" font-weight="700" font-size="11" fill="#735838" letter-spacing="1.4">W-0${index}</text>
</svg>`;
}

/* ------------------------------------------------------------------ */
/* 空白废纸 (0/0) 与 死灰废纸 (3/3) — 同步采用正交侧翼残压标             */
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

  <line x1="42" y1="54" x2="438" y2="626" stroke="#473c30" stroke-width="4" opacity=".42"/>
  <line x1="42" y1="54" x2="438" y2="626" stroke="#efe3cd" stroke-width="1.2" stroke-dasharray="7 6" opacity=".45"/>
  <g transform="translate(226 320)" opacity=".36" stroke="#41362a" fill="none">
    <path d="${gearPath(0, 0, 102, 20, 0.14)}" stroke-width="2.4"/>
    <circle r="78" stroke-width="1.6" stroke-dasharray="6 6"/>
    <line x1="-64" y1="-64" x2="64" y2="64" stroke-width="5"/>
    <line x1="64" y1="-64" x2="-64" y2="64" stroke-width="5"/>
  </g>

  <g transform="translate(226 320) rotate(-7)">
    <circle r="72" fill="#312921" fill-opacity=".9" stroke="#6e5e4b" stroke-width="2.6"/>
    <circle r="63" fill="none" stroke="#b5a38a" stroke-width="1.1" stroke-dasharray="5 4"/>
    <text x="2.5" y="${cjkBaseY(-10, 23)}" text-anchor="middle" font-family="${SERIF_CJK}" font-weight="900" font-size="23" fill="#dfd2bc" letter-spacing="4">裁讫废纸</text>
    <text x="0" y="${numBaseY(17, 12)}" text-anchor="middle" font-family="${SERIF_NUM}" font-weight="700" font-size="12" fill="#b4a289" letter-spacing="2.2">0 / 0 · VOID</text>
  </g>

  <!-- 右缘与底缘归零侧翼标 -->
  <g>
    <path d="${rowShuttlePath(354, 340, 434, 33, 10, 11)}" fill="#2c251e" stroke="#6d5d4a" stroke-width="2.6"/>
    <text x="395" y="${numBaseY(340, 46)}" text-anchor="middle" font-family="${SERIF_NUM}" font-weight="700" font-size="46" fill="#bfb09a">0</text>

    <path d="${colPlumbPath(240, 554, 634, 33, 10, 11)}" fill="#2c251e" stroke="#6d5d4a" stroke-width="2.6"/>
    <text x="240" y="${numBaseY(596, 46)}" text-anchor="middle" font-family="${SERIF_NUM}" font-weight="700" font-size="46" fill="#bfb09a">0</text>
  </g>

  <path d="${octPath(110, 616, 142, 36, 8)}" fill="#2c251e" stroke="#6d5d4a" stroke-width="2"/>
  <text x="112.5" y="${cjkBaseY(617, 15.5)}" text-anchor="middle" font-family="${SERIF_CJK}" font-weight="800" font-size="15.5" fill="#cfc1ab" letter-spacing="4">空白废纸</text>
</svg>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1020" viewBox="0 0 480 680">
  <defs>
    <linearGradient id="charcoalBg" x1="0" y1="0" x2=".75" y2="1">
      <stop offset="0" stop-color="#382d25"/>
      <stop offset=".5" stop-color="#231c17"/>
      <stop offset="1" stop-color="#14100d"/>
    </linearGradient>
    <radialGradient id="emberCore" cx=".48" cy=".46" r=".58">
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
  <path d="M24 28 Q120 20 218 27 L232 43 L248 25 Q352 20 456 28 Q460 182 453 324 L439 340 L455 356 Q460 502 454 652 Q342 658 240 652 Q132 658 25 650 Q20 492 26 352 L39 336 L24 318 Z" fill="url(#charcoalBg)" stroke="#8b5e3e" stroke-width="2.2"/>
  <rect x="24" y="24" width="432" height="630" rx="12" fill="url(#sootSpeck)"/>
  <rect x="24" y="24" width="432" height="630" rx="12" fill="url(#emberCore)"/>

  <g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M64 134 L118 192 L106 220 L168 278 L204 272 L226 320 L282 394 L310 386 L364 476" stroke="#080604" stroke-width="7.5" opacity=".78"/>
    <path d="M64 134 L118 192 L106 220 L168 278 L204 272 L226 320 L282 394 L310 386 L364 476" stroke="#f27a44" stroke-width="2.1" opacity=".76"/>
    <path d="M368 152 L316 212 L328 238 L268 286 L226 320 L176 382 L186 410 L118 486" stroke="#080604" stroke-width="6.5" opacity=".72"/>
    <path d="M368 152 L316 212 L328 238 L268 286 L226 320 L176 382 L186 410 L118 486" stroke="#e56c38" stroke-width="1.8" opacity=".68"/>
  </g>

  <g transform="translate(226 320)">
    <path d="${gearPath(0, 0, 88, 18, 0.13)}" fill="#19130f" stroke="#9b6a48" stroke-width="2.8"/>
    <circle r="69" fill="#130e0b" stroke="#df7647" stroke-width="2" opacity=".92"/>
    <circle r="60" fill="none" stroke="#8a6c53" stroke-width="1" stroke-dasharray="4 4"/>
    <text x="3" y="${cjkBaseY(-14, 28)}" text-anchor="middle" font-family="${SERIF_CJK}" font-weight="900" font-size="28" fill="#e0c4a3" letter-spacing="6">死灰</text>
    <text x="0" y="${cjkBaseY(14, 15)}" text-anchor="middle" font-family="${SERIF_CJK}" font-weight="700" font-size="15" fill="#f09162" letter-spacing="1.8">残压 ${big} / ${big}</text>
    <text x="0" y="${numBaseY(35, 9.2)}" text-anchor="middle" font-family="${SERIF_NUM}" font-weight="700" font-size="9.2" fill="#9a8168" letter-spacing="2">LOCKED · 0 PTS</text>
  </g>

  <!-- 右缘与底缘锁死残压侧翼标 3 / 3 -->
  <g>
    <path d="${rowShuttlePath(346, 340, 434, 35, 10, 12)}" fill="#18120e" stroke="#966e4e" stroke-width="3"/>
    <path d="${rowShuttlePath(351, 340, 430, 30, 8, 9)}" fill="none" stroke="#e47747" stroke-width="1.2" stroke-dasharray="4 4" opacity=".8"/>
    <text x="392" y="${numBaseY(340, 48)}" text-anchor="middle" font-family="${SERIF_NUM}" font-weight="700" font-size="48" fill="#e6c7a4">${big}</text>

    <path d="${colPlumbPath(240, 548, 634, 35, 10, 12)}" fill="#18120e" stroke="#966e4e" stroke-width="3"/>
    <path d="${colPlumbPath(240, 553, 630, 30, 8, 9)}" fill="none" stroke="#e47747" stroke-width="1.2" stroke-dasharray="4 4" opacity=".8"/>
    <text x="240" y="${numBaseY(594, 48)}" text-anchor="middle" font-family="${SERIF_NUM}" font-weight="700" font-size="48" fill="#e6c7a4">${big}</text>
  </g>

  <path d="${octPath(110, 616, 144, 38, 8)}" fill="#19130f" stroke="#85654b" stroke-width="2"/>
  <text x="112.5" y="${cjkBaseY(617, 16)}" text-anchor="middle" font-family="${SERIF_CJK}" font-weight="800" font-size="16" fill="#cbb090" letter-spacing="4">死灰废纸</text>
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
      version: '4.0.0',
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
  `Generated ${CARDS.length} v4.0 orthogonal verb cards + ${WHITE_CARDS.length} white test cards + blank + blank_ash + back -> public/cards/`,
);
