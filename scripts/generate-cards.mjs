/**
 * 《司辰方寸》卡面生成器
 * 生成 15 张完整卡面、空白废纸与牌背（SVG）。
 * 运行：npm run cards
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARDS, WHITE_CARDS, BOILER_ACTIONS, PORT_ORDER } from '../src/game/cards.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'public/cards');
mkdirSync(OUT, { recursive: true });

const RARITY_COLOR = { 普通: '#a58d6d', 稀有: '#74a9b5', 神兽: '#e0aa5a' };

const INK = '#2a1b13';
const CREAM = '#f5e6c5';

const ART = {
  '01': { bg1: '#725638', bg2: '#28221b', glow: '#eccc8d', accent: '#d5a75d', ground: '#211a12', tint: '#b9683d' },
  '02': { bg1: '#80592e', bg2: '#2f2418', glow: '#ffdc8f', accent: '#e0a143', ground: '#2a1d11', tint: '#a95f24' },
  '03': { bg1: '#8f4033', bg2: '#321e1a', glow: '#ffd189', accent: '#e9a14e', ground: '#3b1f16', tint: '#b94d38' },
  '04': { bg1: '#526752', bg2: '#1c2821', glow: '#e9f2b7', accent: '#96c56c', ground: '#1d2a1f', tint: '#5f884b' },
  '05': { bg1: '#81372d', bg2: '#2d1a1a', glow: '#ffc17a', accent: '#e56643', ground: '#321916', tint: '#b24d33' },
  '06': { bg1: '#48666b', bg2: '#1b282d', glow: '#e2e3c1', accent: '#9bc2bc', ground: '#1a2629', tint: '#48777e' },
  '07': { bg1: '#765834', bg2: '#29221b', glow: '#f0d59a', accent: '#d6a04f', ground: '#211a12', tint: '#9a682f' },
  '08': { bg1: '#4d5d69', bg2: '#1b242c', glow: '#d9e3e4', accent: '#9dbcc8', ground: '#192229', tint: '#617a8a' },
  '09': { bg1: '#7e603a', bg2: '#2a231c', glow: '#ffe09b', accent: '#deb260', ground: '#251c13', tint: '#9b713a' },
  '10': { bg1: '#834532', bg2: '#2e1f1d', glow: '#ffdc9b', accent: '#e4945d', ground: '#331e18', tint: '#b9623e' },
  '11': { bg1: '#937041', bg2: '#32261d', glow: '#ffe5a6', accent: '#ebbf6d', ground: '#33241a', tint: '#b5803b' },
  '12': { bg1: '#56675b', bg2: '#1d2924', glow: '#e2e8c8', accent: '#aec197', ground: '#1c2821', tint: '#5c806b' },
  '13': { bg1: '#5e2d30', bg2: '#22171d', glow: '#ffb06b', accent: '#dc664a', ground: '#281819', tint: '#8f352c' },
  '14': { bg1: '#2f646a', bg2: '#13262d', glow: '#c9eee3', accent: '#69bfc1', ground: '#11262a', tint: '#2f7480' },
  '15': { bg1: '#604c35', bg2: '#231e19', glow: '#edca92', accent: '#b9945d', ground: '#1f1a14', tint: '#84613a' },
};

/* ------------------------------------------------------------------ */
/* 通用 SVG 小工具                                                      */
/* ------------------------------------------------------------------ */

function gearPath(cx, cy, r, teeth = 12, depth = 0.2) {
  const pts = [];
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const add = (rr, angle) => pts.push([cx + Math.cos(angle) * rr, cy + Math.sin(angle) * rr]);
    add(r * (1 + depth), a - step * 0.23);
    add(r * (1 + depth), a + step * 0.13);
    add(r, a + step * 0.24);
    add(r, a + step * 0.46);
  }
  return `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L')} Z`;
}

function gear(cx, cy, r, teeth = 12, fill = 'none', stroke = INK, sw = 3, opacity = 1, rot = 0) {
  return `<g transform="translate(${cx} ${cy}) rotate(${rot})" opacity="${opacity}">
    <path d="${gearPath(0, 0, r, teeth)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
    <circle r="${(r * 0.56).toFixed(1)}" fill="none" stroke="${stroke}" stroke-width="${Math.max(1, sw * 0.65)}"/>
    <circle r="${(r * 0.18).toFixed(1)}" fill="${fill === 'none' ? stroke : fill}" stroke="${stroke}" stroke-width="${Math.max(1, sw * 0.6)}"/>
  </g>`;
}

function clockTicks(cx, cy, r1, r2, count = 12, stroke = INK, sw = 2, opacity = 1) {
  let s = '';
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    s += `<line x1="${(cx + Math.sin(a) * r1).toFixed(1)}" y1="${(cy - Math.cos(a) * r1).toFixed(1)}" x2="${(cx + Math.sin(a) * r2).toFixed(1)}" y2="${(cy - Math.cos(a) * r2).toFixed(1)}" stroke="${stroke}" stroke-width="${i % 3 === 0 ? sw * 1.7 : sw}" stroke-linecap="round"/>`;
  }
  return `<g opacity="${opacity}">${s}</g>`;
}

function rays(cx, cy, r1, r2, count, stroke, sw = 2, opacity = 1) {
  let s = '';
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    s += `<line x1="${(cx + Math.cos(a) * r1).toFixed(1)}" y1="${(cy + Math.sin(a) * r1).toFixed(1)}" x2="${(cx + Math.cos(a) * r2).toFixed(1)}" y2="${(cy + Math.sin(a) * r2).toFixed(1)}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"/>`;
  }
  return `<g opacity="${opacity}">${s}</g>`;
}

function backdrop(pal, variants = {}) {
  const { sunX = 206, sunY = 128, sunR = 102, sunOpacity = 0.28, gearX = 334, gearY = 92, gearR = 88, floor = 232 } = variants;
  return `
    <rect width="412" height="288" fill="url(#artBg)"/>
    <circle cx="${sunX}" cy="${sunY}" r="${sunR + 28}" fill="${pal.glow}" opacity="${sunOpacity * 0.45}"/>
    <circle cx="${sunX}" cy="${sunY}" r="${sunR}" fill="url(#halo)" opacity="${sunOpacity + 0.25}"/>
    <circle cx="${sunX}" cy="${sunY}" r="${sunR - 10}" fill="none" stroke="${pal.glow}" stroke-width="1.4" opacity=".38" stroke-dasharray="2 9"/>
    ${rays(sunX, sunY, sunR + 8, sunR + 30, 24, pal.glow, 2.2, 0.34)}
    ${gear(gearX, gearY, gearR, 16, 'none', pal.glow, 2, 0.22, 6)}
    ${gear(gearX - 120, gearY + 140, 50, 10, 'none', pal.glow, 2, 0.14, 12)}
    <path d="M0 ${floor} C68 ${floor - 14} 128 ${floor + 9} 204 ${floor - 2} C278 ${floor - 13} 350 ${floor + 5} 412 ${floor - 8} L412 288 L0 288Z" fill="${pal.ground}" opacity=".94"/>
    <path d="M0 ${floor + 7} C95 ${floor - 5} 176 ${floor + 15} 254 ${floor + 5} C327 ${floor - 4} 372 ${floor + 2} 412 ${floor + 1}" fill="none" stroke="${pal.glow}" stroke-width="0.9" opacity=".2"/>
    <rect width="412" height="288" fill="url(#artVignette)"/>
  `;
}

/* ------------------------------------------------------------------ */
/* 15 幅风物插画                                                        */
/* ------------------------------------------------------------------ */

function art01(p) {
  return `${backdrop(p, { sunX: 88, sunY: 70, sunR: 62, gearX: 334, gearY: 96, gearR: 88, floor: 240 })}
    <path d="M-10 63 Q198 98 422 48" fill="none" stroke="#e2cfab" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M-10 67 Q198 102 422 52" fill="none" stroke="${INK}" stroke-width="1.4" opacity=".45"/>
    <g transform="rotate(-8 151 162)" filter="url(#dropShadow)">
      <path d="M84 74 Q151 65 211 80 L218 250 Q150 262 88 251Z" fill="#cbb48a" stroke="${INK}" stroke-width="3"/>
      <path d="M97 92 Q151 85 198 95 M99 202 Q151 209 205 200" fill="none" stroke="#8e764f" stroke-width="1" opacity=".5"/>
    </g>
    <g transform="rotate(7 293 164)" filter="url(#dropShadow)">
      <path d="M250 76 Q318 63 379 78 L371 254 Q306 262 243 248Z" fill="#d8c399" stroke="${INK}" stroke-width="3"/>
    </g>
    <g filter="url(#dropShadow)">
      <path d="M128 82 Q202 70 275 85 Q284 170 287 251 Q210 264 133 251 Q137 166 128 82Z" fill="url(#paperCream)" stroke="${INK}" stroke-width="3.5"/>
      <path d="M142 98 Q201 88 263 99 M145 238 Q209 247 275 237" fill="none" stroke="#af9267" stroke-width="1.4" opacity=".7"/>
      <rect x="153" y="106" width="104" height="130" rx="5" fill="none" stroke="#c19b5f" stroke-width="2" opacity=".85"/>
      <path d="M153 120 V107 H168 M242 236 H255 V222 M154 226 V236 H169 M254 107 H243 V120" fill="none" stroke="#7b5b39" stroke-width="2"/>
      <path d="M179 170 H229" stroke="#a27b4c" stroke-width="5" stroke-linecap="round" opacity=".75"/>
      <path d="M184 166 H223" stroke="#f2e4c6" stroke-width="1.5" stroke-linecap="round" opacity=".7"/>
      ${gear(247, 197, 13, 10, 'none', '#b48b55', 1.5, 0.55, 9)}
      <circle cx="158" cy="219" r="2.2" fill="#b98d5d" opacity=".65"/>
      <circle cx="178" cy="233" r="1.4" fill="#b98d5d" opacity=".5"/>
    </g>
    ${[168, 235].map((x) => `
      <g transform="translate(${x} 77) rotate(${x === 168 ? -14 : 10})">
        <rect x="-7" y="-17" width="14" height="35" rx="4" fill="#c4975b" stroke="${INK}" stroke-width="2.2"/>
        <rect x="-2" y="-15" width="4" height="31" rx="2" fill="#e4bc7f" opacity=".8"/>
        <circle cx="0" cy="10" r="2.2" fill="none" stroke="${INK}" stroke-width="1.3"/>
      </g>`).join('')}
    <g fill="${p.glow}" opacity=".78">
      <path d="M78 130 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3Z"/>
      <path d="M340 170 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2Z"/>
      <circle cx="102" cy="216" r="2.5"/><circle cx="317" cy="68" r="2"/><circle cx="67" cy="90" r="1.8"/>
    </g>`;
}

function art02(p) {
  return `${backdrop(p, { sunX: 216, sunY: 104, sunR: 92, gearX: 352, gearY: 66, gearR: 64, floor: 238 })}
    <ellipse cx="208" cy="232" rx="170" ry="44" fill="#1f160e" opacity=".4"/>
    <ellipse cx="206" cy="214" rx="142" ry="42" fill="#d4bd91" stroke="${INK}" stroke-width="3.5"/>
    <ellipse cx="206" cy="209" rx="132" ry="34" fill="none" stroke="#8b6a43" stroke-width="1.6" stroke-dasharray="3 7"/>
    <ellipse cx="207" cy="204" rx="110" ry="27" fill="#3a2a1b" opacity=".5"/>
    <g filter="url(#dropShadow)">
      <path d="M108 181 C105 128 139 90 203 86 C262 82 303 111 309 157 C314 193 289 224 236 235 C184 245 120 233 108 181Z" fill="url(#rollGrad)" stroke="${INK}" stroke-width="4"/>
      <path d="M129 191 C168 209 251 210 291 187 C289 215 261 236 220 239 C171 242 131 225 129 191Z" fill="#8e4f1d" opacity=".7"/>
      <path d="M151 118 C168 100 205 91 238 96" fill="none" stroke="#ffe5a5" stroke-width="8" stroke-linecap="round" opacity=".5"/>
      <path d="M147 113 C168 144 156 192 144 207 M192 99 C217 137 204 188 192 219 M243 94 C273 130 258 191 247 219 M286 111 C307 139 298 176 286 195" fill="none" stroke="#7f4318" stroke-width="6" stroke-linecap="round" opacity=".72"/>
      <path d="M153 115 C173 143 163 186 151 202 M199 101 C222 134 211 182 200 213 M249 97 C276 129 265 183 255 211" fill="none" stroke="#ffe8ad" stroke-width="2.2" stroke-linecap="round" opacity=".5"/>
      <g transform="rotate(-9 222 108)">
        <rect x="186" y="88" width="70" height="37" rx="9" fill="url(#butterGrad)" stroke="${INK}" stroke-width="3"/>
        <path d="M196 95 Q221 88 246 96" fill="none" stroke="#fff4b0" stroke-width="2.5" opacity=".7"/>
        <path d="M214 124 Q222 144 231 124" fill="#f6cb57" stroke="${INK}" stroke-width="2"/>
      </g>
      <path d="M169 218 C202 228 250 228 284 215" fill="none" stroke="#5a3115" stroke-width="3" stroke-linecap="round" opacity=".6"/>
    </g>
    <g fill="none" stroke="#f7e6be" stroke-width="3" stroke-linecap="round" opacity=".6">
      <path d="M129 87 C118 73 123 60 136 52"/>
      <path d="M191 65 C181 49 190 36 206 27"/>
      <path d="M263 74 C272 58 268 45 255 36"/>
    </g>
    <g fill="#ecd18e" opacity=".75">
      <circle cx="110" cy="132" r="2.4"/><circle cx="307" cy="100" r="2"/><circle cx="299" cy="140" r="1.5"/>
      <path d="M84 84 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2Z"/>
    </g>
    ${gear(88, 199, 16, 10, 'none', '#d4ac6f', 1.7, 0.65, 15)}
    ${gear(322, 187, 14, 10, 'none', '#d4ac6f', 1.7, 0.65, 4)}`;
}

