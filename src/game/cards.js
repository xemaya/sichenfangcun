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
  rotate: { label: '拨向', en: 'SWAP', glyph: '⇄', color: '#79d6ca', border: 'rgba(121,214,202,.85)', bg: '#153433' },
  value: { label: '校码', en: 'VALUE', glyph: '±', color: '#f2c46d', border: 'rgba(242,196,109,.85)', bg: '#382510' },
  valve: { label: '调阀', en: 'VALVE', glyph: '⚙', color: '#f08758', border: 'rgba(240,135,88,.85)', bg: '#3e1b13' },
  none: { label: '白牌', en: 'WHITE', glyph: '·', color: '#a58d6d', border: 'rgba(165,141,109,.6)', bg: '#241d15' },
};

export const PORT_ORDER = ['up', 'right', 'down', 'left'];
export const PORT_SYMBOL = { up: '↑', right: '→', down: '↓', left: '←' };

function dirsFromString(s) {
  return [...s].map((ch) => ({ U: 'up', R: 'right', D: 'down', L: 'left' })[ch]).filter(Boolean);
}

function buildEffectText(verb, mag, dirList) {
  if (verb === 'rotate') {
    return '拨向（横⇄纵）：喷嘴指向的相邻存活牌，横行与纵列两数互换（不转牌、不重触发技能）。';
  }
  if (verb === 'value') {
    return `校码（牌 ${mag}）：喷嘴指向的相邻存活牌，横行与纵列两数永久各 ${mag}（最低为 0）。`;
  }
  if (verb === 'valve') {
    const hasH = dirList.includes('left') || dirList.includes('right');
    const hasV = dirList.includes('up') || dirList.includes('down');
    const scope = hasH && hasV ? '所在横行与纵列' : hasH ? '所在横行' : '所在纵列';
    return `调阀（限 ${mag}）：贯通导压管使${scope}压力表的过载红线 ${mag}。`;
  }
  return '';
}

function card(id, name, row, col, verb, n, dirs, rarityKey, flavor) {
  const rarity = RARITIES[rarityKey]?.label || '普通';
  const dirList = dirsFromString(dirs);
  const action = BOILER_ACTIONS[verb];
  const mag = verb === 'rotate' ? '横⇄纵' : `${n > 0 ? '+' : '−'}${Math.abs(n)}`;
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
    effect: buildEffectText(verb, mag, dirList),
    flavor: flavor || '',
    tags: [action.label],
  };
}

