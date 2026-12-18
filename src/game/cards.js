/**
 * 《司辰方寸》· 4:44 — 蒸汽管路版 15 张原型风物
 *
 * 炼金术式的“零文字卡面”：
 *  - base      左上角的压印气压值
 *  - action    右上角锅炉动作徽记（5 种母类之一）
 *  - ports     四边铜嘴（1~4 个），顺时针旋转 90° 后方向随之转动
 *  - bias      定向偏压（仅摆锤守卫 / 零号肥鸟）
 * 规则的完整文字只出现在图鉴 / 悬停特写 / 规则书里，不印在卡面上。
 */

export const RARITIES = {
  common: { label: '普通', color: '#a58d6d' },
  rare: { label: '稀有', color: '#5a8ea0' },
  mythic: { label: '神兽', color: '#c58a43' },
};

/** 五大“蒸汽锅炉动作”母类。颜色与图标全游戏统一。 */
export const BOILER_ACTIONS = {
  boost: { label: '增压', en: 'Boost / Inject', glyph: '▲', color: '#e79a5d', border: 'rgba(231,154,93,.8)', bg: '#3a2417' },
  siphon: { label: '抽压', en: 'Siphon / Drain', glyph: '▼', color: '#c898e0', border: 'rgba(200,152,224,.8)', bg: '#2b1c34' },
  valve: { label: '调阀', en: 'Valve / Limit', glyph: '⚙', color: '#87c7b6', border: 'rgba(135,199,182,.8)', bg: '#17332c' },
  shift: { label: '拨向', en: 'Shift / Wrench', glyph: '↻', color: '#91cbe3', border: 'rgba(145,203,227,.8)', bg: '#16303c' },
  relief: { label: '泄压', en: 'Relief / Seal', glyph: '❖', color: '#ecd9b1', border: 'rgba(236,217,177,.8)', bg: '#332b20' },
};

export const PORT_ORDER = ['up', 'right', 'down', 'left'];
export const PORT_SYMBOL = { up: '↑', right: '→', down: '↓', left: '←' };