function fish(x, y, rot, scale = 1) {
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${scale})">
    <path d="M-28 0 C-17 -14 8 -16 24 0 C8 16 -17 14 -28 0Z" fill="#e5b35c" stroke="${INK}" stroke-width="2.5"/>
    <path d="M23 0 L38 -12 L35 0 L39 12Z" fill="#c9853c" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="-14" cy="-3" r="2.2" fill="${INK}"/>
    <path d="M-8 3 Q1 8 9 2" fill="none" stroke="${INK}" stroke-width="1.4" opacity=".6"/>
    <path d="M4 -14 L9 2 L18 0" fill="none" stroke="${INK}" stroke-width="1.6" opacity=".6"/>
  </g>`;
}

function art03(p) {
  let awning = '';
  const n = 8;
  for (let i = 0; i < n; i++) {
    const x = 32 + i * 43.5;
    awning += `<path d="M${x} 20 H${x + 43.5} L${x + 47} 70 Q${x + 22} 87 ${x - 3} 70Z" fill="${i % 2 === 0 ? '#e3b47a' : '#aa3d2e'}" stroke="${INK}" stroke-width="2.5"/>`;
  }
  return `${backdrop(p, { sunX: 82, sunY: 150, sunR: 74, gearX: 357, gearY: 120, gearR: 76, floor: 224, sunOpacity: 0.18 })}
    <rect x="28" y="82" width="356" height="60" fill="#2e1c16" opacity=".35"/>
    ${awning}
    <path d="M26 72 Q206 91 386 72" fill="none" stroke="${INK}" stroke-width="4"/>
    <g>
      <circle cx="238" cy="112" r="38" fill="#efc59a" stroke="${INK}" stroke-width="3.5"/>
      <path d="M201 110 C194 73 227 60 251 67 C275 73 282 95 274 116 C263 94 246 88 224 91 C216 95 208 102 201 110Z" fill="#b44c2d" stroke="${INK}" stroke-width="3.5"/>
      <circle cx="268" cy="78" r="21" fill="#c15932" stroke="${INK}" stroke-width="3.5"/>
      <path d="M252 77 Q270 66 285 80 M258 88 Q271 82 279 93" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M215 110 q7 -5 14 0 M244 108 q7 -5 14 0" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
      <path d="M226 129 Q238 138 250 129" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>
      <path d="M235 118 q5 4 2 8" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round" opacity=".7"/>
      <circle cx="211" cy="120" r="2.4" fill="#e5815c" opacity=".7"/><circle cx="260" cy="120" r="2.4" fill="#e5815c" opacity=".7"/>
      <circle cx="272" cy="128" r="6" fill="none" stroke="#e5b45e" stroke-width="2.2"/>
      <path d="M204 151 Q238 164 273 150 L282 198 Q238 210 195 198Z" fill="#213437" stroke="${INK}" stroke-width="3.5"/>
      <path d="M222 157 L226 202 M243 160 L243 204 M260 156 L256 202" stroke="#e2bd81" stroke-width="6" opacity=".85"/>
      <path d="M212 163 L211 211 M252 165 L252 211" stroke="#d4a15c" stroke-width="5" opacity=".8"/>
      <path d="M166 158 Q190 151 208 164 L205 188 Q182 181 164 183Z" fill="#e6bd96" stroke="${INK}" stroke-width="3"/>
      <path d="M277 163 Q304 150 326 151 L323 181 Q299 187 278 189Z" fill="#e6bd96" stroke="${INK}" stroke-width="3"/>
    </g>
    <ellipse cx="322" cy="161" rx="57" ry="18" fill="#bb8a51" stroke="${INK}" stroke-width="3"/>
    <path d="M270 161 Q318 125 373 161" fill="none" stroke="${INK}" stroke-width="5"/>
    ${fish(305, 158, -18, 0.7)}${fish(337, 162, 7, 0.72)}${fish(323, 148, -4, 0.62)}
    <g fill="#f1d28e" opacity=".65">
      <path d="M295 133 q8 -19 20 -5 M317 129 q6 -22 18 -8 M341 131 q12 -18 19 -3" fill="none" stroke="${CREAM}" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="302" cy="108" r="2"/><circle cx="333" cy="99" r="1.6"/><circle cx="357" cy="109" r="2.2"/>
    </g>
    <path d="M28 220 H386 L391 288 H22Z" fill="url(#counterWood)" stroke="${INK}" stroke-width="4"/>
    <path d="M41 238 H372 M48 258 H365 M60 278 H355" stroke="#c3975e" stroke-width="1.5" opacity=".5"/>
    <rect x="286" y="228" width="82" height="33" rx="5" fill="#e4c58c" stroke="${INK}" stroke-width="2.5" transform="rotate(-3 326 244)"/>
    <text x="327" y="250" text-anchor="middle" font-family="Songti SC, STSong, serif" font-weight="700" font-size="19" fill="#5e2e22" transform="rotate(-3 326 244)">胡椒炸鱼</text>
    <g fill="none" stroke="#e6b777" stroke-width="3" stroke-linecap="round" opacity=".7">
      <path d="M274 159 C270 150 275 146 279 141"/><path d="M350 153 C349 144 354 139 359 133"/>
    </g>`;
}

function art04(p) {
  return `${backdrop(p, { sunX: 308, sunY: 63, sunR: 54, gearX: 80, gearY: 86, gearR: 70, floor: 232, sunOpacity: 0.26 })}
    <path d="M46 179 A179 179 0 0 1 366 179" fill="none" stroke="#bfe8d8" stroke-width="5" opacity=".46" stroke-linecap="round"/>
    <path d="M63 183 A162 162 0 0 1 349 183" fill="none" stroke="#bfe8d8" stroke-width="1.5" opacity=".5" stroke-dasharray="5 10"/>
    <g fill="none" stroke="#e2e5a1" stroke-width="3" stroke-linecap="round" opacity=".7">
      <path d="M165 209 C146 177 143 149 158 122"/>
      <path d="M205 211 C223 189 243 178 262 171"/>
      <path d="M112 100 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3Z"/>
    </g>
    ${gear(206, 239, 40, 14, 'url(#brassGrad)', INK, 3, 1, 9)}
    <ellipse cx="206" cy="238" rx="31" ry="11" fill="#2e2117" stroke="${INK}" stroke-width="3"/>
    <path d="M201 230 C193 192 190 164 206 126 C222 163 217 191 208 230Z" fill="#6b9f51" stroke="${INK}" stroke-width="3.5"/>
    <g filter="url(#dropShadow)">
      <path d="M202 176 C164 171 106 139 108 88 C153 82 199 116 208 161Z" fill="url(#leafGrad)" stroke="${INK}" stroke-width="3.8"/>
      <path d="M202 172 C219 112 270 64 320 80 C325 130 278 171 214 178Z" fill="url(#leafGrad)" stroke="${INK}" stroke-width="3.8"/>
      <path d="M118 96 Q167 121 199 162 M133 103 Q158 133 181 150 M211 163 Q246 128 306 89 M231 142 Q261 124 284 104" fill="none" stroke="#375e35" stroke-width="2.2" stroke-linecap="round" opacity=".72"/>
      <path d="M123 99 Q169 127 195 158 M219 158 Q257 119 307 90" fill="none" stroke="#d6e8a4" stroke-width="1.2" opacity=".55"/>
    </g>
    <g filter="url(#dropShadow)">
      <path d="M144 73 C159 96 170 112 150 124 C128 119 125 100 144 73Z" fill="url(#dewGrad)" stroke="#3b5e54" stroke-width="2.8"/>
      <path d="M138 104 Q144 98 149 107" fill="none" stroke="#f4fff9" stroke-width="3.2" stroke-linecap="round" opacity=".9"/>
      <circle cx="160" cy="119" r="5" fill="#bce3d7" stroke="#3b5e54" stroke-width="1.8"/>
      <circle cx="119" cy="115" r="3" fill="#bce3d7" stroke="#3b5e54" stroke-width="1.5"/>
    </g>
    <g fill="#f1d67e" opacity=".85">
      <circle cx="296" cy="163" r="2"/><circle cx="85" cy="143" r="1.8"/><circle cx="272" cy="51" r="2.4"/>
      <path d="M248 31 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2Z"/>
    </g>`;
}

function clockFace(cx, cy, r, hourDeg, minuteDeg, fill = '#f1dfb2') {
  const hand = (deg, len, w) => {
    const a = (deg * Math.PI) / 180;
    return `<line x1="${cx}" y1="${cy}" x2="${(cx + Math.sin(a) * len).toFixed(1)}" y2="${(cy - Math.cos(a) * len).toFixed(1)}" stroke="${INK}" stroke-width="${w}" stroke-linecap="round"/>`;
  };
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="${cx}" cy="${cy}" r="${r - 5}" fill="none" stroke="#b4915a" stroke-width="1.3" opacity=".8"/>
    ${clockTicks(cx, cy, r - 13, r - 6, 12, INK, 2, 0.75)}
    ${hand(hourDeg, r * 0.51, 5)}
    ${hand(minuteDeg, r * 0.72, 3.2)}
    <circle cx="${cx}" cy="${cy}" r="${Math.max(3, r * 0.075)}" fill="${INK}"/>
    <circle cx="${cx}" cy="${cy}" r="${Math.max(1.3, r * 0.03)}" fill="${fill}"/>`;
}

function art05(p) {
  let legs = '';
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x1 = 206 + side * 70;
      const y1 = 148 + i * 28 - 20;
      const x2 = 206 + side * 126;
      const y2 = 148 + i * 34 - 36;
      legs += `<path d="M${x1} ${y1} Q${x1 + side * 40} ${y1 - 14} ${x2} ${y2}" fill="none" stroke="#2c1b15" stroke-width="7" stroke-linecap="round"/>
        <circle cx="${x2}" cy="${y2}" r="5" fill="#32211a" stroke="#ea9d5d" stroke-width="1.5"/>`;
    }
  }
  return `${backdrop(p, { sunX: 206, sunY: 128, sunR: 125, gearX: 344, gearY: 82, gearR: 64, floor: 247, sunOpacity: 0.25 })}
    <g opacity=".6" fill="#d9a86a" stroke="${INK}" stroke-width="2">
      <path d="M91 104 C124 67 162 55 185 87 C164 102 147 125 143 155 C117 144 100 125 91 104Z" opacity=".35"/>
      <path d="M321 104 C288 67 250 55 227 87 C248 102 265 125 269 155 C295 144 312 125 321 104Z" opacity=".35"/>
    </g>
    ${legs}
    <g>
      <path d="M177 208 L164 244 L188 244 L196 215 M235 208 L248 244 L224 244 L216 215" fill="#a66a34" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    </g>
    ${gear(206, 143, 93, 20, 'url(#brassGrad)', '#2b1b13', 4, 1, 4)}
    <circle cx="206" cy="143" r="78" fill="#713e2c" stroke="${INK}" stroke-width="4"/>
    ${clockFace(206, 143, 68, 142, 264, '#f0d8a6')}
    <text x="206" y="190" text-anchor="middle" font-family="Baskerville, Georgia, serif" font-weight="700" font-size="14" fill="#713e2c" letter-spacing="2">4:44</text>
    <g transform="translate(206 143)">
      <path d="M-105 10 Q-133 -22 -108 -45" fill="none" stroke="#f3c173" stroke-width="4" stroke-linecap="round"/>
      <path d="M-113 27 Q-149 5 -137 -25" fill="none" stroke="#e58a4c" stroke-width="3" stroke-linecap="round"/>
      <path d="M105 10 Q133 -22 108 -45" fill="none" stroke="#f3c173" stroke-width="4" stroke-linecap="round"/>
      <path d="M113 27 Q149 5 137 -25" fill="none" stroke="#e58a4c" stroke-width="3" stroke-linecap="round"/>
    </g>
    <g transform="translate(206 55)">
      <path d="M0 34 V14 M-66 26 Q-74 0 -41 -7 Q-15 -10 -4 12Z M66 26 Q74 0 41 -7 Q15 -10 4 12Z" fill="url(#brassGrad)" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
      <circle cx="0" cy="17" r="8" fill="#d09a50" stroke="${INK}" stroke-width="2.5"/>
      <path d="M0 15 L-12 -28" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><circle cx="-12" cy="-29" r="6" fill="#bc7a3a" stroke="${INK}" stroke-width="2"/>
    </g>
    <g stroke="#ffd78b" stroke-width="3.2" stroke-linecap="round" fill="none" opacity=".9">
      <path d="M100 38 l-13 -9 M87 55 l-16 -3 M316 39 l13 -9 M329 58 l16 -3"/>
    </g>
    <g fill="#ffd990">
      <path d="M86 169 l2 7 7 2 -7 2 -2 7 -2 -7 -7 -2 7 -2Z"/>
      <path d="M328 151 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2Z"/>
      <circle cx="131" cy="72" r="2.3"/><circle cx="286" cy="65" r="2"/><circle cx="305" cy="224" r="2.5"/>
    </g>`;
}