export const CARDS = [
  card('01', '晒纸', 2, 7, 'valve', 2, 'URDL', 'rare', '纸晒得越白，底下越有东西。'),
  card('02', '黄油卷', 5, 4, 'value', 2, 'LR', 'common', '黄油要趁热抹，老街坊要挨着坐。'),
  card('03', '炸鱼摊', 4, 5, 'value', 2, 'UD', 'common', '斗完嘴，还得添碗鱼汤。'),
  card('04', '嫩芽', 1, 5, 'rotate', 90, 'UR', 'common', '晨露只停一息，够它替谁转一次。'),
  card('05', '闹钟虫', 6, 5, 'valve', -2, 'LR', 'rare', '它一乱鸣，那条街的钟就都心慌。'),
  card('06', '谷鸟', 3, 6, 'value', -2, 'U', 'common', '偷走一秒，够它自己长一岁。'),
  card('07', '调律匠', 3, 5, 'rotate', 90, 'R', 'common', '钟表街的每一拍，都得过他这双手。'),
  card('08', '摆锤', 8, 4, 'value', 2, 'R', 'rare', '摆锤不说话，只把重量往一边放。'),
  card('09', '备忘匣', 2, 7, 'value', 2, 'URDL', 'mythic', '无主的匣子，记着四条街的旧账。'),
  card('10', '四四钟', 4, 6, 'valve', 2, 'LR', 'rare', '四点四十四分，它只敲一下。'),
  card('11', '小守宫', 5, 7, 'valve', 2, 'U', 'rare', '晒背的时候，连影子都不肯挪。'),
  card('12', '茶壶河狸', 4, 8, 'valve', 2, 'URDL', 'mythic', '壶一开，半条河都跟着冒汽。'),
  card('13', '黑猫', 5, 7, 'valve', -2, 'UD', 'rare', '它蹲在钟下，红线就自己往下掉。'),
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


/** 素版：只有单数字 2–9，没有动词/双轴/铜嘴。 */
export const PLAIN_CARDS = Array.from({ length: 8 }, (_, i) => {
  const value = i + 2;
  return {
    id: `p${value}`,
    name: `素牌 ${value}`,
    shortName: `素牌 ${value}`,
    rarity: '普通',
    rarityKey: 'common',
    value,
    row: value,
    col: value,
    base: value,
    alt: value,
    verb: 'none',
    action: 'none',
    n: 0,
    dirs: [],
    ports: [],
    keyword: '素牌',
    faceValue: String(value),
    effectShort: `单数字 ${value}`,
    effect: '素版：只有单数字；落子后按所在行、列求和，超过 14 就裁掉最大牌。',
    flavor: '',
    plain: true,
    tags: ['素牌'],
  };
});

export const PLAIN_DECK = PLAIN_CARDS.map((c) => c.id);
export const PLAIN_CARD_BY_ID = Object.fromEntries(PLAIN_CARDS.map((c) => [c.id, c]));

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

/** Phase 2：五小只伙伴牌。数值与普通素牌相同，只多一个词条。 */
export const COMPANIONS = {
  vista: { id: 'c_vista', name: '维斯塔', value: 8, trait: 'reverse', traitLabel: '逆爆', artNo: '07', flavor: '紫爪一落，线就反过来咬人。' },
  gem: { id: 'c_gem', name: '青羽', value: 3, trait: 'gem', traitLabel: '宝钻', artNo: '02', flavor: '小归小，活到最后就翻倍。' },
  ember: { id: 'c_ember', name: '克莱普西', value: 9, trait: 'ember', traitLabel: '余烬', artNo: '08', flavor: '烧成灰，也要留三点火。' },
  shield: { id: 'c_shield', name: '奥斯特', value: 6, trait: 'shield', traitLabel: '护盾', artNo: '05', flavor: '第一次裂，盾替你挡。' },
  chain: { id: 'c_chain', name: '诺蒙', value: 5, trait: 'chain', traitLabel: '连坐', artNo: '04', flavor: '我掉下去，也得拉一个。' },
};

export const COMPANION_CARDS = Object.entries(COMPANIONS).map(([key, c]) => ({
  id: c.id,
  name: c.name,
  shortName: c.name,
  rarity: '普通',
  rarityKey: 'common',
  value: c.value,
  row: c.value,
  col: c.value,
  base: c.value,
  alt: c.value,
  verb: 'none',
  action: 'none',
  n: 0,
  dirs: [],
  ports: [],
  keyword: c.traitLabel,
  trait: c.trait,
  traitLabel: c.traitLabel,
  artNo: c.artNo,
  faceValue: String(c.value),
  effectShort: `${c.traitLabel} · 单数字 ${c.value}`,
  effect: c.trait === 'reverse'
    ? '逆爆：由这张牌落子触发过载时，该线改为裁掉最小存活牌。'
    : c.trait === 'gem'
      ? '宝钻：算压力按 3 算；活到终局按 6 分算。'
      : c.trait === 'ember'
        ? '余烬：被裁时压力归 0，但终局仍计 3 分。'
        : c.trait === 'shield'
          ? '护盾：第一次将被裁时免爆一次。'
          : '连坐：被裁时，同线次大的存活牌一起被裁。',
  flavor: c.flavor,
  plain: true,
  tags: ['素牌', c.traitLabel],
}));

export const COMPANION_LIST = Object.values(COMPANIONS);
export const COMPANION_IDS = COMPANION_LIST.map((c) => c.id);

export function buildPlainDeck(companionIds = []) {
  const chosen = new Map();
  for (const id of companionIds) {
    const c = COMPANION_CARDS.find((x) => x.id === id || x.trait === id);
    if (c) chosen.set(c.value, c.id);
  }
  return Array.from({ length: 8 }, (_, i) => {
    const value = i + 2;
    return chosen.get(value) || `p${value}`;
  });
}

export const CARD_BY_ID = Object.fromEntries([...CARDS, ...WHITE_CARDS, ...PLAIN_CARDS, ...COMPANION_CARDS].map((c) => [c.id, c]));