export const CARDS = [
  {
    id: '01',
    name: '齐伯的空白晒纸',
    shortName: '空白晒纸',
    rarity: '普通',
    rarityKey: 'common',
    base: 2,
    action: 'relief',
    faceValue: '+3',
    ports: ['up', 'right', 'down', 'left'],
    tags: ['余压'],
    keyword: '余压',
    effect: '【余压 +3】此牌免疫裁剪。与它的指示标相邻的卡牌每有一张在爆表中被裁成空白废纸，此牌永久 +3 点。',
    effectShort: '免疫裁剪；指示标相邻的牌每被裁一张，此牌永久 +3。',
    role: '自爆流核心 · 越炸越厚',
    flavor: '齐伯总说：纸晒得越白，底下越有东西。',
  },
  {
    id: '02',
    name: '巴顿叔的黄油卷',
    shortName: '黄油卷',
    rarity: '普通',
    rarityKey: 'common',
    base: 5,
    action: 'boost',
    faceValue: '+2',
    ports: ['left', 'right'],
    tags: ['增压'],
    keyword: '增压',
    effect: '【增压 +2】在场光环：使左右指示标相邻的己方牌各 +2 点；被旋转 90° 后，连携方向随卡面转动。',
    effectShort: '在场：左右指示标相邻的己方牌各 +2 点；旋转后方向随卡面转动。',
    role: '扎实占线 · 小心被撑爆',
    flavor: '黄油要趁热抹，老街坊要挨着坐。',
  },
  {
    id: '03',
    name: '胡椒婶的炸鱼摊',
    shortName: '炸鱼摊',
    rarity: '普通',
    rarityKey: 'common',
    base: 4,
    action: 'boost',
    faceValue: '+2',
    ports: ['up', 'down'],
    tags: ['增压'],
    keyword: '增压',
    effect: '【增压 +2】落子喷气：使上下指示标相邻的每张卡牌（不分敌我）永久 +2 点。',
    effectShort: '落子：上下指示标相邻的卡牌（不分敌我）永久 +2 点。',
    role: '落子喷气 · 连友军都能灌爆',
    flavor: '隔一条街也要斗嘴，斗完还得添碗鱼汤。',
  },
  {
    id: '04',
    name: '朝露的两叶嫩芽',
    shortName: '两叶嫩芽',
    rarity: '稀有',
    rarityKey: 'rare',
    base: 1,
    action: 'relief',
    faceValue: '栓',
    ports: ['up', 'right'],
    tags: ['固封'],
    keyword: '固封',
    effect: '【固封 · 栓】落子扣栓：为上方与右方指示标相邻的己方牌各扣上一枚【防爆栓】——抵消一次爆表裁剪。',
    effectShort: '落子：上方与右方相邻己方牌各得一枚防爆栓（抵消一次裁剪）。',
    role: '大哥保镖',
    flavor: '晨露只停一息，够它替谁挡一次裁剪。',
  },
  {
    id: '05',
    name: '催命闹钟虫',
    shortName: '闹钟虫',
    rarity: '普通',
    rarityKey: 'common',
    base: 6,
    action: 'valve',
    faceValue: '−2',
    ports: ['left', 'right'],
    tags: ['调阀'],
    keyword: '限阀',
    effect: '【限阀 −2】落子改表：左右横标连通本横行压力表，使本横行过载红线永久 −2（12 点即爆）。',
    effectShort: '落子：本横行红线永久 −2，12 点即爆。',
    role: '过载引信',
    flavor: '它一乱鸣，那条街的钟就都跟着心慌。',
  },
  {
    id: '06',
    name: '偷秒谷鸟',
    shortName: '偷秒谷鸟',
    rarity: '普通',
    rarityKey: 'common',
    base: 3,
    action: 'siphon',
    faceValue: '2',
    ports: ['up'],
    tags: ['抽压'],
    keyword: '抽压',
    effect: '【抽压 · 2】落子虹吸：从正上方指示标相邻的敌方牌抽走 2 点气压加到自身（目标 −2，自身 +2）。无敌方则不发动。',
    effectShort: '落子：正上方相邻敌方牌 −2，自身 +2；无敌方则不发动。',
    role: '篡改“谁是最大牌”',
    flavor: '偷来的两秒，够一只鸟换一身羽毛。',
  },
  {
    id: '07',
    name: '钟表街老调律匠',
    shortName: '老调律匠',
    rarity: '普通',
    rarityKey: 'common',
    base: 3,
    action: 'shift',
    faceValue: '90°',
    ports: ['right'],
    tags: ['拨向'],
    keyword: '拨向',
    effect: '【拨向 90°】落子拧阀：将右侧指示标相邻的一张牌顺时针旋转 90°，并使其基础气压永久 +1。',
    effectShort: '落子：右侧相邻牌顺时针旋转 90°，且永久 +1 点。',
    role: '拧齿流发动机',
    flavor: '拨正一齿，整条街的因果都要跟着拐弯。',
  },
  {
    id: '08',
    name: '老街摆锤守卫',
    shortName: '摆锤守卫',
    rarity: '稀有',
    rarityKey: 'rare',
    base: 4,
    action: 'boost',
    faceValue: '+4',
    ports: ['right'],
    bias: { dir: 'right', value: 4 },
    tags: ['偏压'],
    keyword: '偏压',
    effect: '【偏压 +4】在场定向偏压：指示标指向横轴时，本横行结算额外 +4 点（算 8 点）；被旋转后偏向切换至纵列，纵列只算基础 4 点。',
    effectShort: '在场：指示标偏向的战线额外 +4；被旋转后改偏另一轴。',
    role: '一鱼两吃 · 横行重锤',
    flavor: '摆锤不问方向，只认自己砸下去的那条线。',
  },
  {
    id: '09',
    name: '无主黄铜备忘匣',
    shortName: '黄铜备忘匣',
    rarity: '普通',
    rarityKey: 'common',
    base: 2,
    action: 'siphon',
    faceValue: '+3',
    ports: ['up', 'right', 'down', 'left'],
    tags: ['抽压'],
    keyword: '抽压',
    effect: '【抽压 +3】落子收容：四个指示标方向上每相邻一张已裁的空白废纸，此牌便吸收 +3 点（最高可长成 14 点）。',
    effectShort: '落子：四向相邻每有一张空白废纸，自身 +3 点。',
    role: '残局收割者',
    flavor: '被裁掉的纸没有白费，匣子替它们记着数。',
  },
  {
    id: '10',
    name: '西堤四四街钟',
    shortName: '四四街钟',
    rarity: '稀有',
    rarityKey: 'rare',
    base: 4,
    action: 'relief',
    faceValue: '锁',
    ports: ['left', 'right'],
    tags: ['固封'],
    keyword: '固封',
    effect: '【固封 · 锁】焊死安全阀：落子时，若本横行总气压恰好为 8 或 12（4 的倍数），永久锁死本横行压力表，本局不再爆表。',
    effectShort: '落子：本横行总气压恰为 8 或 12 时，永久焊死本横行压力表。',
    role: '四四流核心',
    flavor: '四时四十四分，西堤的钟一齐把自己焊进了时间里。',
  },
  {
    id: '11',
    name: '诺蒙 · 晒背小守宫',
    shortName: '晒背小守宫',
    rarity: '神兽',
    rarityKey: 'mythic',
    base: 5,
    action: 'boost',
    faceValue: '+2',
    ports: ['up'],
    tags: ['增压'],
    keyword: '增压',
    effect: '【增压 +2】边界感应：若上方指示标顶到棋盘上边框（即位于 R1 顶行），自身回响 +2 点（变 7 点），并获得一次防爆栓（免裁一次）。',
    effectShort: '上方指示标顶到 R1 上边框时 +2 点，并获得一次防爆栓。',
    role: '顶行抢分 · 上边框感应',
    flavor: '太阳在哪，它就在哪；再不济，缩进日晷的影子里。',
  },
  {
    id: '12',
    name: '克莱普西 · 茶壶河狸',
    shortName: '茶壶河狸',
    rarity: '神兽',
    rarityKey: 'mythic',
    base: 4,
    action: 'valve',
    faceValue: '+4',
    ports: ['up', 'right', 'down', 'left'],
    tags: ['调阀'],
    keyword: '扩阀',
    effect: '【扩阀 +4】在场十字扩容：横竖四标全通，在场时使所在横行与竖列压力表红线同时 +4（扩容至 18 点）。',
    effectShort: '在场：所在横行与竖列红线同时 +4。',
    role: '重装流基石',
    flavor: '茶壶一响，河狸先给滚烫的街头兑一壶凉水。',
  },
  {
    id: '13',
    name: '维斯塔 · 火钟黑猫',
    shortName: '火钟黑猫',
    rarity: '神兽',
    rarityKey: 'mythic',
    base: 5,
    action: 'boost',
    faceValue: '虚+3',
    ports: ['up', 'down'],
    tags: ['增压'],
    keyword: '增压',
    effect: '【增压 · 虚+3】落子塞火：上下竖标连通本纵列压力表，向本纵列打入 +3 点虚火气压（只撑爆压力表，不计入得分）。',
    effectShort: '落子：本纵列压力表 +3 点虚火压力（不计入得分）。',
    role: '竖列刺客 · 自带引信',
    flavor: '尾巴一翘，三颗火星正好落在你的算盘上。',
  },
  {
    id: '14',
    name: '青羽 · 零号肥鸟',
    shortName: '零号肥鸟',
    rarity: '神兽',
    rarityKey: 'mythic',
    base: 4,
    action: 'shift',
    faceValue: '+4',
    ports: ['up', 'left', 'right'],
    bias: { dir: 'up', value: 4 },
    tags: ['拨向'],
    keyword: '拨向',
    effect: '【拨向 +4】朝上自带 +4 点纵列偏压。落子瞬间，将上、左、右三个指示标相邻的所有卡牌同时顺时针旋转 90°！',
    effectShort: '朝上自带 +4 纵列偏压；落子时上、左、右相邻的牌全部顺时针旋转 90°。',
    role: '拧齿流王牌',
    flavor: '它一振翅，满盘齿轮都先听它的风。',
  },
  {
    id: '15',
    name: '卢卡斯的铁链连船',
    shortName: '铁链连船',
    rarity: '稀有',
    rarityKey: 'rare',
    base: 3,
    action: 'relief',
    faceValue: '甩',
    ports: ['left', 'right'],
    tags: ['固封'],
    keyword: '固封',
    effect: '【固封 · 甩压】在场横连：左右相邻己方牌各 +1；所在战线过载时，蒸汽顺铁链排向对面，强制优先裁剪敌方卡牌。',
    effectShort: '在场：左右相邻己方牌各 +1；所在战线过载时优先裁剪敌方。',
    role: '横行霸主',
    flavor: '一条铁链拴住街坊，三万条便拴住整条横行。',
  },
];