function art06(p) {
  const bird =
    `<g filter="url(#dropShadow)">
      <path d="M125 147 C104 128 94 108 113 105 C137 103 167 121 183 139Z" fill="url(#birdWing)" stroke="${INK}" stroke-width="3.5"/>
      <path d="M155 155 C124 163 104 152 105 139 C120 133 147 137 167 143Z" fill="#4e7a7d" stroke="${INK}" stroke-width="3"/>
      <path d="M185 160 C226 185 272 185 305 170 C288 193 248 207 212 186Z" fill="#36595d" stroke="${INK}" stroke-width="3.5"/>
      <path d="M228 172 L275 178 M235 181 L284 174 M222 184 L259 194" stroke="#b8cbc1" stroke-width="1.5" opacity=".6"/>
      <path d="M114 154 C127 119 170 107 210 124 C243 137 255 166 237 188 C218 211 164 211 133 187 C118 176 110 164 114 154Z" fill="url(#birdBody)" stroke="${INK}" stroke-width="4"/>
      <path d="M128 161 C155 155 197 166 228 185 C200 203 155 200 132 180Z" fill="#ead6a6" opacity=".8"/>
      <circle cx="207" cy="116" r="37" fill="url(#birdBody)" stroke="${INK}" stroke-width="4"/>
      <path d="M188 98 C196 80 217 77 232 88" fill="none" stroke="#c0e0d8" stroke-width="6" stroke-linecap="round" opacity=".65"/>
      <circle cx="221" cy="109" r="10" fill="#f6e6bd" stroke="${INK}" stroke-width="2.5"/>
      <circle cx="218" cy="109" r="4.2" fill="${INK}"/><circle cx="216" cy="107" r="1.4" fill="#fff"/>
      <path d="M171 119 L223 120 L208 131 L186 132Z" fill="#e7a64e" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
      <path d="M162 117 L180 122 L167 128Z" fill="#c87c31" stroke="${INK}" stroke-width="2.6"/>
      <path d="M132 140 C150 131 174 132 194 146 M138 151 C157 144 175 145 189 154" fill="none" stroke="#2b4a4e" stroke-width="2" opacity=".7"/>
    </g>
    <g transform="translate(83 120) rotate(-14)">
      <rect x="-10" y="-26" width="20" height="52" rx="7" fill="none" stroke="#edc882" stroke-width="5.5"/>
      <rect x="-10" y="-26" width="20" height="22" rx="9" fill="#edc882"/><rect x="-10" y="5" width="20" height="21" rx="9" fill="#edc882"/>
      <circle cx="19" cy="0" r="11" fill="#f3d394" stroke="${INK}" stroke-width="2.5"/>
      <path d="M20 0 l9 -5 M20 2 l10 2" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
    </g>
    <g transform="rotate(5 322 150)" filter="url(#dropShadow)">
      <path d="M267 89 L378 97 L373 236 L267 243Z" fill="url(#clockWood)" stroke="${INK}" stroke-width="4"/>
      <path d="M254 93 L323 47 L388 98 L371 112 L322 73 L272 108Z" fill="#472b1d" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M289 105 L356 109 L353 142 L287 139Z" fill="#e9d4a4" stroke="${INK}" stroke-width="3"/>
      ${clockTicks(322, 123, 13, 8, 8, INK, 1.8, 0.7)}
      <path d="M322 123 L332 114 M322 123 L315 131" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M297 169 Q322 145 348 169 L346 211 Q321 226 297 211Z" fill="#2a1a12" stroke="${INK}" stroke-width="3.2"/>
      <path d="M307 165 Q322 154 338 166 L336 200 Q321 209 307 198Z" fill="#d39d4f" opacity=".35"/>
      <path d="M283 223 Q322 243 359 222" fill="none" stroke="#e6c17e" stroke-width="2" opacity=".6"/>
      <path d="M322 239 V264" stroke="#d8ad6c" stroke-width="2.5"/><circle cx="322" cy="269" r="9" fill="url(#brassGrad)" stroke="${INK}" stroke-width="2.5"/>
      <circle cx="350" cy="249" r="7" fill="url(#brassGrad)" stroke="${INK}" stroke-width="2.5"/>
    </g>
    <g fill="#eed38d" opacity=".8">
      <path d="M282 121 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2Z"/>
      <circle cx="281" cy="157" r="2"/><circle cx="100" cy="188" r="2.2"/><circle cx="119" cy="69" r="1.8"/>
    </g>
    <path d="M301 202 Q323 190 345 202" fill="none" stroke="#eed38d" stroke-width="2" stroke-dasharray="2 6" opacity=".55"/>`;
  return `${backdrop(p, { sunX: 312, sunY: 112, sunR: 76, gearX: 93, gearY: 95, gearR: 82, floor: 252, sunOpacity: 0.18 })}
    ${bird}`;
}

function art07(p) {
  return `${backdrop(p, { sunX: 92, sunY: 92, sunR: 80, gearX: 342, gearY: 100, gearR: 96, floor: 252, sunOpacity: 0.2 })}
    ${gear(69, 190, 42, 12, 'none', p.glow, 2.5, 0.35, 13)}
    ${gear(340, 94, 55, 14, 'url(#brassGrad)', INK, 3.2, 0.95, 12)}
    <g filter="url(#dropShadow)">
      <path d="M99 270 C98 218 128 183 178 169 L242 169 C293 185 317 219 316 270Z" fill="url(#coatGrad)" stroke="${INK}" stroke-width="4"/>
      <path d="M173 171 L207 229 L243 171 L260 270 L157 270Z" fill="#5d3f2b" stroke="${INK}" stroke-width="2.5"/>
      <path d="M207 228 L205 270" stroke="#d1a463" stroke-width="3" opacity=".75"/>
      <path d="M171 177 L135 222 L158 265 M242 177 L280 216 L263 256" fill="none" stroke="${INK}" stroke-width="2.5" opacity=".65"/>
      <path d="M156 122 C156 85 185 63 214 63 C252 63 273 95 271 132 C268 151 257 160 242 165 L178 165 C164 155 155 142 156 122Z" fill="url(#skinGrad)" stroke="${INK}" stroke-width="3.8"/>
      <path d="M150 113 C146 86 168 61 207 50 C243 47 279 64 282 100 C256 101 229 94 201 100 C181 104 166 112 150 122Z" fill="#3d2c22" stroke="${INK}" stroke-width="3.8"/>
      <path d="M146 108 Q211 86 284 98 Q274 113 248 110 Q208 103 151 119Z" fill="#564033" stroke="${INK}" stroke-width="3.4"/>
      <path d="M164 125 Q177 116 190 125 M213 123 Q226 115 240 122" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M160 110 Q177 106 188 111 M213 109 Q228 105 242 109" fill="none" stroke="#d7d2c5" stroke-width="3.5" stroke-linecap="round" opacity=".75"/>
      <path d="M193 128 Q203 142 214 128" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>
      <circle cx="199" cy="148" r="16" fill="#ebc69a" stroke="${INK}" stroke-width="2.8"/>
      <path d="M181 151 Q201 139 222 152 Q213 166 199 165 Q187 163 181 151Z" fill="#49342a" stroke="${INK}" stroke-width="2.8"/>
      <path d="M160 141 Q158 155 168 164 M252 137 Q253 151 246 160" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round" opacity=".7"/>
      <g>
        <circle cx="235" cy="123" r="19" fill="none" stroke="url(#brassGrad)" stroke-width="5"/>
        <path d="M249 136 Q275 154 285 189" fill="none" stroke="#e1b977" stroke-width="2" stroke-dasharray="2 5"/>
        <circle cx="235" cy="123" r="12" fill="#d8edf0" opacity=".2" stroke="#c5e4df" stroke-width="1.2"/>
      </g>
      <path d="M270 155 Q278 146 287 152 L323 91" fill="none" stroke="#a6b5b7" stroke-width="9" stroke-linecap="round"/>
      <path d="M270 155 Q278 146 287 152 L323 91" fill="none" stroke="#e8ece7" stroke-width="2.2" stroke-linecap="round" opacity=".7"/>
      <circle cx="283" cy="156" r="15" fill="url(#skinGrad)" stroke="${INK}" stroke-width="3"/>
      <path d="M275 148 Q283 143 291 148 M274 155 Q284 151 294 156" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
      <path d="M119 241 Q138 220 163 228" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
      <circle cx="132" cy="232" r="13" fill="url(#skinGrad)" stroke="${INK}" stroke-width="2.8"/>
    </g>
    <g transform="translate(333 80) rotate(-28)">
      <path d="M-9 -44 L9 -44 L6 43 L-6 43Z" fill="#aab7b9" stroke="${INK}" stroke-width="2.6"/>
      <path d="M-18 -44 Q0 -62 18 -44 L10 -44 L0 -50 L-10 -44Z" fill="#cfdbdc" stroke="${INK}" stroke-width="2.3"/>
    </g>
    <g fill="#f0d79b" opacity=".8">
      <circle cx="104" cy="147" r="2.2"/><circle cx="298" cy="204" r="2"/><circle cx="357" cy="164" r="1.8"/>
      <path d="M84 55 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2Z"/>
    </g>`;
}

function art08(p) {
  return `${backdrop(p, { sunX: 206, sunY: 125, sunR: 112, gearX: 350, gearY: 82, gearR: 76, floor: 253, sunOpacity: 0.2 })}
    <g filter="url(#dropShadow)">
      <path d="M173 202 L166 251 L193 251 L201 208 M230 202 L237 251 L264 251 L254 208" fill="url(#steelGrad)" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M159 246 Q178 237 196 246 L198 259 L159 259Z M232 246 Q251 237 270 246 L272 259 L231 259Z" fill="#3c4b55" stroke="${INK}" stroke-width="3.2"/>
      <path d="M187 203 L270 203 L261 271 L195 271Z" fill="#2e3b44" stroke="${INK}" stroke-width="3.5"/>
      <path d="M162 127 Q205 111 251 128 L259 187 Q231 209 207 209 Q179 207 153 187Z" fill="url(#steelGrad)" stroke="${INK}" stroke-width="4"/>
      <path d="M207 127 V204" stroke="${INK}" stroke-width="2.5" opacity=".65"/>
      <path d="M170 146 Q207 156 247 146 M163 175 Q207 188 253 175" fill="none" stroke="#30414c" stroke-width="3.2"/>
      <circle cx="163" cy="133" r="28" fill="url(#steelGrad)" stroke="${INK}" stroke-width="4"/>
      <circle cx="252" cy="133" r="28" fill="url(#steelGrad)" stroke="${INK}" stroke-width="4"/>
      <path d="M141 126 Q160 107 180 117 M235 117 Q255 107 276 126" fill="none" stroke="#e0bb7d" stroke-width="2.5" opacity=".7"/>
      <path d="M170 87 Q206 45 242 87 L246 119 Q218 133 206 145 Q194 133 166 119Z" fill="url(#steelGrad)" stroke="${INK}" stroke-width="4"/>
      <path d="M167 96 Q207 73 245 96" fill="none" stroke="#e3c284" stroke-width="3.2"/>
      <path d="M178 112 Q206 99 235 111 L233 123 Q207 127 181 124Z" fill="#15232b" stroke="${INK}" stroke-width="2.5"/>
      <path d="M190 114 l6 -1 1 6 -6 1Z M215 113 l6 -1 1 7 -6 1Z" fill="#ffd98e"/>
      <path d="M206 69 L199 54 L206 45 L214 54Z" fill="#d09a4c" stroke="${INK}" stroke-width="2.2"/>
      <circle cx="183" cy="94" r="3" fill="#d8b16f" opacity=".75"/><circle cx="229" cy="94" r="3" fill="#d8b16f" opacity=".75"/>
      <path d="M164 201 H250 L247 217 H168Z" fill="#b3864a" stroke="${INK}" stroke-width="3"/>
      <rect x="195" y="206" width="25" height="18" rx="4" fill="url(#brassGrad)" stroke="${INK}" stroke-width="2.5"/>
      <circle cx="207" cy="215" r="5" fill="#344855" stroke="${INK}" stroke-width="1.8"/>
    </g>
    <g filter="url(#dropShadow)">
      <circle cx="112" cy="172" r="56" fill="url(#steelGrad)" stroke="${INK}" stroke-width="4.5"/>
      <circle cx="112" cy="172" r="46" fill="#2e3e48" stroke="#d5b06f" stroke-width="3"/>
      <circle cx="112" cy="172" r="34" fill="none" stroke="#c7d3d5" stroke-width="1.5" opacity=".6"/>
      ${gear(112, 172, 24, 10, 'none', '#dfbe82', 3, 0.95, 7)}
      <path d="M92 171 L132 171 M119 158 L132 171 L119 184" fill="none" stroke="#f3dbab" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
    <g filter="url(#dropShadow)">
      <path d="M302 64 L318 268" stroke="#2c241d" stroke-width="8" stroke-linecap="round"/>
      <path d="M302 64 L318 268" stroke="#d4aa6d" stroke-width="2" stroke-linecap="round" opacity=".65"/>
      <path d="M300 76 Q340 69 365 84 Q342 100 305 98Z" fill="url(#steelGrad)" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
      <path d="M300 98 Q330 113 352 103 Q336 130 301 113Z" fill="#3a4b57" stroke="${INK}" stroke-width="2.6"/>
      <path d="M298 65 L298 39 L321 65Z" fill="url(#brassGrad)" stroke="${INK}" stroke-width="2.5"/>
      <path d="M302 130 C320 131 329 148 329 165 C329 186 319 199 303 199 C286 199 276 186 276 165 C276 148 286 131 302 130Z" fill="url(#brassGrad)" stroke="${INK}" stroke-width="3.5"/>
      <circle cx="302" cy="164" r="5" fill="${INK}"/>
    </g>
    <g fill="#e9d196" opacity=".8">
      <circle cx="69" cy="97" r="2.2"/><circle cx="343" cy="192" r="2"/><circle cx="76" cy="240" r="1.8"/>
      <path d="M75 51 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2Z"/>
    </g>`;
}

