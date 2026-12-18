/**
 * 《司辰方寸》· 4:44 — 动词卡牌
 *
 * 每张牌只有：
 *  - row   右上数字：只加横行
 *  - col   左下数字：只加纵列
 *  - verb  落子动词：拨向 / 校码 / 调阀
 *  - n     动词数值：90° 或 ±N
 *  - dirs  铜嘴方向：决定动词的目标
 *
 * 没有关键词、没有在场光环、没有卡组预算。规则的完整文字只在图鉴/悬停/规则书里。
 */

export const RARITIES = {
  common: { label: '普通', color: '#a58d6d' },
  rare: { label: '稀有', color: '#5a8ea0' },
  mythic: { label: '传说', color: '#c58a43' },
};

/** 三种动词的图标、颜色与文案。main.js 用 action 字段查这张表。 */
export const BOILER_ACTIONS = {
  rotate: { label: '拨向', en: 'ROTATE', glyph: '↻', color: '#e7b56d', border: 'rgba(231,181,109,.8)', bg: '#3a2a17' },
  value: { label: '校码', en: 'VALUE', glyph: '±', color: '#f0c987', border: 'rgba(240,201,135,.8)', bg: '#332715' },
  valve: { label: '调阀', en: 'VALVE', glyph: '⚙', color: '#e79a5d', border: 'rgba(231,154,93,.8)', bg: '#3a2417' },
  none: { label: '白牌', en: 'WHITE', glyph: '·', color: '#a58d6d', border: 'rgba(165,141,109,.6)', bg: '#241d15' },
};

export const PORT_ORDER = ['up', 'right', 'down', 'left'];
export const PORT_SYMBOL = { up: '↑', right: '→', down: '↓', left: '←' };

function dirsFromString(s) {
  return [...s].map((ch) => ({ U: 'up', R: 'right', D: 'down', L: 'left' })[ch]).filter(Boolean);
}

function card(id, name, row, col, verb, n, dirs, rarityKey, flavor) {
  const rarity = RARITIES[rarityKey]?.label || '普通';
  const dirList = dirsFromString(dirs);
  const action = BOILER_ACTIONS[verb];
  const mag = verb === 'rotate' ? '90°' : `${n > 0 ? '+' : '−'}${Math.abs(n)}`;
  return {
    id,
    name,
    shortName: name,
    rarity,
    rarityKey,
    row,
    col,
    base: row,
    alt: col,
    verb,
    action: verb,
    n,
    dirs: dirList,
    ports: dirList,
    keyword: action.label,
    faceValue: `${row}/${col}`,
    effectShort: `${action.label} ${mag} · ${PORT_SYMBOL[dirList[0]] || ''}`,
    effect: `${action.label} ${mag}：铜嘴指向的牌/线。`,
    flavor: flavor || '',
    tags: [action.label],
  };
}

export const CARDS = [
  card('01', '晒纸', 2, 7, 'valve', 3, 'URDL', 'rare', '纸晒得越白，底下越有东西。'),
  card('02', '黄油卷', 5, 4, 'value', 2, 'LR', 'common', '黄油要趁热抹，老街坊要挨着坐。'),
  card('03', '炸鱼摊', 4, 5, 'value', 2, 'UD', 'common', '斗完嘴，还得添碗鱼汤。'),
  card('04', '嫩芽', 1, 5, 'rotate', 90, 'UR', 'common', '晨露只停一息，够它替谁转一次。'),
  card('05', '闹钟虫', 6, 5, 'valve', -2, 'LR', 'rare', '它一乱鸣，那条街的钟就都心慌。'),
  card('06', '谷鸟', 3, 6, 'value', -2, 'U', 'common', '偷走一秒，够它自己长一岁。'),
  card('07', '调律匠', 3, 5, 'rotate', 90, 'R', 'common', '钟表街的每一拍，都得过他这双手。'),
  card('08', '摆锤', 8, 4, 'value', 3, 'R', 'rare', '摆锤不说话，只把重量往一边放。'),
  card('09', '备忘匣', 2, 7, 'value', 2, 'URDL', 'mythic', '无主的匣子，记着四条街的旧账。'),
  card('10', '四四钟', 4, 6, 'valve', 4, 'LR', 'rare', '四点四十四分，它只敲一下。'),
  card('11', '小守宫', 5, 7, 'valve', 3, 'U', 'rare', '晒背的时候，连影子都不肯挪。'),
  card('12', '茶壶河狸', 4, 8, 'valve', 4, 'URDL', 'mythic', '壶一开，半条河都跟着冒汽。'),
  card('13', '黑猫', 5, 7, 'valve', -3, 'UD', 'rare', '它蹲在钟下，红线就自己往下掉。'),
  card('14', '肥鸟', 4, 7, 'rotate', 90, 'ULR', 'mythic', '零号肥鸟一转身，三条街都改向。'),
  card('15', '连船', 3, 5, 'rotate', 90, 'LR', 'common', '铁链一响，两边的船一起掉头。'),
];

const WHITE_FACES = [
  [8, 1],
  [7, 2],
  [6, 3],
  [5, 4],
  [8, 3],
  [7, 4],
  [6, 2],
  [5, 1],
];

export const WHITE_CARDS = WHITE_FACES.map(([hi, lo], i) => {
  const n = i + 1;
  return {
    id: `w${n}`,
    name: `白牌 ${n}`,
    shortName: `白牌 ${n}`,
    rarity: '普通',
    rarityKey: 'common',
    row: hi,
    col: lo,
    base: hi,
    alt: lo,
    verb: 'none',
    action: 'none',
    n: 0,
    dirs: [],
    ports: [],
    keyword: '白牌',
    faceValue: `${hi}/${lo}`,
    effectShort: `横 ${hi} / 纵 ${lo}`,
    effect: '白牌试验：没有动词，只有两个数字。',
    flavor: '',
    plain: true,
    tags: ['白牌'],
  };
});

export const CARD_BY_ID = Object.fromEntries([...CARDS, ...WHITE_CARDS].map((c) => [c.id, c]));
export const RECOMMENDED_DECK = ['04', '07', '14', '02', '06', '08', '05', '10'];
export const AI_RECOMMENDED_DECK = ['15', '07', '09', '03', '08', '13', '01', '12'];
export const WHITE_DECK = WHITE_CARDS.map((c) => c.id);

export function getCard(cardId) {
  const c = CARD_BY_ID[cardId];
  if (!c) throw new Error(`未知卡牌：${cardId}`);
  return c;
}

export function validateDeck(deck) {
  if (!Array.isArray(deck) || deck.length !== 8) return { ok: false, reason: '卡组必须恰好 8 张' };
  const seen = new Set();
  for (const id of deck) {
    if (!CARD_BY_ID[id]) return { ok: false, reason: `未知卡牌：${id}` };
    if (seen.has(id)) return { ok: false, reason: `同名卡牌只能带 1 张：${getCard(id).name}` };
    seen.add(id);
  }
  return { ok: true };
}
