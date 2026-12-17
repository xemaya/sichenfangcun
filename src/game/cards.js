/**
 * 《司辰方寸》· 首批 15 张原型风物卡
 * 所有数值与效果文本均以规则书 v1.0 为准。
 */

export const RARITIES = {
  common: { label: '普通', color: '#a58d6d' },
  rare: { label: '稀有', color: '#5a8ea0' },
  mythic: { label: '神兽', color: '#c58a43' },
};

export const CARDS = [
  {
    id: '01',
    name: '齐伯的空白晒纸',
    shortName: '空白晒纸',
    rarity: '普通',
    rarityKey: 'common',
    base: 2,
    tags: ['遗言收益'],
    keyword: '留白',
    effect: '【留白】此牌免疫过载裁剪。每当此牌所在的行或列发生【过载裁剪】时，此牌永久获得 +4 点。',
    effectShort: '【留白】此牌免疫过载裁剪。每当此牌所在的行或列发生【过载裁剪】时，此牌永久获得 +4 点。',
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
    tags: ['街坊羁绊'],
    keyword: '老街坊',
    effect: '【老街坊】若同行或同列存在【胡椒婶】，两张牌各自获得 +2 点。',
    effectShort: '【老街坊】若同行或同列存在【胡椒婶】，两张牌各自获得 +2 点。',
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
    tags: ['羁绊 / 诱爆'],
    keyword: '隔街斗嘴',
    effect: '【隔街斗嘴】若同行或同列存在【巴顿叔】（不分敌我），两张牌各自 +2 点；否则落子时使相邻右侧卡牌 +1 点。',
    effectShort: '【隔街斗嘴】若同行或同列存在【巴顿叔】，两张牌各自 +2 点；否则落子时使相邻右侧卡牌 +1 点。',
    role: '羁绊与诱爆',
    flavor: '隔一条街也要斗嘴，斗完还得添碗鱼汤。',
  },
  {
    id: '04',
    name: '朝露的两叶嫩芽',
    shortName: '两叶嫩芽',
    rarity: '稀有',
    rarityKey: 'rare',
    base: 1,
    tags: ['免死保护'],
    keyword: '破晓生机',
    effect: '【破晓生机】落子时，为相邻（上下左右）的一张己方卡牌套上【露水护盾】：抵消一次过载裁剪，护盾破碎后保留原点数；本轮不会对同一股超压再次追斩。',
    effectShort: '【破晓生机】落子时，为相邻的一张己方卡牌套上【露水护盾】：抵消一次过载裁剪，护盾破碎后保留原点数；本轮不再追斩。',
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
    tags: ['过载引信'],
    keyword: '乱鸣',
    effect: '【乱鸣】落子时，使其所在横行的压力表红线永久 -2（即该横行满 12 点就会提前爆表）。',
    effectShort: '【乱鸣】落子时，使其所在横行的压力表红线永久 -2（满 12 点即会提前爆表）。',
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
    tags: ['点数转移'],
    keyword: '窃时',
    effect: '【窃时】落子时，仅吸取正上方或正下方一张敌方卡牌的 2 点重量加到自己身上（目标 -2，自身 +2）；没有敌方邻牌则不发动。',
    effectShort: '【窃时】落子时，仅吸取正上/正下一张敌方卡牌的 2 点重量（目标 -2，自身 +2）；无敌方邻牌则不发动。',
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
    tags: ['齿轮旋转'],
    keyword: '拨齿',
    effect: '【拨齿】落子时，选择相邻（上下左右）的一张卡牌，将其顺时针旋转 90°；若目标带【铜齿箭头】，其箭头加成额外 +1。',
    effectShort: '【拨齿】落子时，选择相邻的一张卡牌，将其顺时针旋转 90°；若带【铜齿箭头】，其箭头加成额外 +1。',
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
    tags: ['铜齿箭头'],
    keyword: '定向重锤 → +4',
    arrow: { initialDir: 1, bonus: 4 },
    effect: '【定向重锤 → +4】初始朝右。仅在其箭头所指向的战线额外计入 +4 点：计入横行时算 8 点，计入竖列时只算基础 4 点。',
    effectShort: '【定向重锤 → +4】初始朝右。仅在其箭头指向的战线额外计入 +4 点；垂直战线只算基础 4 点。',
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
    tags: ['废纸回收'],
    keyword: '拾遗',
    effect: '【拾遗】落子时，场上每已经存在一张被裁剪过的【空白废纸】（不分敌我），此牌便获得 +3 点。',
    effectShort: '【拾遗】落子时，场上每已存在一张【空白废纸】（不分敌我），此牌获得 +3 点。',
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
    tags: ['四四锁线'],
    keyword: '四点四十四',
    effect: '【四点四十四】落子后，若其所在横行或竖列恰好凑齐两张当前点数为 4 的牌，该战线压力表直接【焊死】（本局不再触发过载爆表）！',
    effectShort: '【四点四十四】落子后，若所在行或列恰好有两张当前点数为 4 的牌，该战线压力表直接【焊死】，本局不再爆表。',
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
    tags: ['边缘增幅'],
    keyword: '向阳日晷',
    effect: '【向阳日晷】若放置在棋盘最顶行（R1，阳光位），点数变为 7；若放置在正中心格（阴影位），点数变为 3，但永远不会被裁剪。',
    effectShort: '【向阳日晷】在顶行 R1 时点数变为 7；在正中心格时点数变为 3，但永远不会被裁剪。',
    role: '顶行抢分 · 中心钉子',
    flavor: '太阳在哪，它就在哪；再不济，缩进日晷的影子里。',
  },
  {
    id: '12',
    name: '克莱普西 · 茶壶河狸',
    shortName: '茶壶河狸',
    rarity: '神兽',
    rarityKey: 'mythic',
    base: 4,
    tags: ['压力扩容'],
    keyword: '冷水泄压',
    effect: '【冷水泄压】在场时，使其所在横行与竖列的压力表过载红线同时 +4（从 14 扩容至 18）。若此牌被裁剪，扩容立即失效并重新检定爆表！',
    effectShort: '【冷水泄压】在场时，所在横行与竖列的压力表红线同时 +4（14 → 18）。此牌被裁剪后立即失效并重新检定爆表。',
    role: '重装流基石',
    flavor: '茶壶一响，河狸先给滚烫的街头兑一壶凉水。',
  },
  {
    id: '13',
    name: '维斯塔 · 火钟黑猫',
    shortName: '火钟黑猫',
    rarity: '神兽',
    rarityKey: 'mythic',
    base: 6,
    tags: ['主动引爆'],
    keyword: '尾巴烟花',
    effect: '【尾巴烟花】落子时，在所在竖列额外塞入 3 点虚幻火星压力（仅计入爆表压力读数，不计入任何一方得分）！',
    effectShort: '【尾巴烟花】落子时，在所在竖列额外塞入 3 点虚幻火星压力（只计入爆表读数，不计入得分）。',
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
    tags: ['箭头 + 双旋'],
    keyword: '擒纵风翼 ↑ +4',
    arrow: { initialDir: 0, bonus: 4 },
    effect: '【擒纵风翼 ↑ +4】初始朝上（竖列算 8，横行算 4）。落子时，可将相邻的所有带箭头卡牌同时顺时针旋转 90°！',
    effectShort: '【擒纵风翼 ↑ +4】初始朝上。落子时，将相邻的所有带箭头卡牌同时顺时针旋转 90°。',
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
    tags: ['同行连携'],
    keyword: '三万铁链',
    effect: '【三万铁链】在场时，此牌所在横行的其余己方卡牌每张获得 +2 点；且该横行若发生过载，永远优先裁剪敌方卡牌（无视敌我谁更大，除非全为己方）。',
    effectShort: '【三万铁链】在场时，所在横行的其余己方卡牌各 +2 点；该横行过载时优先裁剪敌方卡牌（除非全为己方）。',
    role: '横行霸主',
    flavor: '一条铁链拴住街坊，三万条便拴住整条横行。',
  },
];