function art09(p) {
  return `${backdrop(p, { sunX: 206, sunY: 118, sunR: 108, gearX: 348, gearY: 90, gearR: 74, floor: 252, sunOpacity: 0.25 })}
    <circle cx="205" cy="151" r="102" fill="url(#chestGlow)" opacity=".9"/>
    <g filter="url(#dropShadow)">
      <path d="M118 191 Q206 175 294 190 L292 247 Q206 266 119 248Z" fill="url(#chestWood)" stroke="${INK}" stroke-width="4"/>
      <path d="M133 201 H282 M134 232 Q207 247 281 232" fill="none" stroke="#c3975b" stroke-width="2.4" opacity=".7"/>
      <path d="M139 190 L130 155 L282 148 L278 189Z" fill="#2d241b" stroke="${INK}" stroke-width="3.5"/>
      <path d="M152 153 Q210 93 275 146 L286 185 Q208 172 133 190Z" fill="url(#chestLid)" stroke="${INK}" stroke-width="4"/>
      <path d="M158 155 Q210 106 267 151" fill="none" stroke="#e2bd7d" stroke-width="3" opacity=".65"/>
      <path d="M155 172 Q208 140 269 170" fill="none" stroke="#e9c57f" stroke-width="12" opacity=".22"/>
      <rect x="188" y="196" width="36" height="37" rx="6" fill="url(#brassGrad)" stroke="${INK}" stroke-width="3"/>
      ${gear(206, 214, 13, 9, '#49321c', '#f0d18d', 2, 1, 5)}
      <circle cx="206" cy="214" r="3.2" fill="#e4ba75"/>
      <path d="M124 190 L118 207 M290 190 L296 206" stroke="#b58c54" stroke-width="5" stroke-linecap="round"/>
      <path d="M154 211 L153 244 M258 211 L258 243" stroke="#e2bc7c" stroke-width="2.2" opacity=".75"/>
    </g>
    <g filter="url(#dropShadow)">
      <g transform="rotate(-18 118 72)"><path d="M85 30 Q118 21 151 31 L148 123 Q115 134 82 122Z" fill="url(#paperCream)" stroke="${INK}" stroke-width="2.6"/><path d="M103 53 H132 M116 76 H135" stroke="#b39466" stroke-width="2.2" opacity=".65"/></g>
      <g transform="rotate(14 298 89)"><path d="M265 42 Q299 33 331 45 L324 132 Q293 145 260 132Z" fill="url(#paperCream)" stroke="${INK}" stroke-width="2.6"/><path d="M281 70 H312 M278 86 H309" stroke="#b39466" stroke-width="2.2" opacity=".6"/></g>
      <g transform="rotate(-4 206 58)"><path d="M169 21 Q205 10 244 25 L238 113 Q200 127 164 110Z" fill="#f2e3c3" stroke="${INK}" stroke-width="2.7"/><path d="M185 86 H223" stroke="#b08b5b" stroke-width="4.5" stroke-linecap="round"/></g>
    </g>
    <g fill="#ffe39b" opacity=".9">
      <circle cx="157" cy="119" r="2.4"/><circle cx="247" cy="120" r="2"/><circle cx="258" cy="62" r="1.7"/>
      <circle cx="104" cy="130" r="1.8"/><path d="M144 42 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2Z"/>
      <circle cx="306" cy="143" r="2.2"/>
    </g>
    ${gear(86, 189, 19, 9, 'url(#brassGrad)', INK, 2.5, 0.8, 6)}
    ${gear(330, 194, 16, 9, 'url(#brassGrad)', INK, 2.3, 0.8, 2)}`;
}

function art10(p) {
  return `${backdrop(p, { sunX: 202, sunY: 135, sunR: 108, gearX: 340, gearY: 84, gearR: 74, floor: 257, sunOpacity: 0.22 })}
    <g filter="url(#dropShadow)">
      <path d="M174 222 L166 267 L190 267 L198 226 M232 226 L238 267 L261 267 L252 222" fill="url(#brassGrad)" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="M193 263 H240 V274 H193Z" fill="#3b2a1d" stroke="${INK}" stroke-width="3"/>
      <path d="M129 224 Q178 238 231 227 Q274 214 308 230" fill="none" stroke="#3c2a1c" stroke-width="7" stroke-linecap="round"/>
      <circle cx="142" cy="224" r="17" fill="url(#brassGrad)" stroke="${INK}" stroke-width="3"/>
      <circle cx="293" cy="226" r="17" fill="url(#brassGrad)" stroke="${INK}" stroke-width="3"/>
      ${gear(205, 132, 94, 22, 'url(#brassGrad)', INK, 4, 1, 5)}
      <circle cx="205" cy="132" r="81" fill="#7b4630" stroke="${INK}" stroke-width="4"/>
      ${clockFace(205, 132, 71, 142, 264, '#f3dcab')}
      <text x="205" y="183" text-anchor="middle" font-family="Baskerville, Georgia, serif" font-weight="700" font-size="15" fill="#7a4530" letter-spacing="2">4:44</text>
      <path d="M205 31 V17 L188 24 L205 31 L222 24Z" fill="url(#brassGrad)" stroke="${INK}" stroke-width="2.5"/>
      <path d="M140 71 Q125 54 122 34 M190 39 Q177 30 166 31 M216 39 Q232 30 244 31 M270 72 Q293 57 301 36" fill="none" stroke="#e5c38a" stroke-width="3" stroke-linecap="round" opacity=".7"/>
    </g>
    <g transform="translate(273 126) rotate(27)">
      <path d="M0 -43 Q19 -27 8 -5 L-2 11 L-6 1 Q-17 -20 0 -43Z" fill="#ffcf72" opacity=".8"/>
      <path d="M0 -24 Q10 -14 5 0 L0 6 Q-8 -8 0 -24Z" fill="#fff0b1"/>
    </g>
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M264 60 L277 51 L286 63 L278 75 L263 70 Z" fill="#ffdf91" stroke="${INK}" stroke-width="2.2"/>
      <path d="M266 68 L240 49 M270 73 L236 69 M278 82 L254 106 M290 113 L267 126 M302 151 L280 153 M307 177 L284 176" stroke="#ffe6a1" stroke-width="3.2"/>
      <path d="M263 62 L244 56 M283 68 L301 49 M293 119 L310 105" stroke="#f39a4a" stroke-width="2"/>
    </g>
    <g fill="#ffe3a0">
      <path d="M301 182 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3Z"/>
      <circle cx="254" cy="20" r="2.5"/><circle cx="316" cy="126" r="2.2"/><circle cx="127" cy="172" r="2"/><circle cx="99" cy="94" r="1.8"/>
      <path d="M105 124 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2Z"/>
    </g>
    <path d="M163 87 Q158 76 169 71 M250 57 Q262 62 255 74" fill="none" stroke="#ffe1a0" stroke-width="2.4" stroke-linecap="round" opacity=".5"/>`;
}

