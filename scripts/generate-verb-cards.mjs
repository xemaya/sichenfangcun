/**
 * 生成动词版卡面：对角线双值 + 中央动词徽章 + 铜嘴。
 * 运行：node scripts/generate-verb-cards.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CARDS, WHITE_CARDS } from '../src/game/cards.js';

const OUT = resolve('public/cards');
const ART = resolve('scripts/card-art');
const PORT_POS = { up: [240, 70], right: [422, 340], down: [240, 585], left: [58, 340] };
const PORT_ROT = { up: 0, right: 90, down: 180, left: 270 };

function portSvg(dir) {
  const [x, y] = PORT_POS[dir];
  return `<g transform="translate(${x} ${y}) rotate(${PORT_ROT[dir]}) scale(1.1)" filter="url(#verbShadow)">
    <path d="M0 -34 L27 -7 L14 -7 L14 23 L-14 23 L-14 -7 L-27 -7Z" fill="url(#verbBrass)" stroke="#1c1109" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M0 -23 L11 -8 L-11 -8Z" fill="#e79a5d" opacity=".92"/>
    <path d="M-8 9 H8" stroke="#e79a5d" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M-8 16 H8" stroke="#e79a5d" stroke-width="1.6" stroke-linecap="round" opacity=".6"/>
  </g>`;
}

function iconSvg(card) {
  const mag = card.verb === 'rotate' ? '90°' : `${card.n > 0 ? '+' : '−'}${Math.abs(card.n)}`;
  if (card.verb === 'rotate') {
    return `<text x="0" y="14" text-anchor="middle" font-family="Baskerville, Cochin, Georgia, serif" font-size="48" fill="#f0c987">↻</text>
      <text x="0" y="44" text-anchor="middle" font-family="Baskerville, Cochin, Georgia, serif" font-weight="700" font-size="18" fill="#d8b16f">${mag}</text>`;
  }
  if (card.verb === 'value') {
    return `<text x="0" y="10" text-anchor="middle" font-family="Baskerville, Cochin, Georgia, serif" font-size="50" fill="#f4d9a7">±</text>
      <text x="0" y="42" text-anchor="middle" font-family="Baskerville, Cochin, Georgia, serif" font-weight="700" font-size="27" fill="#d8b16f">${mag}</text>`;
  }
  return `<g transform="translate(0 -4)">
    <circle r="34" fill="none" stroke="#d8b16f" stroke-width="2.2" opacity=".85"/>
    <g stroke="#e79a5d" stroke-width="4" stroke-linecap="round">
      <line x1="-28" y1="0" x2="28" y2="0"/><line x1="0" y1="-28" x2="0" y2="28"/>
      <line x1="-20" y1="-20" x2="20" y2="20"/><line x1="20" y1="-20" x2="-20" y2="20"/>
    </g>
    <circle r="7" fill="#e79a5d"/>
    <path d="M-33 -12 A35 35 0 0 1 33 -12" fill="none" stroke="#ff7a55" stroke-width="4" stroke-linecap="round"/>
    <text x="0" y="48" text-anchor="middle" font-family="Baskerville, Cochin, Georgia, serif" font-weight="700" font-size="17" fill="#e79a5d">${mag}</text>
  </g>`;
}

function overlay(card) {
  const gem =
    card.rarityKey === 'mythic'
      ? '<path d="M240 16 l9 8 -9 8 -9 -8Z" fill="#d85b45" stroke="#f0c987" stroke-width="1.4"/>'
      : card.rarityKey === 'rare'
        ? '<path d="M240 16 l8 7 -8 7 -8 -7Z" fill="#e7b56d" stroke="#5b3c1e" stroke-width="1.2"/>'
        : '';
  const ports = (card.ports || []).map(portSvg).join('');
  const nameSize = card.name.length >= 4 ? 15 : 17;
  return `
  <defs>
    <linearGradient id="verbBrass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f6dfae"/><stop offset=".3" stop-color="#c99a58"/>
      <stop offset=".58" stop-color="#8a5f32"/><stop offset=".8" stop-color="#e1b877"/><stop offset="1" stop-color="#f0cf94"/>
    </linearGradient>
    <linearGradient id="rowWash" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f0b565" stop-opacity=".24"/><stop offset=".55" stop-color="#c77a3f" stop-opacity=".06"/><stop offset="1" stop-color="#c77a3f" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="colWash" x1="1" y1="1" x2="0" y2="0">
      <stop offset="0" stop-color="#5fa6b2" stop-opacity=".22"/><stop offset=".55" stop-color="#3d7d8a" stop-opacity=".05"/><stop offset="1" stop-color="#3d7d8a" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="verbHalo" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#0b0806" stop-opacity=".66"/><stop offset=".62" stop-color="#0b0806" stop-opacity=".32"/><stop offset="1" stop-color="#0b0806" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="diagFade" gradientUnits="userSpaceOnUse" x1="20" y1="20" x2="460" y2="660">
      <stop offset="0" stop-color="#f6dfae" stop-opacity=".95"/><stop offset=".28" stop-color="#d8b16f" stop-opacity=".8"/>
      <stop offset=".43" stop-color="#a77b45" stop-opacity="0"/><stop offset=".57" stop-color="#a77b45" stop-opacity="0"/>
      <stop offset=".72" stop-color="#d8b16f" stop-opacity=".8"/><stop offset="1" stop-color="#f0cf94" stop-opacity=".95"/>
    </linearGradient>
    <linearGradient id="diagFadeShadow" gradientUnits="userSpaceOnUse" x1="20" y1="20" x2="460" y2="660">
      <stop offset="0" stop-color="#050403" stop-opacity=".45"/><stop offset=".35" stop-color="#050403" stop-opacity=".26"/>
      <stop offset=".5" stop-color="#050403" stop-opacity="0"/><stop offset=".65" stop-color="#050403" stop-opacity=".26"/><stop offset="1" stop-color="#050403" stop-opacity=".45"/>
    </linearGradient>
    <filter id="verbShadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#000" flood-opacity=".55"/></filter>
    <filter id="verbGlow" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="0" stdDeviation="6" flood-color="#f0b565" flood-opacity=".3"/></filter>
  </defs>

  <path d="M0 0 L480 0 L480 680 Z" fill="url(#rowWash)"/>
  <path d="M0 0 L0 680 L480 680 Z" fill="url(#colWash)"/>

  <path d="M20 20 L460 660" stroke="url(#diagFadeShadow)" stroke-width="16"/>
  <path d="M20 20 L460 660" stroke="url(#diagFade)" stroke-width="4.6"/>
  <path d="M20 20 L460 660" stroke="#ffe8b8" stroke-width="1" opacity=".28"/>
  <g fill="#2a1a10" stroke="#d8b16f" stroke-width="1.2">
    <circle cx="96" cy="126" r="2.4"/><circle cx="186" cy="252" r="2.4"/><circle cx="270" cy="368" r="2.4"/>
    <circle cx="348" cy="478" r="2.4"/><circle cx="426" cy="586" r="2.4"/>
  </g>

  <g filter="url(#verbShadow)">
    <circle cx="372" cy="228" r="100" fill="url(#verbHalo)"/>
    <text x="372" y="284" text-anchor="middle" font-family="Baskerville, Cochin, Georgia, serif" font-weight="700" font-size="176" fill="#f7e4bd" stroke="#21150d" stroke-width="2.6" paint-order="stroke">${card.row}</text>
    <circle cx="108" cy="552" r="100" fill="url(#verbHalo)"/>
    <text x="108" y="608" text-anchor="middle" font-family="Baskerville, Cochin, Georgia, serif" font-weight="700" font-size="176" fill="#f7e4bd" stroke="#21150d" stroke-width="2.6" paint-order="stroke">${card.col}</text>
  </g>

  <g transform="translate(438 54)">
    <circle r="20" fill="#18110c" stroke="url(#verbBrass)" stroke-width="2"/>
    <text x="0" y="7" text-anchor="middle" font-family="Baskerville, Cochin, Georgia, serif" font-size="21" fill="#f0c987">→</text>
  </g>
  <g transform="translate(42 626)">
    <circle r="20" fill="#18110c" stroke="url(#verbBrass)" stroke-width="2"/>
    <text x="0" y="7" text-anchor="middle" font-family="Baskerville, Cochin, Georgia, serif" font-size="21" fill="#9fd3d6">↓</text>
  </g>

  <g transform="translate(240 390)" filter="url(#verbGlow)">
    <circle r="66" fill="#120d09" opacity=".95"/>
    <circle r="61" fill="#1b130d" stroke="url(#verbBrass)" stroke-width="3.4"/>
    <circle r="49" fill="none" stroke="#d8b16f" stroke-width="1.1" opacity=".58"/>
    ${iconSvg(card)}
  </g>

  ${ports}

  <rect x="14" y="14" width="452" height="652" rx="16" fill="none" stroke="#f0d49a" stroke-width="1.4" opacity=".55"/>
  <rect x="20" y="20" width="440" height="640" rx="12" fill="none" stroke="#c99a58" stroke-width=".8" opacity=".65"/>
  <g fill="#f0d49a" opacity=".9">
    <path d="M24 24 l7 3 -7 3 -3 -3Z"/><path d="M456 24 l-7 3 7 3 3 -3Z"/>
    <path d="M24 656 l7 -3 -7 -3 -3 3Z"/><path d="M456 656 l-7 -3 7 -3 3 3Z"/>
  </g>
  ${gem}

  <text x="250" y="650" text-anchor="middle" font-family="Songti SC, STSong, serif" font-weight="700" font-size="${nameSize}" fill="#e8d2a8" letter-spacing="4" opacity=".94">${card.name}</text>
  <text x="44" y="662" text-anchor="middle" font-family="Baskerville, Cochin, Georgia, serif" font-size="8" fill="#b99a68" letter-spacing="1.5">No.${card.id}</text>
</svg>`;
}


function blankSvg(value = 4) {
  const big = Number(value) || 0;
  const ash = big > 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1020" viewBox="0 0 480 680">
  <defs>
    <linearGradient id="ashPaper" x1="0" y1="0" x2=".7" y2="1">
      <stop offset="0" stop-color="#3b342c"/><stop offset=".45" stop-color="#2b2620"/><stop offset="1" stop-color="#191511"/>
    </linearGradient>
    <radialGradient id="ashHalo" cx=".5" cy=".42" r=".62">
      <stop offset="0" stop-color="#6b5c48" stop-opacity=".25"/><stop offset=".7" stop-color="#120e0a" stop-opacity="0"/><stop offset="1" stop-color="#080605" stop-opacity=".55"/>
    </radialGradient>
    <pattern id="ashSpeck" width="23" height="23" patternUnits="userSpaceOnUse">
      <circle cx="5" cy="7" r="1" fill="#b9a07a" opacity=".18"/><circle cx="17" cy="16" r=".8" fill="#000" opacity=".28"/><circle cx="11" cy="20" r=".6" fill="#d6bb8d" opacity=".12"/>
    </pattern>
    <filter id="ashShadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="6" stdDeviation="7" flood-color="#000" flood-opacity=".55"/></filter>
  </defs>
  <rect width="480" height="680" rx="24" fill="#100d0a"/>
  <rect x="5" y="5" width="470" height="670" rx="21" fill="none" stroke="#6d5a42" stroke-width="2"/>
  <g filter="url(#ashShadow)"><rect x="10" y="10" width="460" height="660" rx="17" fill="url(#ashPaper)"/></g>
  <rect x="10" y="10" width="460" height="660" rx="17" fill="url(#ashSpeck)"/>
  <rect x="10" y="10" width="460" height="660" rx="17" fill="url(#ashHalo)"/>
  <!-- 焦痕边 -->
  <path d="M10 60 Q26 44 22 24 L10 10 L70 10 Q58 34 70 54 Q82 74 64 92 Q48 110 54 132 L30 150 Q16 132 10 140Z" fill="#0a0806" opacity=".55"/>
  <path d="M470 610 Q452 626 458 648 L470 670 L408 670 Q420 646 410 628 Q398 610 416 592 Q430 576 424 556 L448 538 Q462 556 470 548Z" fill="#0a0806" opacity=".5"/>
  <path d="M10 470 Q28 458 36 474 Q44 490 30 502 Q18 514 24 532 L10 548Z" fill="#080605" opacity=".4"/>
  <path d="M470 96 Q452 108 444 92 Q436 76 450 64 Q462 52 456 34 L470 18Z" fill="#080605" opacity=".38"/>
  <!-- 折痕 -->
  <path d="M18 18 L462 662" stroke="#0a0806" stroke-width="10" opacity=".45"/>
  <path d="M18 18 L462 662" stroke="#7c6a52" stroke-width="2.2" opacity=".38"/>
  <path d="M18 18 L462 662" stroke="#c7ab7c" stroke-width=".8" opacity=".18"/>

  <text x="372" y="284" text-anchor="middle" font-family="Baskerville, Cochin, Georgia, serif" font-weight="700" font-size="176" fill="#6f6354" stroke="#191511" stroke-width="2.4" paint-order="stroke">${big}</text>
  <text x="108" y="608" text-anchor="middle" font-family="Baskerville, Cochin, Georgia, serif" font-weight="700" font-size="176" fill="#6f6354" stroke="#191511" stroke-width="2.4" paint-order="stroke">${big}</text>

  <g transform="translate(240 390)">
    <circle r="56" fill="#14100c" opacity=".92" stroke="#5b4b38" stroke-width="2"/>
    <circle r="45" fill="none" stroke="#7a6850" stroke-width=".9" opacity=".7"/>
    <text x="0" y="2" text-anchor="middle" font-family="Songti SC, STSong, serif" font-weight="700" font-size="20" fill="#a08c70" letter-spacing="3">${ash ? "死灰" : "空白"}</text>
    <text x="0" y="27" text-anchor="middle" font-family="Baskerville, Cochin, Georgia, serif" font-size="12" fill="#7d6a52">${big} / ${big}</text>
  </g>

  <text x="250" y="650" text-anchor="middle" font-family="Songti SC, STSong, serif" font-weight="700" font-size="13" fill="#8a7760" letter-spacing="4">${ash ? "死灰废纸" : "空白废纸"}</text>
  <text x="44" y="662" text-anchor="middle" font-family="Baskerville, Cochin, Georgia, serif" font-size="8" fill="#6f5f4b" letter-spacing="1.5">${ash ? "ASH" : "BLANK"} · ${big}/${big}</text>
</svg>`;
}

for (const card of CARDS) {
  const src = readFileSync(resolve(ART, `${card.id}.svg`), 'utf8');
  const prefix = src.replace(/<title>[\s\S]*?<\/title>/, `<title>${card.name}</title>`);
  writeFileSync(resolve(OUT, `${card.id}.svg`), prefix + overlay(card));
}

function whiteSvg(card, index) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1020" viewBox="0 0 480 680">
  <defs>
    <linearGradient id="wp" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="#f7efdf"/><stop offset=".55" stop-color="#ece0c8"/><stop offset="1" stop-color="#dccbae"/></linearGradient>
    <linearGradient id="wg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f0d9a2"/><stop offset=".5" stop-color="#c69a5c"/><stop offset="1" stop-color="#8a6136"/></linearGradient>
    <pattern id="ws" width="26" height="26" patternUnits="userSpaceOnUse"><circle cx="6" cy="9" r=".9" fill="#7a6244" opacity=".13"/><circle cx="19" cy="20" r=".7" fill="#7a6244" opacity=".1"/></pattern>
  </defs>
  <rect width="480" height="680" rx="24" fill="#1b120c"/>
  <rect x="5" y="5" width="470" height="670" rx="21" fill="none" stroke="#9e7d4c" stroke-width="2.5"/>
  <rect x="10" y="10" width="460" height="660" rx="17" fill="url(#wp)"/>
  <rect x="10" y="10" width="460" height="660" rx="17" fill="url(#ws)"/>
  <rect x="20" y="20" width="440" height="640" rx="12" fill="none" stroke="#a5814b" stroke-width="1.6" opacity=".75"/>
  <path d="M20 20 L460 660" stroke="#c69a5c" stroke-width="3" opacity=".38"/>
  <text x="372" y="284" text-anchor="middle" font-family="Baskerville, Cochin, Georgia, serif" font-weight="700" font-size="176" fill="#2c2116">${card.row}</text>
  <text x="108" y="608" text-anchor="middle" font-family="Baskerville, Cochin, Georgia, serif" font-weight="700" font-size="176" fill="#2c2116">${card.col}</text>
  <g transform="translate(240 390)">
    <circle r="54" fill="#2c2116" stroke="url(#wg)" stroke-width="2.5"/>
    <text x="0" y="9" text-anchor="middle" font-family="Songti SC, STSong, serif" font-weight="700" font-size="22" fill="#f3e2c1" letter-spacing="2">白牌</text>
  </g>
  <text x="250" y="650" text-anchor="middle" font-family="Songti SC, STSong, serif" font-weight="700" font-size="17" fill="#6b5433" letter-spacing="4">白牌 ${index}</text>
  <text x="44" y="662" text-anchor="middle" font-family="Baskerville, Cochin, Georgia, serif" font-size="8" fill="#8a7048" letter-spacing="1.5">WHITE ${index}</text>
</svg>`;
}
WHITE_CARDS.forEach((card, i) => writeFileSync(resolve(OUT, `${card.id}.svg`), whiteSvg(card, i + 1)));
writeFileSync(resolve(OUT, 'blank.svg'), blankSvg(0));
writeFileSync(resolve(OUT, 'blank_ash.svg'), blankSvg(3));
writeFileSync(
  resolve(OUT, 'index.json'),
  JSON.stringify(
    {
      cards: CARDS.map(({ id, name, row, col, verb, n, dirs, rarity }) => ({ id, name, row, col, verb, n, dirs, rarity })),
      white: WHITE_CARDS.map(({ id, name, row, col }) => ({ id, name, row, col })),
    },
    null,
    2,
  ),
);
console.log(`generated ${CARDS.length} verb cards + ${WHITE_CARDS.length} white cards`);