/**
 * 白牌试验：只有数字，没有异能、铜嘴、动作与稀有度。
 * 用来验证最基础的「六线检压 + 裁最高 + 九格终局」是否成立。
 */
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
    name: `白牌 ${hi}/${lo}`,
    shortName: `白牌 ${hi}/${lo}`,
    rarity: '普通',
    rarityKey: 'common',
    base: hi,
    alt: lo,
    action: 'boost',
    faceValue: `${hi}/${lo}`,
    ports: [],
    tags: ['白牌'],
    keyword: '双面数字',
    plain: true,
    effect: `白牌试验：横放 ${hi} 点，纵放 ${lo} 点；落子前可旋转切换。`,
    effectShort: `横放 ${hi} / 纵放 ${lo}，落子前可旋转。`,
    role: '白牌试验',
    flavor: '',
  };
});

export const WHITE_DECK = WHITE_CARDS.map((c) => c.id);

export const CARD_BY_ID = Object.fromEntries([...CARDS, ...WHITE_CARDS].map((card) => [card.id, card]));

export const RECOMMENDED_DECK = ['01', '02', '03', '05', '06', '08', '13', '14'];
export const AI_RECOMMENDED_DECK = ['04', '07', '09', '10', '11', '12', '15', '08'];

export function getCard(id) {
  const card = CARD_BY_ID[id];
  if (!card) throw new Error(`未知卡牌：${id}`);
  return card;
}

export function validateDeck(deck) {
  if (!Array.isArray(deck) || deck.length !== 8) return { ok: false, reason: '卡组必须恰好为 8 张牌' };
  const unique = new Set(deck);
  if (unique.size !== deck.length) return { ok: false, reason: '同名卡限带 1 张' };
  for (const id of deck) if (!CARD_BY_ID[id]) return { ok: false, reason: `未知卡牌：${id}` };
  return { ok: true };
}