function art11(p) {
  const toe = (x, y, r = 5.2) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#d9a55e" stroke="${INK}" stroke-width="2.3"/>`;
  return `${backdrop(p, { sunX: 210, sunY: 115, sunR: 100, gearX: 347, gearY: 86, gearR: 64, floor: 256, sunOpacity: 0.38 })}
    <circle cx="210" cy="118" r="89" fill="url(#sunGrad)" opacity=".95"/>
    ${rays(210, 118, 104, 131, 20, p.glow, 3, 0.55)}
    ${clockTicks(210, 118, 82, 90, 24, '#6c4b23', 2.2, 0.45)}
    <path d="M124 211 Q206 230 302 206 L318 271 Q209 288 110 269Z" fill="url(#sundialGrad)" stroke="${INK}" stroke-width="3.8"/>
    <path d="M135 227 Q212 242 298 221 M141 247 Q212 261 292 242" fill="none" stroke="#6d4d27" stroke-width="2" opacity=".5"/>
    <text x="160" y="263" text-anchor="middle" font-family="Baskerville, Georgia, serif" font-weight="700" font-size="23" fill="#4c341d" opacity=".8">XII</text>
    <text x="255" y="253" text-anchor="middle" font-family="Baskerville, Georgia, serif" font-weight="700" font-size="20" fill="#4c341d" opacity=".65">IV</text>
    <g filter="url(#dropShadow)">
      ${toe(147, 211, 7)}${toe(154, 221, 6)}${toe(137, 221, 6)}${toe(145, 227, 5)}
      ${toe(229, 212, 7)}${toe(237, 222, 6)}${toe(221, 220, 5)}
      ${toe(264, 158, 6)}${toe(274, 165, 5)}${toe(258, 170, 5)}
      ${toe(225, 147, 5)}${toe(235, 141, 5)}
      <path d="M127 182 C96 194 76 213 90 239 C101 257 134 264 148 246 C160 230 142 214 128 226 C116 237 132 250 143 239" fill="none" stroke="${INK}" stroke-width="14" stroke-linecap="round"/>
      <path d="M127 182 C96 194 76 213 90 239 C101 257 134 264 148 246 C160 230 142 214 128 226 C116 237 132 250 143 239" fill="none" stroke="#c38a47" stroke-width="8" stroke-linecap="round"/>
      <path d="M165 191 C163 155 187 134 220 132 C244 132 268 144 280 162 C270 189 245 207 214 212 C190 214 171 207 165 191Z" fill="url(#geckoGrad)" stroke="${INK}" stroke-width="4"/>
      <path d="M183 176 C206 173 232 164 254 151 C258 181 229 205 204 207Z" fill="#f0cf9e" opacity=".65"/>
      <circle cx="286" cy="153" r="30" fill="url(#geckoGrad)" stroke="${INK}" stroke-width="4"/>
      <path d="M272 123 Q286 108 301 125 Q294 113 282 116" fill="#c18442" stroke="${INK}" stroke-width="3"/>
      <circle cx="296" cy="146" r="13" fill="#f5e5bb" stroke="${INK}" stroke-width="2.8"/>
      <ellipse cx="299" cy="146" rx="4.2" ry="8" fill="${INK}"/>
      <circle cx="297" cy="142" r="2" fill="#fff"/>
      <path d="M286 168 Q298 180 310 165" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>
      <circle cx="269" cy="172" r="2.2" fill="${INK}" opacity=".5"/>
      ${[ [190,152],[205,143],[224,146],[240,155],[213,168],[231,171],[196,182],[220,188] ].map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${i%2?4.2:5.2}" fill="#8c5227" opacity=".65"/>`).join('')}
      <path d="M174 183 Q163 195 161 211 M236 181 Q246 195 248 209 M262 164 L276 153 M216 143 L227 153" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
    </g>
    <g fill="#fff0bd" opacity=".86">
      <path d="M85 82 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2Z"/>
      <circle cx="331" cy="156" r="2.5"/><circle cx="109" cy="151" r="2"/><circle cx="287" cy="49" r="1.8"/>
    </g>`;
}

function art12(p) {
  return `${backdrop(p, { sunX: 96, sunY: 100, sunR: 74, gearX: 347, gearY: 93, gearR: 70, floor: 242, sunOpacity: 0.24 })}
    <g fill="none" stroke="#b7d4c4" stroke-width="2.5" opacity=".35" stroke-linecap="round">
      <path d="M28 114 Q74 97 114 115 T196 114"/><path d="M260 96 Q305 80 351 99 T404 92"/>
      <path d="M58 153 Q96 138 135 154 T216 151"/><path d="M292 141 Q337 126 391 144"/>
    </g>
    <g filter="url(#dropShadow)">
      <path d="M282 213 C329 203 382 215 388 238 C359 251 311 247 281 235Z" fill="url(#beaverTail)" stroke="${INK}" stroke-width="4"/>
      <path d="M302 217 L366 234 M308 230 L375 235 M333 212 L351 242" fill="none" stroke="#5b3a22" stroke-width="2" opacity=".55"/>
      <path d="M124 258 C115 214 141 183 183 174 C238 161 276 188 282 231 C286 257 268 276 237 278 L161 278 C139 276 127 270 124 258Z" fill="url(#beaverFur)" stroke="${INK}" stroke-width="4"/>
      <ellipse cx="198" cy="242" rx="49" ry="37" fill="#dfbc83" opacity=".9"/>
      <path d="M158 143 C155 108 181 86 213 87 C246 88 267 113 263 146 C259 170 240 180 212 181 C182 180 161 168 158 143Z" fill="url(#beaverFur)" stroke="${INK}" stroke-width="4"/>
      <circle cx="166" cy="105" r="15" fill="url(#beaverFur)" stroke="${INK}" stroke-width="3.5"/>
      <circle cx="252" cy="102" r="15" fill="url(#beaverFur)" stroke="${INK}" stroke-width="3.5"/>
      <circle cx="166" cy="105" r="7" fill="#8d5e39" opacity=".75"/><circle cx="252" cy="102" r="7" fill="#8d5e39" opacity=".75"/>
      <circle cx="190" cy="130" r="4.2" fill="${INK}"/><circle cx="231" cy="129" r="4.2" fill="${INK}"/>
      <circle cx="189" cy="128" r="1.4" fill="#fff"/><circle cx="230" cy="127" r="1.4" fill="#fff"/>
      <path d="M199 142 Q211 149 222 142 Q219 159 211 164 Q202 159 199 142Z" fill="#6a422a" stroke="${INK}" stroke-width="2.8"/>
      <rect x="204" y="155" width="7" height="15" rx="2" fill="#f8f0d5" stroke="${INK}" stroke-width="1.8"/>
      <rect x="212" y="155" width="7" height="15" rx="2" fill="#f8f0d5" stroke="${INK}" stroke-width="1.8"/>
      <path d="M205 171 Q211 176 218 171" fill="none" stroke="${INK}" stroke-width="2.3" stroke-linecap="round"/>
      <path d="M181 144 L162 140 M180 151 L161 155 M240 144 L260 139 M241 151 L260 155" stroke="${INK}" stroke-width="1.8" stroke-linecap="round" opacity=".65"/>
      <path d="M185 188 Q178 206 174 223 M241 187 Q251 205 259 222" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" opacity=".65"/>
    </g>
    <g filter="url(#dropShadow)">
      <path d="M178 240 Q165 230 179 223 Q190 218 199 233 L193 261 Q179 264 178 252Z" fill="url(#beaverFur)" stroke="${INK}" stroke-width="3"/>
      <path d="M253 247 Q270 240 275 254 Q277 265 260 264 L241 256Z" fill="url(#beaverFur)" stroke="${INK}" stroke-width="3"/>
      <g>
        <path d="M291 173 Q332 169 343 211 Q346 251 310 261 Q276 264 263 233 Q257 200 291 173Z" fill="url(#teapotGrad)" stroke="${INK}" stroke-width="4"/>
        <ellipse cx="303" cy="216" rx="29" ry="30" fill="#4d8a88" stroke="${INK}" stroke-width="2" opacity=".45"/>
        <path d="M335 193 Q372 195 373 164 L359 159 Q357 178 330 175Z" fill="url(#teapotGrad)" stroke="${INK}" stroke-width="3.5"/>
        <path d="M268 196 C243 187 240 220 265 235" fill="none" stroke="#366b6d" stroke-width="11" stroke-linecap="round"/>
        <path d="M268 196 C243 187 240 220 265 235" fill="none" stroke="#a6c9bb" stroke-width="2" stroke-linecap="round" opacity=".65"/>
        <path d="M281 180 Q299 161 321 176 Q306 185 283 190Z" fill="#7fb2a8" stroke="${INK}" stroke-width="3"/>
        <ellipse cx="302" cy="169" rx="12" ry="7" fill="url(#brassGrad)" stroke="${INK}" stroke-width="2.6"/>
        <circle cx="302" cy="158" r="5.2" fill="url(#brassGrad)" stroke="${INK}" stroke-width="2.2"/>
        <path d="M286 208 Q299 201 314 208" fill="none" stroke="#dbe7c3" stroke-width="2.5" opacity=".55"/>
      </g>
    </g>
    <g fill="none" stroke="#e8e4c5" stroke-width="3.4" stroke-linecap="round" opacity=".7">
      <path d="M361 143 C347 126 370 110 360 93 C352 80 368 69 378 58"/>
      <path d="M337 121 C327 106 343 94 335 80"/>
    </g>
    <g fill="#f3dc9f" opacity=".8">
      <circle cx="86" cy="146" r="2.2"/><circle cx="133" cy="68" r="1.8"/><circle cx="339" cy="54" r="2"/>
      <path d="M116 111 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2Z"/>
    </g>`;
}

function art13(p) {
  return `${backdrop(p, { sunX: 225, sunY: 150, sunR: 105, gearX: 341, gearY: 84, gearR: 68, floor: 251, sunOpacity: 0.22 })}
    ${gear(236, 155, 101, 22, 'none', '#db8d58', 4.5, 0.6, 7)}
    <circle cx="236" cy="155" r="88" fill="none" stroke="#e3c185" stroke-width="1.6" stroke-dasharray="3 10" opacity=".6"/>
    ${clockTicks(236, 155, 82, 91, 24, '#f3ce8c', 2, 0.42)}
    <g filter="url(#dropShadow)">
      <path d="M152 162 C106 159 76 184 90 220 C103 249 142 257 168 242 C192 228 203 202 195 177Z" fill="none" stroke="#160f12" stroke-width="19" stroke-linecap="round"/>
      <path d="M175 251 C157 235 143 210 150 174 C154 142 178 117 211 111 C245 106 270 130 275 161 C287 170 290 185 285 204 C282 222 267 234 256 242 L259 258 L147 258Z" fill="#1b1315" stroke="#0f0a0c" stroke-width="4"/>
      <path d="M160 249 C155 208 169 160 208 143 C245 127 271 152 270 185 C260 200 250 222 249 253Z" fill="#2a1c20"/>
      <path d="M165 116 L161 67 L195 94 Q216 82 238 95 L272 67 L270 118 Q290 137 286 167 Q255 192 210 178 Q173 176 156 152 Q155 132 165 116Z" fill="#1a1214" stroke="#0d090b" stroke-width="4" stroke-linejoin="round"/>
      <path d="M180 95 L177 80 L189 94 M249 95 L260 80 L257 101" fill="#cf6d4e" opacity=".7"/>
      <ellipse cx="194" cy="135" rx="16" ry="12" fill="#f7c85e" transform="rotate(-8 194 135)"/>
      <ellipse cx="243" cy="134" rx="16" ry="12" fill="#f7c85e" transform="rotate(8 243 134)"/>
      <ellipse cx="195" cy="135" rx="4.5" ry="11" fill="#1c1115" transform="rotate(-8 195 135)"/>
      <ellipse cx="242" cy="135" rx="4.5" ry="11" fill="#1c1115" transform="rotate(8 242 135)"/>
      <path d="M212 151 L220 155 L212 159Z" fill="#d97666"/>
      <path d="M210 165 Q217 171 225 165 M218 161 L218 165" fill="none" stroke="#dfb49d" stroke-width="2" stroke-linecap="round" opacity=".8"/>
      <path d="M168 151 L144 147 M168 158 L142 162 M262 151 L287 145 M263 158 L290 162" stroke="#e4c9ae" stroke-width="1.7" stroke-linecap="round" opacity=".7"/>
      <path d="M166 247 Q148 234 158 218 Q172 205 188 217 Q202 231 190 250Z" fill="#1b1315"/>
      <path d="M233 247 Q228 231 243 220 Q258 210 268 225 Q280 244 259 254Z" fill="#1b1315"/>
      <path d="M163 243 L172 238 M181 244 L174 238 M241 244 L250 237 M260 246 L251 238" stroke="#594044" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M177 169 Q215 193 264 166" fill="none" stroke="#d4a65c" stroke-width="6" opacity=".8"/>
      <circle cx="218" cy="185" r="10" fill="url(#brassGrad)" stroke="#0d090b" stroke-width="2.6"/>
      ${gear(218, 185, 5, 8, '#6e462e', '#f2d18f', 1.2, 1, 5)}
    </g>
    <g>
      <path d="M160 218 C136 203 119 178 128 153 C146 158 164 178 172 197" fill="none" stroke="#1a1114" stroke-width="15" stroke-linecap="round"/>
      <path d="M128 155 C108 198 126 243 164 263" fill="none" stroke="#1a1114" stroke-width="14" stroke-linecap="round"/>
      <path d="M125 152 C91 147 79 110 98 74 C119 63 137 83 129 107 C120 126 110 136 125 152Z" fill="url(#flameGrad)" stroke="#3b1b13" stroke-width="2.5"/>
      <path d="M116 133 C98 119 102 95 112 84 C124 95 126 112 116 133Z" fill="#ffe389"/>
      <path d="M92 52 C76 43 78 30 88 22 C93 32 105 35 92 52Z" fill="#ffcb6e"/>
      <path d="M140 43 C139 27 154 18 164 25 C157 36 156 43 140 43Z" fill="#f4a252"/>
      <circle cx="67" cy="80" r="2.5" fill="#ffd67f"/><circle cx="142" cy="88" r="2" fill="#ffd67f"/><circle cx="74" cy="135" r="1.8" fill="#ffd67f"/><circle cx="156" cy="19" r="2" fill="#ffd67f"/>
    </g>
    <g fill="#f6d896" opacity=".75">
      <path d="M331 128 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2Z"/>
      <circle cx="108" cy="173" r="2"/><circle cx="325" cy="218" r="2.2"/>
    </g>`;
}

function art14(p) {
  return `${backdrop(p, { sunX: 211, sunY: 120, sunR: 101, gearX: 343, gearY: 85, gearR: 71, floor: 250, sunOpacity: 0.32 })}
    <path d="M198 63 L212 45 L226 63 M195 46 L212 20 L229 46" fill="none" stroke="#d3ede0" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" opacity=".5"/>
    <path d="M30 241 C100 213 146 260 207 243 C263 228 300 247 388 232" fill="none" stroke="#6e4c2e" stroke-width="12" stroke-linecap="round"/>
    <path d="M31 236 C102 209 149 254 207 238 C264 223 301 241 388 228" fill="none" stroke="#d3aa69" stroke-width="2" stroke-linecap="round" opacity=".55"/>
    <path d="M323 228 Q347 207 380 214" fill="none" stroke="#6e4c2e" stroke-width="6" stroke-linecap="round"/>
    ${gear(292, 224, 27, 12, 'url(#brassGrad)', INK, 3, 1, 5)}
    <g filter="url(#dropShadow)">
      <path d="M123 213 C97 185 83 148 93 113 C102 94 117 96 127 115 C141 145 142 172 158 196Z" fill="url(#wingGrad)" stroke="${INK}" stroke-width="3.8"/>
      <path d="M114 187 C101 158 102 129 111 111 M131 194 C119 166 122 141 127 125" fill="none" stroke="#9ed9d1" stroke-width="2" opacity=".6" stroke-linecap="round"/>
      <path d="M167 202 C137 209 113 235 123 252 C152 255 188 234 202 210Z" fill="url(#wingGrad)" stroke="${INK}" stroke-width="3.8"/>
      <path d="M152 196 C201 168 236 178 270 206 C246 228 194 232 157 215Z" fill="url(#birdBody14)" stroke="${INK}" stroke-width="4"/>
      <path d="M170 199 C207 189 240 198 255 210 C228 222 198 222 172 213Z" fill="#ebd9aa" opacity=".9"/>
      <path d="M154 176 C187 146 230 144 262 160 C278 171 272 193 247 202 C214 214 172 205 151 194Z" fill="url(#birdBody14)" stroke="${INK}" stroke-width="4"/>
      <path d="M221 121 C231 88 265 79 289 95 C312 111 310 143 291 158 C270 173 237 164 221 146 C213 136 215 129 221 121Z" fill="url(#birdBody14)" stroke="${INK}" stroke-width="4"/>
      <path d="M239 93 Q239 71 256 67 Q256 86 266 91" fill="#65b8bc" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
      <path d="M271 117 Q276 102 287 102" fill="none" stroke="#ccece2" stroke-width="3.5" stroke-linecap="round" opacity=".65"/>
      <circle cx="278" cy="124" r="11.5" fill="#f2e8c7" stroke="${INK}" stroke-width="2.7"/>
      <circle cx="281" cy="124" r="4.8" fill="${INK}"/><circle cx="279" cy="122" r="1.6" fill="#fff"/>
      <path d="M301 132 L334 143 L300 150Z" fill="#e8aa55" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
      <path d="M305 141 L330 143" stroke="${INK}" stroke-width="1.8" opacity=".6"/>
      <path d="M226 160 C206 176 174 188 137 188 C151 205 178 217 210 206 C232 197 243 180 226 160Z" fill="url(#wingGrad)" stroke="${INK}" stroke-width="3.8"/>
      <path d="M157 190 C180 193 203 188 222 178 M164 200 C185 201 203 197 218 190" fill="none" stroke="#a5ddd4" stroke-width="2" opacity=".6" stroke-linecap="round"/>
      ${gear(212, 178, 17, 12, 'url(#brassGrad)', INK, 2.4, 1, 8)}
    </g>
    <g fill="#eff7dc" opacity=".85">
      <circle cx="78" cy="202" r="2.3"/><circle cx="333" cy="181" r="2"/><circle cx="293" cy="56" r="2"/>
      <path d="M344 117 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2Z"/>
    </g>`;
}

function chainLink(x, y, angle) {
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angle.toFixed(1)})">
    <rect x="-17" y="-7" width="34" height="14" rx="7" fill="none" stroke="${INK}" stroke-width="7"/>
    <rect x="-17" y="-7" width="34" height="14" rx="7" fill="none" stroke="#d3ad69" stroke-width="3.4"/>
    <path d="M-11 -4 H7" stroke="#f2d69b" stroke-width="1.2" opacity=".65" stroke-linecap="round"/>
  </g>`;
}