export const CARD_BY_ID = Object.fromEntries(CARDS.map((card) => [card.id, card]));

/**
 * 卡面视觉语汇：不再把整段规则书印在牌面上。
 * 大号数字、触发时机与图标化效果词条，让卡牌的“作用方式”一眼可读；
 * 完整规则文本仍保留在 effect 字段里，供悬停放大特写、图鉴和日志使用。
 */
export const CARD_FX = {
  '01': {
    timing: '触发',
    timingTone: 'blue',
    tokens: [
      { icon: 'shield', label: '免疫过载裁剪', value: '免裁', tone: 'teal' },
      { icon: 'burst', label: '所在行 / 列爆表', value: '+4', tone: 'gold' },
    ],
    note: '每次过载裁剪 · 永久成长',
    seal: { icon: 'burst', value: '+4', tone: 'gold' },
  },
  '02': {
    timing: '在场',
    timingTone: 'teal',
    tokens: [{ icon: 'link', label: '同行 / 列 有炸鱼摊', value: '+2', tone: 'gold' }],
    note: '两张牌各自 +2 点 · 不分敌我',
    seal: { icon: 'link', value: '+2', tone: 'gold' },
  },
  '03': {
    timing: '落子',
    timingTone: 'gold',
    tokens: [
      { icon: 'link', label: '同行 / 列 有黄油卷', value: '+2', tone: 'gold' },
      { icon: 'arrow-right', label: '否则 · 右侧相邻牌', value: '+1', tone: 'blue' },
    ],
    note: '与巴顿叔互相 +2 · 落子时生效',
    seal: { icon: 'link', value: '+2', tone: 'gold' },
  },
  '04': {
    timing: '落子',
    timingTone: 'gold',
    tokens: [{ icon: 'shield', label: '相邻己方牌', value: '护盾', tone: 'teal' }],
    note: '抵消一次裁剪 · 本轮不再追斩',
    seal: { icon: 'shield', value: '盾', tone: 'teal' },
  },
  '05': {
    timing: '落子',
    timingTone: 'gold',
    tokens: [{ icon: 'redline', label: '本行红线', value: '−2', tone: 'red' }],
    note: '永久生效 · 满 12 点即提前爆表',
    seal: { icon: 'redline', value: '−2', tone: 'red' },
  },
  '06': {
    timing: '落子',
    timingTone: 'gold',
    tokens: [
      { icon: 'steal', label: '正上 / 正下方 敌方', value: '−2', tone: 'red' },
      { icon: 'burst', label: '自身', value: '+2', tone: 'gold' },
    ],
    note: '只偷敌方 · 无敌方则不发动',
    seal: { icon: 'steal', value: '−2', tone: 'red' },
  },
  '07': {
    timing: '落子',
    timingTone: 'gold',
    tokens: [
      { icon: 'rotate', label: '相邻牌 顺时针', value: '90°', tone: 'blue' },
      { icon: 'arrow-right', label: '若带铜齿箭头', value: '+1', tone: 'gold' },
    ],
    note: '箭头加成永久 +1 · 可选跳过拨齿',
    seal: { icon: 'rotate', value: '90°', tone: 'blue' },
  },
  '08': {
    timing: '在场',
    timingTone: 'blue',
    tokens: [{ icon: 'arrow-right', label: '箭头所指的那条战线', value: '+4', tone: 'blue' }],
    note: '初始朝右 · 横行 8 / 竖列 4',
    seal: { icon: 'arrow-right', value: '+4', tone: 'blue' },
  },
  '09': {
    timing: '落子',
    timingTone: 'gold',
    tokens: [{ icon: 'ash', label: '每张已有空白废纸', value: '+3', tone: 'gold' }],
    note: '不分敌我 · 之后产生的不算',
    seal: { icon: 'ash', value: '+3', tone: 'gold' },
  },
  '10': {
    timing: '落子',
    timingTone: 'gold',
    tokens: [{ icon: 'four', label: '所在行 / 列 恰好两张 4', value: '焊死', tone: 'teal' }],
    note: '本局不再触发过载爆表',
    seal: { icon: 'four', value: '焊', tone: 'teal' },
  },
  '11': {
    timing: '在场',
    timingTone: 'gold',
    tokens: [
      { icon: 'sun', label: '顶行 R1', value: '7', tone: 'gold' },
      { icon: 'center', label: '正中心格', value: '3 免裁', tone: 'teal' },
    ],
    note: '其余位置 5 点 · 中心永不被裁',
    seal: { icon: 'sun', value: '7/3', tone: 'gold' },
  },
  '12': {
    timing: '在场',
    timingTone: 'teal',
    tokens: [{ icon: 'redline', label: '所在行 / 列红线', value: '+4', tone: 'teal' }],
    note: '被裁后立即失效 · 重新检爆',
    seal: { icon: 'redline', value: '+4', tone: 'teal' },
  },
  '13': {
    timing: '落子',
    timingTone: 'gold',
    tokens: [{ icon: 'flame', label: '所在竖列 · 火星压力', value: '+3', tone: 'red' }],
    note: '只计入过载压力 · 不计入得分',
    seal: { icon: 'flame', value: '+3', tone: 'red' },
  },
  '14': {
    timing: '落子',
    timingTone: 'gold',
    tokens: [
      { icon: 'arrow-up', label: '箭头所指的那条战线', value: '+4', tone: 'blue' },
      { icon: 'rotate', label: '相邻所有箭头牌', value: '90°', tone: 'teal' },
    ],
    note: '初始朝上 · 竖列 8 / 横行 4',
    seal: { icon: 'arrow-up', value: '+4', tone: 'blue' },
  },
  '15': {
    timing: '在场',
    timingTone: 'teal',
    tokens: [
      { icon: 'chain', label: '本行其余己方牌', value: '+2', tone: 'gold' },
      { icon: 'enemy', label: '本行过载时', value: '先裁敌', tone: 'red' },
    ],
    note: '无视点数大小 · 无敌方时裁己方',
    seal: { icon: 'chain', value: '+2', tone: 'gold' },
  },
};

for (const card of CARDS) card.fx = CARD_FX[card.id];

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
