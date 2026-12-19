/**
 * Phase 2 五小只伙伴牌：单数字底牌 + 右上火漆词条 + 底栏六字直觉说明。
 * 运行：npm run companion-cards
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { COMPANION_CARDS } from '../src/game/cards.js';

const ART = resolve('scripts/card-art');
const OUT = resolve('public/cards');
const SEAL = { reverse: '#5b2a70', gem: '#2f5b65', ember: '#7a351b', shield: '#284f5e', chain: '#4b3a22' };
const SHORT = { reverse: '逆爆', gem: '宝钻', ember: '余烬', shield: '护盾', chain: '连坐' };
const DESC = { reverse: '引爆清最小', gem: '存活翻倍', ember: '保底 3 分', shield: '首次免爆', chain: '连坐次大' };

function svg(card) {
  const b64 = readFileSync(resolve(ART, `${card.artNo}.jpg`)).toString('base64');
  const seal = SEAL[card.trait] || '#5b2a70';
  const short = SHORT[card.trait] || card.traitLabel;
  const desc = DESC[card.trait] || card.traitLabel;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1020" viewBox="0 0 480 680">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f8ecc9"/><stop offset=".32" stop-color="#d8ad68"/><stop offset=".64" stop-color="#8e6132"/><stop offset="1" stop-color="#f1d39a"/></linearGradient>
    <clipPath id="artClip"><rect x="22" y="72" width="436" height="500" rx="10"/></clipPath>
    <pattern id="fiber" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="6" cy="8" r=".8" fill="#7c6342" opacity=".13"/><path d="M2 23 Q10 20 17 24" fill="none" stroke="#8a6e4b" stroke-width=".5" opacity=".11"/></pattern>
  </defs>
  <title>${card.name} · ${short}</title>
  <rect width="480" height="680" rx="22" fill="#17100b"/>
  <rect x="6" y="6" width="468" height="668" rx="18" fill="#251b12" stroke="url(#g)" stroke-width="2.8"/>
  <rect x="20" y="20" width="440" height="640" rx="14" fill="#efe1c2" stroke="url(#g)" stroke-width="2.4"/>
  <rect x="20" y="20" width="440" height="640" rx="14" fill="url(#fiber)"/>
  <g clip-path="url(#artClip)"><image x="22" y="72" width="436" height="500" href="data:image/jpeg;base64,${b64}" preserveAspectRatio="xMidYMid slice"/><rect x="22" y="72" width="436" height="500" fill="rgba(18,12,7,0.08)"/></g>
  <rect x="22" y="72" width="436" height="500" rx="10" fill="none" stroke="#8f6838" stroke-width="2"/>
  <g><rect x="24" y="24" width="112" height="128" rx="10" fill="#1b120b" stroke="url(#g)" stroke-width="3"/><rect x="32" y="32" width="96" height="112" rx="7" fill="none" stroke="#a77d42" stroke-width="1" opacity=".7"/><text x="80" y="106" text-anchor="middle" font-family="Baskerville, 'Palatino Linotype', Georgia, serif" font-weight="700" font-size="112" fill="#f8e8c4" stroke="#1a1007" stroke-width="2" paint-order="stroke">${card.value}</text></g>
  <g><circle cx="390" cy="82" r="44" fill="${seal}" stroke="#f4d8a2" stroke-width="3"/><circle cx="390" cy="82" r="34" fill="none" stroke="#f4d8a2" stroke-width="1.2" opacity=".7"/><text x="390" y="91" text-anchor="middle" font-family="'Songti SC','STSong',serif" font-weight="800" font-size="27" fill="#fff1d4">${short}</text></g>
  <rect x="34" y="594" width="412" height="46" rx="8" fill="#1c130c" stroke="#aa8046" stroke-width="1.5"/>
  <text x="240" y="625" text-anchor="middle" font-family="'Songti SC','STSong',serif" font-weight="700" font-size="24" fill="#edd3a3" letter-spacing="3">${card.name} · ${desc}</text>
  <text x="448" y="660" text-anchor="end" font-family="Baskerville, Georgia, serif" font-size="10" fill="#8f744e" letter-spacing="1.4">COMPANION · ${card.value}</text>
</svg>`;
}

for (const card of COMPANION_CARDS) writeFileSync(resolve(OUT, `${card.id}.svg`), svg(card));
console.log(`generated ${COMPANION_CARDS.length} companion cards`);