function art15(p) {
  function qPoint(t) {
    const x = (1 - t) * (1 - t) * 42 + 2 * (1 - t) * t * 206 + t * t * 371;
    const y = (1 - t) * (1 - t) * 137 + 2 * (1 - t) * t * 12 + t * t * 139;
    return [x, y];
  }
  let chain = '';
  const linkCount = 13;
  for (let i = 0; i < linkCount; i++) {
    const t = (i + 0.5) / linkCount;
    const [x, y] = qPoint(t);
    const [x2, y2] = qPoint(Math.min(1, t + 0.01));
    const [x1, y1] = qPoint(Math.max(0, t - 0.01));
    chain += chainLink(x, y, (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI + (i % 2 ? 77 : 0));
  }
  return `${backdrop(p, { sunX: 302, sunY: 78, sunR: 60, gearX: 75, gearY: 111, gearR: 68, floor: 252, sunOpacity: 0.2 })}
    <g fill="none" stroke="#d0b884" stroke-width="2.5" opacity=".28">
      <path d="M0 223 Q54 210 106 223 T212 224 T320 222 T412 223"/>
      <path d="M0 243 Q47 231 98 243 T200 245 T310 241 T412 245"/>
      <path d="M0 263 Q62 249 121 264 T242 262 T358 263 T412 260"/>
    </g>
    <g filter="url(#dropShadow)">
      <path d="M94 197 L314 190 L334 198 L315 227 Q295 251 255 254 L160 256 Q118 247 94 197Z" fill="url(#hullGrad)" stroke="${INK}" stroke-width="4.2" stroke-linejoin="round"/>
      <path d="M111 203 Q203 215 317 195" fill="none" stroke="#e5c586" stroke-width="3.2" opacity=".8"/>
      <path d="M136 220 Q226 236 302 215" fill="none" stroke="#a17645" stroke-width="2" opacity=".55"/>
      <path d="M125 182 H302 L310 198 H118Z" fill="#6b4d31" stroke="${INK}" stroke-width="3.5"/>
      <path d="M146 181 V150 Q146 139 158 139 H268 Q280 139 280 151 V181" fill="#d5bd8e" stroke="${INK}" stroke-width="3.5"/>
      <path d="M160 150 H267 V176 H160Z" fill="#2e2520" stroke="#a9814d" stroke-width="2"/>
      <path d="M174 159 H192 V170 H174Z M202 159 H220 V170 H202Z M230 159 H248 V170 H230Z" fill="#ecc777" opacity=".85"/>
      <path d="M135 182 V115 H160 V182" fill="#3d2b20" stroke="${INK}" stroke-width="3.5"/>
      <path d="M128 113 H168 L162 97 H135Z" fill="#5d3c28" stroke="${INK}" stroke-width="3.2"/>
      <path d="M134 120 Q124 96 109 82 Q132 80 146 112" fill="none" stroke="#c6ab7a" stroke-width="3" stroke-linecap="round" opacity=".6"/>
      <path d="M280 181 V140 M292 147 Q316 153 305 168 Q319 176 303 190" fill="none" stroke="#c7a26a" stroke-width="4" stroke-linecap="round"/>
      <path d="M259 138 V97 H276 V138" fill="#3f2d22" stroke="${INK}" stroke-width="3.5"/>
      <path d="M254 97 H282 L279 83 H257Z" fill="#553a29" stroke="${INK}" stroke-width="3"/>
      <circle cx="267" cy="74" r="12" fill="#d9d0b8" opacity=".35"/>
      <circle cx="267" cy="63" r="7" fill="#d9d0b8" opacity=".25"/>
      ${gear(222, 198, 39, 18, 'url(#brassGrad)', INK, 4, 1, 7)}
      <circle cx="222" cy="198" r="25" fill="#4e3928" stroke="${INK}" stroke-width="2.5"/>
      <path d="M222 171 V225 M195 198 H249 M203 179 L241 217 M241 179 L203 217" stroke="#dbb472" stroke-width="4" stroke-linecap="round"/>
      <circle cx="222" cy="198" r="6" fill="url(#brassGrad)" stroke="${INK}" stroke-width="2.2"/>
      <path d="M105 199 L63 175" stroke="#6a4d34" stroke-width="6" stroke-linecap="round"/>
      <circle cx="63" cy="175" r="8" fill="none" stroke="#e2bd79" stroke-width="3"/>
      <path d="M83 235 Q206 263 328 231" fill="none" stroke="#e0be7d" stroke-width="2" opacity=".45" stroke-dasharray="4 8"/>
    </g>
    ${chain}
    <g fill="#efd69c" opacity=".8">
      <circle cx="101" cy="68" r="2.2"/><circle cx="341" cy="174" r="2"/><circle cx="76" cy="202" r="1.7"/>
      <path d="M353 73 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2Z"/>
    </g>`;
}

const ART_FUNCTIONS = {
  '01': art01, '02': art02, '03': art03, '04': art04, '05': art05,
  '06': art06, '07': art07, '08': art08, '09': art09, '10': art10,
  '11': art11, '12': art12, '13': art13, '14': art14, '15': art15,
};

/* ------------------------------------------------------------------ */
/* 卡面排版                                                              */
/* ------------------------------------------------------------------ */

function sharedDefs(pal) {
  return `<defs>
    <linearGradient id="paper" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f1e4ca"/><stop offset=".45" stop-color="#e8d8b7"/><stop offset="1" stop-color="#d0b890"/>
    </linearGradient>
    <linearGradient id="paperCream" x1="0" y1="0" x2=".9" y2="1">
      <stop offset="0" stop-color="#f8eed7"/><stop offset=".55" stop-color="#ead8b6"/><stop offset="1" stop-color="#ceb387"/>
    </linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f6dfab"/><stop offset=".42" stop-color="#ca9c5a"/><stop offset="1" stop-color="#7e572e"/>
    </linearGradient>
    <linearGradient id="brassGrad" x1="0" y1="0" x2=".8" y2="1">
      <stop offset="0" stop-color="#f1d393"/><stop offset=".38" stop-color="#c7984f"/><stop offset="1" stop-color="#7d562d"/>
    </linearGradient>
    <linearGradient id="ribbon" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#213a36"/><stop offset=".55" stop-color="#172a27"/><stop offset="1" stop-color="#101a18"/>
    </linearGradient>
    <linearGradient id="artBg" x1="0" y1="0" x2=".86" y2="1">
      <stop offset="0" stop-color="${pal.bg1}"/><stop offset="1" stop-color="${pal.bg2}"/>
    </linearGradient>
    <radialGradient id="halo" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="${pal.glow}" stop-opacity=".72"/><stop offset=".55" stop-color="${pal.glow}" stop-opacity=".2"/><stop offset="1" stop-color="${pal.glow}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="artVignette" cx=".5" cy=".45" r=".72">
      <stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/>
    </radialGradient>
    <filter id="dropShadow" x="-30%" y="-30%" width="160%" height="170%">
      <feDropShadow dx="0" dy="5" stdDeviation="5" flood-color="#0d0906" flood-opacity=".38"/>
    </filter>
    <filter id="blur20" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="18"/></filter>
    <pattern id="speckle" width="46" height="46" patternUnits="userSpaceOnUse">
      <circle cx="5" cy="8" r="1" fill="#5e432c" opacity=".2"/><circle cx="27" cy="16" r=".7" fill="#5e432c" opacity=".16"/>
      <circle cx="16" cy="35" r="1.1" fill="#fff7e7" opacity=".36"/><circle cx="39" cy="36" r=".8" fill="#5e432c" opacity=".16"/>
      <path d="M2 24 Q12 21 20 26 M28 4 Q35 6 41 3" fill="none" stroke="#6c4d32" stroke-width=".5" opacity=".14"/>
    </pattern>
    <clipPath id="artClip"><rect x="34" y="92" width="412" height="288" rx="16"/></clipPath>
    <!-- illustration-specific gradients -->
    <linearGradient id="rollGrad" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="#f7d47c"/><stop offset=".45" stop-color="#dda044"/><stop offset="1" stop-color="#97551e"/></linearGradient>
    <linearGradient id="butterGrad" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="#fff3a9"/><stop offset="1" stop-color="#e9b93e"/></linearGradient>
    <linearGradient id="counterWood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7d552f"/><stop offset="1" stop-color="#4a2e1d"/></linearGradient>
    <linearGradient id="leafGrad" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#a9d473"/><stop offset=".5" stop-color="#6ca24d"/><stop offset="1" stop-color="#3e6e3e"/></linearGradient>
    <linearGradient id="dewGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e8fff6"/><stop offset=".45" stop-color="#8dc9c0"/><stop offset="1" stop-color="#4c8f8b"/></linearGradient>
    <linearGradient id="birdBody" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#b6d8ca"/><stop offset=".5" stop-color="#719b98"/><stop offset="1" stop-color="#3d6367"/></linearGradient>
    <linearGradient id="birdWing" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a5cac3"/><stop offset="1" stop-color="#41676b"/></linearGradient>
    <linearGradient id="clockWood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#72513a"/><stop offset="1" stop-color="#3a271c"/></linearGradient>
    <linearGradient id="coatGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8a623d"/><stop offset=".55" stop-color="#5e422d"/><stop offset="1" stop-color="#38291f"/></linearGradient>
    <linearGradient id="skinGrad" x1="0" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#f0ccaa"/><stop offset="1" stop-color="#c68961"/></linearGradient>
    <linearGradient id="steelGrad" x1="0" y1="0" x2=".75" y2="1"><stop offset="0" stop-color="#e5ece8"/><stop offset=".38" stop-color="#9eb4bc"/><stop offset="1" stop-color="#455a67"/></linearGradient>
    <linearGradient id="chestWood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#76522f"/><stop offset="1" stop-color="#3a2718"/></linearGradient>
    <linearGradient id="chestLid" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a77d48"/><stop offset="1" stop-color="#4a3320"/></linearGradient>
    <radialGradient id="chestGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".9"/><stop offset=".5" stop-color="#f7c76a" stop-opacity=".35"/><stop offset="1" stop-color="#f7c76a" stop-opacity="0"/></radialGradient>
    <radialGradient id="sunGrad" cx=".45" cy=".4" r=".65"><stop offset="0" stop-color="#ffe7a1"/><stop offset=".65" stop-color="#eab659"/><stop offset="1" stop-color="#b47735"/></radialGradient>
    <linearGradient id="sundialGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2bd7e"/><stop offset="1" stop-color="#9e7441"/></linearGradient>
    <linearGradient id="geckoGrad" x1="0" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#f0bd66"/><stop offset=".55" stop-color="#d18f46"/><stop offset="1" stop-color="#9c5d2e"/></linearGradient>
    <linearGradient id="beaverFur" x1="0" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#b7804d"/><stop offset=".6" stop-color="#85552f"/><stop offset="1" stop-color="#5d381f"/></linearGradient>
    <linearGradient id="beaverTail" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7f5032"/><stop offset="1" stop-color="#4c2b1a"/></linearGradient>
    <linearGradient id="teapotGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8fc1b5"/><stop offset=".55" stop-color="#447b78"/><stop offset="1" stop-color="#254b4d"/></linearGradient>
    <linearGradient id="flameGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe68d"/><stop offset=".45" stop-color="#f6a446"/><stop offset="1" stop-color="#c4502c"/></linearGradient>
    <linearGradient id="birdBody14" x1="0" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#8bd1ce"/><stop offset=".5" stop-color="#38808e"/><stop offset="1" stop-color="#204c68"/></linearGradient>
    <linearGradient id="wingGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6dc0c0"/><stop offset=".6" stop-color="#2e7287"/><stop offset="1" stop-color="#173b58"/></linearGradient>
    <linearGradient id="hullGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#705137"/><stop offset="1" stop-color="#322317"/></linearGradient>
  </defs>`;
}

function warp(text, maxUnits) {
  const lines = [];
  let line = '';
  let units = 0;
  const closers = '，。、；：！？）》】」』';
  const charUnits = (ch) => (ch === ' ' ? 0.35 : /[\x00-\x7F]/.test(ch) ? 0.56 : 1);
  for (const ch of [...text]) {
    const w = charUnits(ch);
    if (units + w > maxUnits && line.length > 0) {
      if (closers.includes(ch)) {
        line += ch;
        lines.push(line);
        line = '';
        units = 0;
        continue;
      }
      lines.push(line);
      line = ch;
      units = w;
    } else {
      line += ch;
      units += w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function effectLayout(text) {
  for (const size of [18.6, 18, 17.3, 16.6]) {
    const maxUnits = 392 / size;
    const lines = warp(text, maxUnits);
    if (lines.length <= 5) return { size, lines };
  }
  return { size: 16, lines: warp(text, 392 / 16).slice(0, 6) };
}

function cornerMarks() {
  const c = [[25, 25, 1, 1], [455, 25, -1, 1], [25, 655, 1, -1], [455, 655, -1, -1]];
  return c.map(([x, y, sx, sy]) => `<g transform="translate(${x} ${y}) scale(${sx} ${sy})" fill="none" stroke="#9c7a48" stroke-width="1.5">
    <path d="M0 17 V4 Q0 0 4 0 H17"/><circle cx="13" cy="13" r="2.1" fill="#a78450" stroke="none"/>
    <path d="M5 15 L15 5" opacity=".55"/>
  </g>`).join('');
}

function miniGearDivider(y) {
  return `<g transform="translate(240 ${y})">
    <path d="M36 0 H150 M294 0 H408" fill="none" stroke="#967344" stroke-width="1.2" opacity=".65"/>
    <circle cx="166" cy="0" r="2.2" fill="#997649"/><circle cx="314" cy="0" r="2.2" fill="#997649"/>
    ${gear(0, 0, 7, 8, 'none', '#957141', 1.2, 0.85, 4)}
  </g>`;
}

function xmlEsc(value) {
  return String(value).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
}

const FX_TONES = {
  gold: { bg: '#32291c', border: 'rgba(235,201,139,.72)', color: '#f4d89f', icon: '#e5bd78', solid: '#d2aa65', solidInk: '#21150a' },
  red: { bg: '#35211b', border: 'rgba(233,131,99,.72)', color: '#ffc19d', icon: '#e98c67', solid: '#ad432f', solidInk: '#ffe3c2' },
  teal: { bg: '#1c302c', border: 'rgba(135,205,195,.7)', color: '#c9f0e6', icon: '#96d4c8', solid: '#3f7d74', solidInk: '#eff9e9' },
  blue: { bg: '#1b2a33', border: 'rgba(135,190,215,.7)', color: '#c2e4ef', icon: '#8dc4d8', solid: '#366b87', solidInk: '#e9f6f1' },
};

function fxIcon(name, color = '#f1d49a', size = 32) {
  const common = `fill="none" stroke="${color}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"`;
  let body = '';
  switch (name) {
    case 'shield':
      body = `<path d="M16 3 L27 7 V15 C27 22 22.5 26.5 16 29 C9.5 26.5 5 22 5 15 V7Z"/><path d="M11 15 L14.5 19 L22 11.5"/>`;
      break;
    case 'burst':
      body = `<circle cx="16" cy="16" r="3.6"/><path d="M16 3 V10 M16 22 V29 M3 16 H10 M22 16 H29 M6.8 6.8 L11 11 M21 21 L25.2 25.2 M25.2 6.8 L21 11 M11 21 L6.8 25.2"/>`;
      break;
    case 'link':
      body = `<rect x="2.5" y="10.5" width="15" height="11" rx="5.5"/><rect x="14.5" y="10.5" width="15" height="11" rx="5.5"/>`;
      break;
    case 'arrow-right':
      body = `<path d="M4 16 H27 M20 9 L27 16 L20 23"/><path d="M8 10 L11 16 L8 22" opacity=".55"/>`;
      break;
    case 'arrow-up':
      body = `<path d="M16 28 V5 M9 12 L16 5 L23 12"/><path d="M10 24 L16 27 L22 24" opacity=".55"/>`;
      break;
    case 'rotate':
      body = `<path d="M25.5 16 A9.5 9.5 0 1 1 19 7.4"/><path d="M18.6 2.5 V8.5 H24.6"/><circle cx="16" cy="16" r="2.2" fill="${color}" stroke="none"/>`;
      break;
    case 'redline':
      body = `<path d="M4.5 24 A12 12 0 1 1 27.5 24"/><path d="M16 23 L22 11"/><circle cx="16" cy="23" r="2.3" fill="${color}" stroke="none"/><path d="M23.5 19 L27 17" stroke-width="3"/>`;
      break;
    case 'steal':
      body = `<path d="M9 5 V23 M5 19 L9 23 L13 19 M23 27 V9 M19 13 L23 9 L27 13"/><path d="M14 15 H18" opacity=".65"/>`;
      break;
    case 'ash':
      body = `<path d="M8 4 H19 L25 10 V28 H8Z"/><path d="M19 4 V10 H25"/><path d="M12 19 H21" stroke-width="2.8"/>`;
      break;
    case 'four':
      body = `<circle cx="9.5" cy="17" r="6.5"/><circle cx="22.5" cy="17" r="6.5"/><path d="M9.5 12 V17 L13 19 M22.5 12 V18 L25.5 19.3"/>`;
      break;
    case 'sun':
      body = `<circle cx="16" cy="16" r="5.6"/><path d="M16 3 V7 M16 25 V29 M3 16 H7 M25 16 H29 M6.8 6.8 L9.6 9.6 M22.4 22.4 L25.2 25.2 M25.2 6.8 L22.4 9.6 M9.6 22.4 L6.8 25.2"/>`;
      break;
    case 'center':
      body = `<circle cx="16" cy="16" r="10"/><path d="M16 3 V10 M16 22 V29 M3 16 H10 M22 16 H29"/><circle cx="16" cy="16" r="2.2" fill="${color}" stroke="none"/>`;
      break;
    case 'flame':
      body = `<path d="M16 3 C20 9 25 12 24 19 A8 8 0 0 1 8 19 C7 15 10 13 11 9 C13 11 14 11 16 3Z"/><path d="M16 17 C18 20 20 21 19 24 A3.5 3.5 0 0 1 12.5 24 C12 22 14 20 16 17Z" fill="${color}" fill-opacity=".25"/>`;
      break;
    case 'chain':
      body = `<rect x="2" y="11" width="14" height="10" rx="5"/><rect x="10" y="11" width="14" height="10" rx="5"/><rect x="17" y="11" width="13" height="10" rx="5"/>`;
      break;
    case 'enemy':
      body = `<circle cx="16" cy="16" r="9"/><path d="M16 3 V8 M16 24 V29 M3 16 H8 M24 16 H29 M12 12 L20 20 M20 12 L12 20"/>`;
      break;
    default:
      body = `<circle cx="16" cy="16" r="9"/><circle cx="16" cy="16" r="3"/>`;
  }
  return `<g transform="scale(${(size / 32).toFixed(3)})" ${common}>${body}</g>`;
}

function artSeal(fx) {
  if (!fx || !fx.seal) return '';
  const tone = FX_TONES[fx.seal.tone] || FX_TONES.gold;
  const value = fx.seal.value;
  const hasCjk = /[\u3400-\u9fff]/.test(value);
  const valueSize = hasCjk ? (value.length > 2 ? 23 : 28) : value.length > 3 ? 25 : 32;
  return `<g filter="url(#dropShadow)" transform="translate(383 334)">
    <circle r="39" fill="#1b1611" stroke="url(#gold)" stroke-width="4.5"/>
    <circle r="32" fill="rgba(10,8,6,.46)" stroke="${tone.border}" stroke-width="1.4"/>
    <g transform="translate(-12 -29)">${fxIcon(fx.seal.icon, tone.icon, 24)}</g>
    <text x="0" y="${hasCjk ? 25 : 27}" text-anchor="middle" font-family="${hasCjk ? 'Songti SC, STSong, serif' : 'Baskerville, Cochin, Georgia, serif'}" font-weight="700" font-size="${valueSize}" fill="${tone.color}" letter-spacing=".5">${xmlEsc(value)}</text>
  </g>`;
}

function effectPanel(card) {
  const fx = card.fx;
  if (!fx) return '';
  const tt = FX_TONES[fx.timingTone] || FX_TONES.gold;
  const tokens = fx.tokens || [];
  const tokenH = 50;
  const gap = 6;
  const total = tokens.length * tokenH + Math.max(0, tokens.length - 1) * gap;
  let y = 438 + Math.round((108 - total) / 2);
  let tokenSvg = '';
  for (const tok of tokens) {
    const tone = FX_TONES[tok.tone] || FX_TONES.gold;
    const val = tok.value || '';
    const hasCjk = /[\u3400-\u9fff]/.test(val);
    const valueSize = hasCjk ? (val.length >= 3 ? 24 : 28) : val.length >= 4 ? 28 : 35;
    tokenSvg += `<g>
      <rect x="50" y="${y}" width="380" height="${tokenH}" rx="7" fill="${tone.bg}" stroke="${tone.border}" stroke-width="1.4"/>
      <rect x="50" y="${y}" width="4" height="${tokenH}" rx="2" fill="${tone.icon}" opacity=".75"/>
      <g transform="translate(64 ${y + 9})">${fxIcon(tok.icon, tone.icon, 32)}</g>
      <text x="106" y="${y + 32}" font-family="Songti SC, STSong, Noto Serif CJK SC, serif" font-weight="600" font-size="17.5" fill="${tone.color}" letter-spacing=".5">${xmlEsc(tok.label)}</text>
      <text x="420" y="${y + 35}" text-anchor="end" font-family="${hasCjk ? 'Songti SC, STSong, serif' : 'Baskerville, Cochin, Georgia, serif'}" font-weight="700" font-size="${valueSize}" fill="${tone.color}" letter-spacing=".4">${xmlEsc(val)}</text>
    </g>`;
    y += tokenH + gap;
  }
  return `<g filter="url(#dropShadow)">
      <rect x="39" y="392" width="402" height="200" rx="13" fill="#101c19" stroke="url(#gold)" stroke-width="2.6"/>
      <rect x="46" y="399" width="388" height="186" rx="9" fill="none" stroke="rgba(236,204,147,.2)" stroke-width="1"/>
      <rect x="52" y="407" width="66" height="25" rx="5" fill="${tt.solid}"/>
      <text x="85" y="425" text-anchor="middle" font-family="Songti SC, STSong, serif" font-weight="800" font-size="15.5" fill="${tt.solidInk}" letter-spacing="2">${xmlEsc(fx.timing || '效果')}</text>
      <text x="128" y="425" font-family="Baskerville, Cochin, Georgia, serif" font-weight="600" font-size="11" fill="#b59a6d" letter-spacing="2.2">FIELD EFFECT</text>
      ${tokenSvg}
      <text x="240" y="581" text-anchor="middle" font-family="Songti SC, STSong, serif" font-weight="600" font-size="15.5" fill="#d6c4a5" letter-spacing=".8">${xmlEsc(fx.note || '')}</text>
    </g>`;
}

function boilerIcon(type, color = '#f1d49a', size = 32) {
  const common = `fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"`;
  let body = '';
  switch (type) {
    case 'boost':
      body = `<path d="M16 4 L28 20 H20 V28 H12 V20 H4Z" fill="${color}" fill-opacity=".22"/><path d="M8 30 L12 26 M16 31 L16 27 M24 30 L20 26" opacity=".55"/>`;
      break;
    case 'siphon':
      body = `<path d="M16 28 L28 12 H20 V4 H12 V12 H4Z" fill="${color}" fill-opacity=".22"/><path d="M8 2 L12 6 M16 1 L16 5 M24 2 L20 6" opacity=".55"/>`;
      break;
    case 'valve':
      body = `<path d="M4.5 24 A12 12 0 1 1 27.5 24"/><path d="M16 23 L22 11"/><circle cx="16" cy="23" r="2.4" fill="${color}" stroke="none"/><path d="M25 18 L29 15 M24 27 L28 30" opacity=".65"/>`;
      break;
    case 'shift':
      body = `<path d="M25.5 16 A9.5 9.5 0 1 1 19 7.4"/><path d="M18.6 2.5 V8.5 H24.6"/><circle cx="16" cy="16" r="2.2" fill="${color}" stroke="none"/>`;
      break;
    case 'relief':
      body = `<path d="M16 3 L29 16 L16 29 L3 16Z" fill="${color}" fill-opacity=".2"/><path d="M16 9 L23 16 L16 23 L9 16Z" opacity=".7"/><circle cx="16" cy="16" r="2" fill="${color}" stroke="none"/>`;
      break;
    default:
      body = `<circle cx="16" cy="16" r="9"/>`;
  }
  return `<g transform="scale(${(size / 32).toFixed(3)})" ${common}>${body}</g>`;
}

const PORT_POS = {
  up: [240, 43, 0],
  right: [437, 340, 90],
  down: [240, 637, 180],
  left: [43, 340, 270],
};

/** 四边铜嘴：只在 card.ports 声明的方向铸嘴；未激活的边保持平滑。
 *  v1.3：嘴更大，并用动作色画出实心箭头，远看也能认出朝向与类型。 */
function portIndicators(card) {
  const action = BOILER_ACTIONS[card.action] || BOILER_ACTIONS.boost;
  let out = '';
  for (const dir of PORT_ORDER) {
    if (!card.ports.includes(dir)) continue;
    const [x, y, rot] = PORT_POS[dir];
    out += `<g transform="translate(${x} ${y}) rotate(${rot})" filter="url(#dropShadow)">
      <path d="M0 -40 L32 -8 L17 -8 L17 27 L-17 27 L-17 -8 L-32 -8Z" fill="url(#gold)" stroke="#1c1109" stroke-width="3.2" stroke-linejoin="round"/>
      <path d="M0 -27 L13 -9 L-13 -9Z" fill="${action.color}" opacity=".92"/>
      <path d="M0 -33 L8 -21 L-8 -21Z" fill="${action.color}" opacity=".55"/>
      <path d="M-10 11 H10" stroke="${action.color}" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M-10 19 H10" stroke="${action.color}" stroke-width="2" stroke-linecap="round" opacity=".6"/>
      <path d="M0 -40 L32 -8 L17 -8 L17 27 L-17 27 L-17 -8 L-32 -8Z" fill="none" stroke="${action.color}" stroke-width="1.2" opacity=".5"/>
    </g>`;
  }
  return out;
}

/** 现在整张卡只有三样东西：全画幅插画、基础气压、锅炉动作徽记。 */
function cardSvg(card) {
  const pal = ART[card.id];
  const art = ART_FUNCTIONS[card.id](pal);
  const action = BOILER_ACTIONS[card.action] || BOILER_ACTIONS.boost;
  const value = card.faceValue || '';
  const valueSize = value.length >= 4 ? 19 : value.length >= 3 ? 23 : value.length >= 2 ? 30 : 34;
  const valueFont = /[0-9°+−\-]/.test(value) && !/[\u3400-\u9fff]/.test(value)
    ? 'Baskerville, Cochin, Georgia, serif'
    : 'Songti SC, STSong, Noto Serif CJK SC, serif';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1020" viewBox="0 0 480 680">
    ${sharedDefs(pal)}
    <defs>
      <clipPath id="fullArtClip"><rect x="10" y="10" width="460" height="660" rx="18"/></clipPath>
      <linearGradient id="topShade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0b0705" stop-opacity=".62"/>
        <stop offset=".28" stop-color="#0b0705" stop-opacity=".12"/>
        <stop offset=".72" stop-color="#0b0705" stop-opacity="0"/>
        <stop offset="1" stop-color="#0b0705" stop-opacity=".3"/>
      </linearGradient>
    </defs>
    <title>${xmlEsc(card.name)}</title>

    <!-- outer leather binding -->
    <rect x="0" y="0" width="480" height="680" rx="24" fill="#1b120c"/>
    <rect x="5" y="5" width="470" height="670" rx="21" fill="none" stroke="#9e7d4c" stroke-width="2.5"/>
    <rect x="9" y="9" width="462" height="662" rx="18" fill="#241a12"/>

    <!-- 全画幅风物插画：由 412×288 原画按中心裁切，铺满整张卡 -->
    <g clip-path="url(#fullArtClip)">
      <svg x="10" y="10" width="460" height="660" viewBox="0 0 412 288" preserveAspectRatio="xMidYMid slice">
        ${art}
      </svg>
      <rect x="10" y="10" width="460" height="660" fill="url(#topShade)"/>
      <rect x="10" y="10" width="460" height="660" fill="none" stroke="#f0d49a" stroke-width="1" opacity=".34"/>
      <rect x="16" y="16" width="448" height="648" rx="14" fill="none" stroke="#d8b477" stroke-width="1" opacity=".35"/>
    </g>

    <!-- 动作色内框：不读字也能一眼分辨五类 -->
    <rect x="12.5" y="12.5" width="455" height="655" rx="18" fill="none" stroke="#140d08" stroke-width="7" opacity=".55"/>
    <rect x="12.5" y="12.5" width="455" height="655" rx="18" fill="none" stroke="${action.color}" stroke-width="3.2" opacity=".72"/>

    <!-- 左上：大号压印气压值 -->
    <g filter="url(#dropShadow)">
      <circle cx="72" cy="74" r="54" fill="#211610" stroke="#2a1b13" stroke-width="9"/>
      <circle cx="72" cy="74" r="54" fill="none" stroke="url(#gold)" stroke-width="6"/>
      <circle cx="72" cy="74" r="43" fill="none" stroke="#e5c17e" stroke-width="1.6" opacity=".68"/>
    </g>
    <text x="72" y="101" text-anchor="middle" font-family="Baskerville, Cochin, Georgia, serif" font-weight="700" font-size="66" fill="#fae6b7">${card.base}</text>

    <!-- 右上：锅炉动作徽记（类型 + 数值，零文字） -->
    <g filter="url(#dropShadow)">
      <circle cx="406" cy="74" r="52" fill="#18120e" stroke="#2a1b13" stroke-width="8"/>
      <circle cx="406" cy="74" r="52" fill="${action.bg}" stroke="${action.color}" stroke-width="4"/>
      <circle cx="406" cy="74" r="41" fill="none" stroke="#e9c887" stroke-width="1.2" opacity=".5"/>
      <g transform="translate(384 26)">${boilerIcon(card.action, action.color, 44)}</g>
      <text x="406" y="122" text-anchor="middle" font-family="${valueFont}" font-weight="700" font-size="${valueSize}" fill="${action.color}" letter-spacing=".2">${xmlEsc(value)}</text>
    </g>

    <!-- 四边：1~4 个黄铜铜嘴，朝向就是效果方向；旋转后整体跟着转 -->
    ${portIndicators(card)}

    <!-- subtle worn rim -->
    <rect x="14" y="14" width="452" height="652" rx="15" fill="none" stroke="#e4c287" stroke-width="1" opacity=".2"/>
  </svg>`;
}

/* ------------------------------------------------------------------ */
/* 空白废纸、牌背、封面小徽                                             */
/* ------------------------------------------------------------------ */

/** 白牌试验：一面横放、一面纵放的两张数字牌。 */
function whiteCardSvg(card, flipped = false) {
  const big = flipped ? card.alt : card.base;
  const small = flipped ? card.base : card.alt;
  const mode = flipped ? '纵放' : '横放';
  const idNum = card.id.replace('w', '');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1020" viewBox="0 0 480 680">
    <defs>
      <linearGradient id="whitePaper" x1="0" y1="0" x2=".3" y2="1">
        <stop offset="0" stop-color="#f6efdf"/>
        <stop offset=".55" stop-color="#ece0c8"/>
        <stop offset="1" stop-color="#dccbae"/>
      </linearGradient>
      <linearGradient id="whiteGold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#f0d9a2"/><stop offset=".5" stop-color="#c69a5c"/><stop offset="1" stop-color="#8a6136"/>
      </linearGradient>
      <pattern id="whiteSpeck" width="26" height="26" patternUnits="userSpaceOnUse">
        <circle cx="6" cy="9" r=".9" fill="#7a6244" opacity=".13"/>
        <circle cx="19" cy="20" r=".7" fill="#7a6244" opacity=".1"/>
      </pattern>
      <filter id="whiteShadow" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="5" stdDeviation="6" flood-color="#050403" flood-opacity=".45"/>
      </filter>
    </defs>
    <rect width="480" height="680" rx="24" fill="#1b120c"/>
    <rect x="5" y="5" width="470" height="670" rx="21" fill="none" stroke="#9e7d4c" stroke-width="2.5"/>
    <g filter="url(#whiteShadow)">
      <rect x="10" y="10" width="460" height="660" rx="17" fill="url(#whitePaper)"/>
    </g>
    <rect x="10" y="10" width="460" height="660" rx="17" fill="url(#whiteSpeck)"/>
    <rect x="20" y="20" width="440" height="640" rx="12" fill="none" stroke="#a5814b" stroke-width="1.6" opacity=".75"/>
    <rect x="25" y="25" width="430" height="630" rx="10" fill="none" stroke="#c9a870" stroke-width=".8" opacity=".7"/>

    <g transform="translate(240 58)">
      <rect x="-52" y="-18" width="104" height="36" rx="18" fill="#2c2116"/>
      <text x="0" y="7" text-anchor="middle" font-family="Songti SC, STSong, serif" font-weight="700" font-size="19" fill="#f4e3c0" letter-spacing="4">${mode}</text>
    </g>

    <g opacity=".14" stroke="#7a5c33" fill="none" stroke-width="1.4">
      <circle cx="240" cy="360" r="150"/>
      <circle cx="240" cy="360" r="138" stroke-dasharray="3 12"/>
    </g>

    <text x="240" y="450" text-anchor="middle" font-family="Baskerville, Cochin, Georgia, serif" font-weight="700" font-size="250" fill="#2c2116">${big}</text>

    <g transform="translate(392 552)">
      <circle r="48" fill="#2c2116" stroke="url(#whiteGold)" stroke-width="3"/>
      <text x="0" y="15" text-anchor="middle" font-family="Baskerville, Cochin, Georgia, serif" font-weight="700" font-size="48" fill="#f3e2c1">${small}</text>
      <g transform="translate(-64 -40)">
        <path d="M-2 10 A14 14 0 1 1 -16 -4" fill="none" stroke="#d8b47a" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M-22 -12 L-16 -4 L-7 -8" fill="none" stroke="#d8b47a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
    </g>

    <text x="240" y="616" text-anchor="middle" font-family="Songti SC, STSong, serif" font-weight="700" font-size="19" fill="#6b5433" letter-spacing="7">白牌试验</text>
    <text x="88" y="628" text-anchor="middle" font-family="Baskerville, Cochin, Georgia, serif" font-size="13" fill="#8a7048" letter-spacing="3">WHITE · ${idNum}</text>
    <rect x="10" y="10" width="460" height="660" rx="17" fill="none" stroke="url(#whiteGold)" stroke-width="3"/>
  </svg>`;
}

function blankSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1020" viewBox="0 0 480 680">
    <defs>
      <linearGradient id="ashPaper" x1="0" y1="0" x2=".8" y2="1">
        <stop offset="0" stop-color="#d7cbb5"/><stop offset=".5" stop-color="#b8aa93"/><stop offset="1" stop-color="#8e806d"/>
      </linearGradient>
      <radialGradient id="ashStain" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#493e33" stop-opacity=".35"/><stop offset="1" stop-color="#493e33" stop-opacity="0"/></radialGradient>
      <filter id="ashShadow" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="6" stdDeviation="7" flood-color="#050403" flood-opacity=".5"/></filter>
      <pattern id="ashSpeck" width="38" height="38" patternUnits="userSpaceOnUse"><circle cx="7" cy="11" r="1.2" fill="#4e4234" opacity=".22"/><circle cx="26" cy="29" r=".8" fill="#4e4234" opacity=".18"/><circle cx="17" cy="5" r="1.4" fill="#f2eadb" opacity=".25"/></pattern>
      <clipPath id="ashClip"><path d="M47 28 Q113 22 171 29 Q240 19 301 30 Q373 24 433 32 Q440 96 432 153 Q442 231 433 300 Q441 402 434 473 Q442 563 433 646 Q361 653 288 646 Q206 656 132 646 Q87 651 45 643 Q52 559 44 488 Q50 400 42 328 Q51 242 43 172 Q51 91 47 28Z"/></clipPath>
    </defs>
    <rect width="480" height="680" rx="24" fill="#17120e"/>
    <g filter="url(#ashShadow)">
      <path d="M47 28 Q113 22 171 29 Q240 19 301 30 Q373 24 433 32 Q440 96 432 153 Q442 231 433 300 Q441 402 434 473 Q442 563 433 646 Q361 653 288 646 Q206 656 132 646 Q87 651 45 643 Q52 559 44 488 Q50 400 42 328 Q51 242 43 172 Q51 91 47 28Z" fill="url(#ashPaper)" stroke="#4d4237" stroke-width="3"/>
    </g>
    <g clip-path="url(#ashClip)">
      <rect width="480" height="680" fill="url(#ashSpeck)"/>
      <ellipse cx="110" cy="515" rx="170" ry="140" fill="url(#ashStain)"/>
      <ellipse cx="385" cy="140" rx="130" ry="100" fill="url(#ashStain)" opacity=".7"/>
      <path d="M50 70 Q210 44 443 85 M38 510 Q199 477 438 535 M58 592 Q223 625 431 580" fill="none" stroke="#5e5142" stroke-width="1.8" opacity=".32"/>
      <path d="M318 22 L276 238 L326 214 L365 252 L343 20Z" fill="#f0e6d3" opacity=".28"/>
      <path d="M62 306 Q94 135 231 110 Q390 86 438 280 Q330 186 237 224 Q143 260 62 306Z" fill="#5e5142" opacity=".13"/>
      <g opacity=".18" stroke="#3c3228" fill="none">
        <circle cx="240" cy="338" r="132" stroke-width="2"/>
        <circle cx="240" cy="338" r="118" stroke-width="9" stroke-dasharray="4 15"/>
        <circle cx="240" cy="338" r="96" stroke-width="1.2" stroke-dasharray="2 10"/>
        <path d="M240 204 V472 M106 338 H374" stroke-width="1.2"/>
      </g>
      <path d="M155 344 Q240 333 325 344" stroke="#2e251d" stroke-width="15" stroke-linecap="round" opacity=".68"/>
      <path d="M162 341 Q240 331 318 341" stroke="#d8ccb7" stroke-width="2.2" stroke-linecap="round" opacity=".5"/>
      <path d="M405 53 Q429 92 415 116 Q446 112 438 57Z" fill="#e3d8c4" opacity=".22"/>
      <g fill="#3e3327" opacity=".38">
        <circle cx="78" cy="82" r="9"/><circle cx="92" cy="97" r="5"/><circle cx="72" cy="109" r="3"/>
        <circle cx="403" cy="570" r="11"/><circle cx="386" cy="557" r="5"/><circle cx="414" cy="549" r="4"/>
      </g>
    </g>
    <text x="240" y="444" text-anchor="middle" font-family="Songti SC, STSong, serif" font-weight="700" font-size="22" fill="#3d3328" letter-spacing="8" opacity=".72">空白废纸</text>
    <text x="240" y="478" text-anchor="middle" font-family="Baskerville, Cochin, Georgia, serif" font-size="17" fill="#4c4034" letter-spacing="4" opacity=".6">0 · ASH PAPER</text>
    <g stroke="#4c4034" fill="none" stroke-width="1.4" opacity=".4">
      <path d="M32 32 H64 M32 32 V60 M448 32 H416 M448 32 V60 M32 648 H64 M32 648 V620 M448 648 H416 M448 648 V620"/>
    </g>
  </svg>`;
}

function cardBackSvg() {
  const ticks = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    return `<line x1="${(240 + Math.sin(a) * 130).toFixed(1)}" y1="${(338 - Math.cos(a) * 130).toFixed(1)}" x2="${(240 + Math.sin(a) * 148).toFixed(1)}" y2="${(338 - Math.cos(a) * 148).toFixed(1)}" stroke="#d3af73" stroke-width="${i % 6 === 0 ? 3.5 : 1.4}" opacity=".65"/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1020" viewBox="0 0 480 680">
    <defs>
      <radialGradient id="backBg" cx=".5" cy=".45" r=".72"><stop offset="0" stop-color="#2f4c48"/><stop offset=".48" stop-color="#162b2a"/><stop offset="1" stop-color="#0c1415"/></radialGradient>
      <linearGradient id="backGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f0d49d"/><stop offset=".5" stop-color="#bb8e50"/><stop offset="1" stop-color="#6e4a26"/></linearGradient>
      <pattern id="backWeave" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M0 22 L22 0 M-5 5 L5 -5 M17 27 L27 17" stroke="#95b6a6" stroke-width=".7" opacity=".12"/></pattern>
      <filter id="backShadow"><feDropShadow dx="0" dy="5" stdDeviation="7" flood-color="#000" flood-opacity=".55"/></filter>
    </defs>
    <rect width="480" height="680" rx="26" fill="#0c0f0e"/>
    <rect x="8" y="8" width="464" height="664" rx="22" fill="#121b19" stroke="#a37c46" stroke-width="2.5"/>
    <rect x="24" y="24" width="432" height="632" rx="16" fill="url(#backBg)" stroke="url(#backGold)" stroke-width="3.5"/>
    <rect x="38" y="38" width="404" height="604" rx="9" fill="url(#backWeave)" stroke="#c09b61" stroke-width="1" opacity=".9"/>
    ${ticks}
    <circle cx="240" cy="338" r="166" fill="none" stroke="#d0ab6f" stroke-width="1.5" opacity=".5"/>
    <circle cx="240" cy="338" r="154" fill="none" stroke="#d0ab6f" stroke-width="4" stroke-dasharray="2 10" opacity=".44"/>
    <circle cx="240" cy="338" r="116" fill="#0e1e1d" stroke="url(#backGold)" stroke-width="4"/>
    <circle cx="240" cy="338" r="103" fill="none" stroke="#d5b072" stroke-width="1.2" opacity=".6"/>
    ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<g transform="translate(240 338) rotate(${i * 45})"><path d="${gearPath(0, -82, 17, 8, 0.22)}" fill="#1e3733" stroke="#c7a065" stroke-width="1.6"/><circle cx="0" cy="-82" r="4" fill="#b99156"/></g>`).join('')}
    ${gear(240, 338, 65, 20, '#182d2b', '#d2ad70', 3.4, 1, 4)}
    <circle cx="240" cy="338" r="45" fill="#0d1918" stroke="#d5b273" stroke-width="1.5"/>
    <path d="M240 338 L240 300 M240 338 L269 351" stroke="#ebd29d" stroke-width="5" stroke-linecap="round"/>
    <circle cx="240" cy="338" r="6" fill="#e9c987"/>
    <text x="240" y="484" text-anchor="middle" font-family="Songti SC, STSong, serif" font-weight="900" font-size="34" fill="#dbbd86" letter-spacing="9">司辰方寸</text>
    <text x="240" y="518" text-anchor="middle" font-family="Baskerville, Cochin, Georgia, serif" font-weight="700" font-size="16" fill="#9cb4a4" letter-spacing="7">4 : 4 4</text>
    <g fill="none" stroke="#c29c61" stroke-width="1.2" opacity=".65">
      <path d="M54 58 H98 M54 58 V100 M426 58 H382 M426 58 V100 M54 622 H98 M54 622 V580 M426 622 H382 M426 622 V580"/>
      <path d="M70 76 l20 0 0 20 M410 76 l-20 0 0 20 M70 604 l20 0 0 -20 M410 604 l-20 0 0 -20"/>
      <circle cx="78" cy="84" r="2"/><circle cx="402" cy="84" r="2"/><circle cx="78" cy="596" r="2"/><circle cx="402" cy="596" r="2"/>
    </g>
  </svg>`;
}

/* ------------------------------------------------------------------ */
/* 写盘                                                                 */
/* ------------------------------------------------------------------ */

for (const card of CARDS) {
  writeFileSync(resolve(OUT, `${card.id}.svg`), cardSvg(card));
}
for (const card of WHITE_CARDS) {
  writeFileSync(resolve(OUT, `${card.id}.svg`), whiteCardSvg(card, false));
  writeFileSync(resolve(OUT, `${card.id}_b.svg`), whiteCardSvg(card, true));
}
writeFileSync(resolve(OUT, 'blank.svg'), blankSvg());
writeFileSync(resolve(OUT, 'back.svg'), cardBackSvg());
writeFileSync(resolve(OUT, 'index.json'), JSON.stringify({ cards: CARDS.map((c) => ({ id: c.id, name: c.name })), generated: new Date().toISOString() }, null, 2));
console.log(`Generated ${CARDS.length} cards + 8 double-faced white cards + blank + back → public/cards/`);
