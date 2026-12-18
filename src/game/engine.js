/**
 * 《司辰方寸》规则状态机
 * ------------------------------------------------------------
 * 设计约束：
 *  - 引擎函数全部为纯函数：接收 state，返回新的 state；绝不修改入参。
 *  - 每次落子固定按「落子 → On-Play → 焊表 → 爆表级联」推进，事件带快照供演出使用。
 *  - 没有回合外响应。所有结算确定性可复现。
 *
 * 坐标：cell = row * 3 + col，row/col 均为 0..2（界面显示为 R1~R3 / C1~C3）。
 * 战线：r0,r1,r2（横行）与 c0,c1,c2（纵列）。
 */
import { CARD_BY_ID, getCard, validateDeck } from './cards.js';

export const COLORS = ['red', 'blue'];
export const LINE_IDS = ['r0', 'r1', 'r2', 'c0', 'c1', 'c2'];
export const BASE_THRESHOLD = 14;
export const ARROW_BONUS_BASE = 4;

export const LINE_META = Object.freeze({
  r0: { type: 'row', index: 0, label: 'R1 横行', short: 'R1' },
  r1: { type: 'row', index: 1, label: 'R2 横行', short: 'R2' },
  r2: { type: 'row', index: 2, label: 'R3 横行', short: 'R3' },
  c0: { type: 'col', index: 0, label: 'C1 纵列', short: 'C1' },
  c1: { type: 'col', index: 1, label: 'C2 纵列', short: 'C2' },
  c2: { type: 'col', index: 2, label: 'C3 纵列', short: 'C3' },
});

const ORTH = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
];
const VERTICAL = [
  [-1, 0],
  [1, 0],
];

export const cellRow = (cell) => Math.floor(cell / 3);
export const cellCol = (cell) => cell % 3;
export const otherColor = (color) => (color === 'red' ? 'blue' : 'red');
export const rowLine = (row) => `r${row}`;
export const colLine = (col) => `c${col}`;
export const cellLabel = (cell) => `R${cellRow(cell) + 1}C${cellCol(cell) + 1}`;

function clone(value) {
  return structuredClone(value);
}

export function shuffle(list, rng = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function makeRng(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function createEmptyLines() {
  return {
    r0: { weld: false, alarm: 0, clamp: 0 },
    r1: { weld: false, alarm: 0, clamp: 0 },
    r2: { weld: false, alarm: 0, clamp: 0 },
    c0: { weld: false, clamp: 0, spark: 0 },
    c1: { weld: false, clamp: 0, spark: 0 },
    c2: { weld: false, clamp: 0, spark: 0 },
  };
}

/**
 * 新开一局：红方固定先手；蓝方持黄铜微调夹。
 * @param {string[]} redDeck 8 张卡组
 * @param {string[]} blueDeck 8 张卡组
 * @param {{rng?:()=>number, redHand?:string[], blueHand?:string[]}} options
 */
export function createGame(redDeck, blueDeck, options = {}) {
  for (const [label, deck] of [['红方', redDeck], ['蓝方', blueDeck]]) {
    const check = validateDeck(deck);
    if (!check.ok) throw new Error(`${label}卡组不合法：${check.reason}`);
  }
  const rng = options.rng ?? Math.random;
  const variant = options.variant === 'white' ? 'white' : 'classic';
  const draw = (deck, forced) => {
    if (forced) {
      if (forced.length !== 5 || new Set(forced).size !== 5 || forced.some((id) => !deck.includes(id))) {
        throw new Error('预设起手牌必须是对应卡组中的 5 张不同卡牌');
      }
      return [...forced];
    }
    return shuffle(deck, rng).slice(0, 5);
  };
  const redHand = draw(redDeck, options.redHand);
  const blueHand = draw(blueDeck, options.blueHand);
  return {
    version: 1,
    variant,
    status: 'playing',
    phase: 'playing',
    turn: 'red',
    turnNo: 1,
    board: Array(9).fill(null),
    hands: { red: redHand, blue: blueHand },
    decks: {
      red: redDeck.filter((id) => !redHand.includes(id)),
      blue: blueDeck.filter((id) => !blueHand.includes(id)),
    },
    lines: createEmptyLines(),
    clamp: { owner: 'blue', available: variant !== 'white', line: null, value: 0 },
    result: null,
  };
}

/* ------------------------------------------------------------------ */
/* 邻接与数值                                                            */
/* ------------------------------------------------------------------ */

export function neighborCells(cell, dirs = ORTH) {
  const r = cellRow(cell);
  const c = cellCol(cell);
  const out = [];
  for (const [dr, dc] of dirs) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr >= 0 && nr < 3 && nc >= 0 && nc < 3) out.push(nr * 3 + nc);
  }
  return out;
}

export const orthCells = (cell) => neighborCells(cell, ORTH);
export const verticalCells = (cell) => neighborCells(cell, VERTICAL);
export const lineCells = (lid) => {
  const meta = LINE_META[lid];
  if (!meta) throw new Error(`未知战线：${lid}`);
  return meta.type === 'row' ? [0, 1, 2].map((c) => meta.index * 3 + c) : [0, 1, 2].map((r) => r * 3 + meta.index);
};
export const cellLines = (cell) => [rowLine(cellRow(cell)), colLine(cellCol(cell))];

export const isActive = (inst) => Boolean(inst) && inst.blank !== true;
export const isAlive = isActive;

/** 方向口诀：顺时针顺序固定为 上 → 右 → 下 → 左。 */
export const DIRECTIONS = ['up', 'right', 'down', 'left'];
export const DIR_VECTOR = { up: [-1, 0], right: [0, 1], down: [1, 0], left: [0, -1] };

export function rotateDirection(dir, rotation = 0) {
  const i = DIRECTIONS.indexOf(dir);
  if (i < 0) return dir;
  const r = ((rotation % 4) + 4) % 4;
  return DIRECTIONS[(i + r) % 4];
}

/** 把 inst 的基础四边端口按当前 rotation 转成实际朝向。 */
export function cardPorts(inst) {
  if (!inst) return [];
  const card = getCard(inst.cardId);
  return (card.ports || []).map((dir) => rotateDirection(dir, inst.rotation || 0));
}

export function directionAxis(dir) {
  return dir === 'left' || dir === 'right' ? 'h' : 'v';
}

export function portsOnAxis(ports, axis) {
  return ports.some((dir) => directionAxis(dir) === axis);
}

/** 从 cell 沿一个方向走一格；越界返回 -1。 */
export function portNeighbor(cell, dir) {
  const v = DIR_VECTOR[dir];
  if (!v) return -1;
  const row = cellRow(cell) + v[0];
  const col = cellCol(cell) + v[1];
  if (row < 0 || row > 2 || col < 0 || col > 2) return -1;
  return row * 3 + col;
}

/** 两张相邻格之间，从 from 指向 to 的方向；不相邻返回 null。 */
export function directionFromTo(from, to) {
  const dr = cellRow(to) - cellRow(from);
  const dc = cellCol(to) - cellCol(from);
  for (const dir of DIRECTIONS) {
    if (DIR_VECTOR[dir][0] === dr && DIR_VECTOR[dir][1] === dc) return dir;
  }
  return null;
}

/** 11 · 守宫：上方指示标顶到 R1 上边框时，边界感应生效。 */
export function topBoundaryActive(cell, inst) {
  return Boolean(inst && isActive(inst) && inst.cardId === '11' && cellRow(cell) === 0 && cardPorts(inst).includes('up'));
}

/** 卡牌在指定战线上的当前点数（含光环、偏压与旋转后的端口朝向）。 */
export function cardValueInLine(state, cell, inst, lid) {
  if (!inst || inst.blank) return 0;
  const card = getCard(inst.cardId);
  const meta = LINE_META[lid];
  let value = card.plain
    ? cardFaceValue(inst)
    : card.base + (inst.bonus || 0) - (inst.drain || 0);

  // 11 · 守宫：R1 顶行 + 上方端口真的朝上时，回响 +2。
  if (topBoundaryActive(cell, inst)) value += 2;

  // 02 增压光环 +2 / 15 铁链巨口 +1：只惠及“指示标相邻的己方牌”。
  // 端口随卡牌旋转；所以扳手可以把它的加成方向拧到任何一边。
  for (let src = 0; src < 9; src++) {
    const from = state.board[src];
    if (!isActive(from) || from.owner !== inst.owner) continue;
    const rate = from.cardId === '02' ? 2 : from.cardId === '15' ? 1 : 0;
    if (!rate) continue;
    if (cardPorts(from).some((dir) => portNeighbor(src, dir) === cell)) value += rate;
  }

  // 08 / 14 偏压：偏压方向随卡牌旋转，只在同轴的战线里额外计入。
  if (card.bias) {
    const biasDir = rotateDirection(card.bias.dir, inst.rotation || 0);
    if (directionAxis(biasDir) === (meta.type === 'row' ? 'h' : 'v')) value += card.bias.value;
  }

  return Math.max(0, value);
}

/** 该牌是否免疫裁剪（仅 01 留白；11 的一次性保护走防爆栓）。空白废纸也不再被裁。 */
export function isProtected(state, cell, inst = state.board[cell]) {
  if (!inst) return false;
  if (inst.blank) return true;
  if (inst.cardId === '01') return true;
  return false;
}

/** 计算一条战线的完整压力、归属分与阈值。 */
export function computeLineData(state, lid) {
  const meta = LINE_META[lid];
  if (!meta) throw new Error(`未知战线：${lid}`);
  const cells = lineCells(lid);
  const lineState = state.lines[lid];
  const cards = [];
  let red = 0;
  let blue = 0;
  let expanders = 0;
  for (const cell of cells) {
    const inst = state.board[cell];
    if (!inst) continue;
    // 12 · 河狸：只在它当前端口覆盖的轴上扩容（十字四标 = 横竖都加）。
    if (
      isActive(inst) &&
      inst.cardId === '12' &&
      portsOnAxis(cardPorts(inst), meta.type === 'row' ? 'h' : 'v')
    ) {
      expanders += 1;
    }
    const value = cardValueInLine(state, cell, inst, lid);
    if (!inst.blank) {
      if (inst.owner === 'red') red += value;
      else blue += value;
    }
    cards.push({ cell, uid: inst.uid, cardId: inst.cardId, owner: inst.owner, value, blank: Boolean(inst.blank) });
  }
  const spark = meta.type === 'col' ? lineState.spark || 0 : 0;
  const clamp = lineState.clamp || 0;
  const baseThreshold = BASE_THRESHOLD - (meta.type === 'row' ? lineState.alarm || 0 : 0);
  const threshold = baseThreshold + 4 * expanders;
  const total = red + blue + spark + clamp;
  const weld = Boolean(lineState.weld);
  // 15 · 铁链：端口必须覆盖这条线的轴（横标→横行；竖标→纵列；四边都有→双轴）。
  // 若只有一方有铁链，爆表时强制先裁另一方；双方都有铁链则没有强制。
  const chainOwners = [];
  for (const cell of cells) {
    const inst = state.board[cell];
    if (!isActive(inst) || inst.cardId !== '15' || !portsOnAxis(cardPorts(inst), meta.type === 'row' ? 'h' : 'v')) continue;
    if (!chainOwners.includes(inst.owner)) chainOwners.push(inst.owner);
  }
  const hasChain = chainOwners.length > 0;
  return {
    id: lid,
    type: meta.type,
    index: meta.index,
    label: meta.label,
    short: meta.short,
    cells,
    cards,
    red,
    blue,
    spark,
    clamp,
    expanders,
    baseThreshold,
    threshold,
    total,
    weld,
    hasChain,
    chainOwners,
    overloaded: !weld && total > threshold,
    overage: total - threshold,
  };
}

export function computeAllLines(state) {
  return Object.fromEntries(LINE_IDS.map((lid) => [lid, computeLineData(state, lid)]));
}

/** 牌面当前的有效点数：白牌按朝向取横/纵两面，经典牌含永久加成与抽压。 */
export function cardFaceValue(inst) {
  if (!inst) return 0;
  const card = getCard(inst.cardId);
  if (card.plain) {
    const alt = card.alt ?? card.base;
    return (inst.rotation || 0) % 2 === 0 ? card.base : alt;
  }
  return Math.max(0, card.base + (inst.bonus || 0) - (inst.drain || 0));
}

/** 终局计分用的一张牌“身价”：经典取横/竖较高，白牌取当前朝向的数字。 */
export function cardPoints(state, cell, inst = state.board[cell]) {
  if (!inst || inst.blank) return 0;
  if (state.variant === 'white') return cardFaceValue(inst);
  return Math.max(
    cardValueInLine(state, cell, inst, rowLine(cellRow(cell))),
    cardValueInLine(state, cell, inst, colLine(cellCol(cell))),
  );
}

/** 实时点数：双方存活牌的当前身价之和，用于顶部计数器。 */
export function livePoints(state) {
  let red = 0;
  let blue = 0;
  for (let cell = 0; cell < 9; cell++) {
    const inst = state.board[cell];
    if (!isActive(inst)) continue;
    const p = cardPoints(state, cell, inst);
    if (inst.owner === 'red') red += p;
    else blue += p;
  }
  return { red, blue, total: red + blue };
}

/** 实时战线比分（仅用于详情展示，不再决定胜负）。 */
export function liveTally(state) {
  const lines = computeAllLines(state);
  let redLines = 0;
  let blueLines = 0;
  for (const lid of LINE_IDS) {
    const d = lines[lid];
    if (d.red > d.blue) redLines += 1;
    else if (d.blue > d.red) blueLines += 1;
  }
  return { redLines, blueLines, lines };
}

/**
 * 终局裁定：只比盘面存活牌的“身价总和”。
 *  - 经典：每张牌取横/竖较高身价；
 *  - 白牌：每张牌取当前朝向的数字。
 * 战线胜负只用于压力表展示，不再决定胜负；点数相同则作和。
 */
export function computeFinalScores(state) {
  const variant = state.variant === 'white' ? 'white' : 'classic';
  const lines = {};
  let redLines = 0;
  let blueLines = 0;
  for (const lid of LINE_IDS) {
    const d = computeLineData(state, lid);
    let winner = null;
    if (d.red > d.blue) {
      winner = 'red';
      redLines += 1;
    } else if (d.blue > d.red) {
      winner = 'blue';
      blueLines += 1;
    }
    lines[lid] = { ...d, winner };
  }
  let redTotal = 0;
  let blueTotal = 0;
  for (let cell = 0; cell < 9; cell++) {
    const inst = state.board[cell];
    if (!isActive(inst)) continue;
    const value = cardPoints(state, cell, inst);
    if (inst.owner === 'red') redTotal += value;
    else blueTotal += value;
  }
  let winner = null;
  let decidedBy = 'points';
  if (redTotal > blueTotal) winner = 'red';
  else if (blueTotal > redTotal) winner = 'blue';
  else {
    winner = 'draw';
    decidedBy = 'draw';
  }
  return { lines, redLines, blueLines, redTotal, blueTotal, winner, decidedBy, variant };
}

/* ------------------------------------------------------------------ */
/* 裁剪 / 爆表                                                          */
/* ------------------------------------------------------------------ */

function blankInstance(inst) {
  inst.blank = true;
  inst.bonus = 0;
  inst.drain = 0;
  inst.shield = 0;
  inst.rotation = 0;
}

function cuttable(lineData, state) {
  const meta = LINE_META[lineData.id];
  let pool = lineData.cards.filter((c) => {
    const inst = state.board[c.cell];
    return inst && !inst.blank && !isProtected(state, c.cell, inst);
  });
  // 15 · 铁链：这条线只有一方有铁链时，只要线上存在可裁的敌方牌，就先裁敌方。
  if (lineData.chainOwners.length === 1 && pool.length > 0) {
    const enemies = pool.filter((c) => c.owner !== lineData.chainOwners[0]);
    if (enemies.length > 0) pool = enemies;
  }
  return pool;
}

function orderedLines(focus = []) {
  const out = [];
  for (const lid of focus) if (LINE_IDS.includes(lid) && !out.includes(lid)) out.push(lid);
  for (const lid of LINE_IDS) if (!out.includes(lid)) out.push(lid);
  return out;
}

function findNextBurst(state, focus, stalled) {
  for (const lid of orderedLines(focus)) {
    if (stalled.has(lid)) continue;
    const d = computeLineData(state, lid);
    if (!d.overloaded) continue;
    const pool = cuttable(d, state);
    if (pool.length === 0) {
      // 整条线只剩免裁牌：不会发生实际裁剪，也不重复触发 01 的留白。
      stalled.add(lid);
      continue;
    }
    return { lid, data: d, pool };
  }
  return null;
}

function settleBursts(state, focus, steps, trace) {
  const stalled = new Set();
  let guard = 0;
  while (true) {
    if (++guard > 80) throw new Error('过载结算超过安全上限，状态机已中止');
    const next = findNextBurst(state, focus, stalled);
    if (!next) break;
    const { lid, data, pool } = next;
    const maxValue = Math.max(...pool.map((c) => c.value));
    const selected = pool.filter((c) => c.value === maxValue);

    const cutCells = [];
    const shieldCells = [];
    const cutUids = [];
    const shieldedUids = [];
    for (const item of selected) {
      const inst = state.board[item.cell];
      if (!inst) continue;
      if (inst.shield > 0) {
        inst.shield -= 1;
        shieldCells.push(item.cell);
        shieldedUids.push(inst.uid);
      } else {
        blankInstance(inst);
        cutCells.push(item.cell);
        cutUids.push(inst.uid);
      }
    }

    // 防爆栓挡下裁剪后，同一股超压不能在本轮结算中立刻再斩它一次。
    // 该线本轮挂起；下一次落子 / 用夹会开启新的结算轮，再重新检定。
    if (shieldCells.length > 0 && cutCells.length === 0) stalled.add(lid);


    // 01 · 余压：四个端口方向每有一张牌在本次爆表中被裁，自身永久 +3。
    // （同一张 01 若邻接两张被裁牌，就结算两次 +3。）
    const buffedByCell = new Map();
    for (const cutCell of cutCells) {
      for (const neighbor of orthCells(cutCell)) {
        const paper = state.board[neighbor];
        if (!isActive(paper) || paper.cardId !== '01') continue;
        const dir = directionFromTo(neighbor, cutCell);
        if (!dir || !cardPorts(paper).includes(dir)) continue;
        paper.bonus += 3;
        const prev = buffedByCell.get(neighbor);
        if (prev) prev.amount += 3;
        else buffedByCell.set(neighbor, { cell: neighbor, uid: paper.uid, amount: 3 });
      }
    }
    const buffed = [...buffedByCell.values()];

    const event = {
      type: 'burst',
      line: lid,
      pressure: data.total,
      threshold: data.threshold,
      maxValue,
      cutUids,
      cutCells,
      shieldedUids,
      shieldCells,
      buffed,
    };
    // 以事件形式记录“某个 01 在本步因爆表成长”，方便动画与日志读取。
    if (trace) steps.push({ kind: 'burst', line: lid, state: clone(state), events: [event] });
  }
}

/* ------------------------------------------------------------------ */
/* On-Play 异能                                                          */
/* ------------------------------------------------------------------ */

function resolveOnPlay(state, cell, actor, events) {
  const inst = state.board[cell];
  const cardId = inst.cardId;
  const ports = cardPorts(inst);
  const row = cellRow(cell);
  const col = cellCol(cell);

  // 铜嘴指哪打哪：这里只按当前端口方向枚举邻居，不再有“选目标”的停顿。
  switch (cardId) {
    case '03': {
      // 增压 · 落子喷气：指向的邻居（不分敌我）各 +2。
      for (const dir of ports) {
        const target = portNeighbor(cell, dir);
        const targetInst = target >= 0 ? state.board[target] : null;
        if (!isActive(targetInst)) continue;
        targetInst.bonus += 2;
        events.push({
          type: 'inject',
          uid: inst.uid,
          cell,
          targetUid: targetInst.uid,
          targetCell: target,
          amount: 2,
          direction: dir,
        });
      }
      break;
    }
    case '04': {
      // 固封 · 落子扣栓：指向的己方邻居各得一枚防爆栓。
      for (const dir of ports) {
        const target = portNeighbor(cell, dir);
        const targetInst = target >= 0 ? state.board[target] : null;
        if (!isActive(targetInst) || targetInst.owner !== actor) continue;
        targetInst.shield += 1;
        events.push({
          type: 'shield',
          uid: inst.uid,
          cell,
          targetUid: targetInst.uid,
          targetCell: target,
          amount: 1,
          direction: dir,
        });
      }
      break;
    }
    case '05': {
      // 限阀：横轴端口连通本横行压力表。
      if (portsOnAxis(ports, 'h')) {
        const line = rowLine(row);
        state.lines[line].alarm += 2;
        events.push({
          type: 'alarm',
          uid: inst.uid,
          cell,
          line,
          amount: 2,
          direction: ports.find((d) => directionAxis(d) === 'h'),
        });
      }
      break;
    }
    case '06': {
      // 抽压：只从端口指向的敌方牌虹吸 2 点，一减一加。
      for (const dir of ports) {
        const target = portNeighbor(cell, dir);
        const targetInst = target >= 0 ? state.board[target] : null;
        if (!isActive(targetInst) || targetInst.owner === actor) continue;
        targetInst.drain += 2;
        inst.bonus += 2;
        events.push({
          type: 'steal',
          uid: inst.uid,
          cell,
          targetUid: targetInst.uid,
          targetCell: target,
          amount: 2,
          direction: dir,
        });
      }
      break;
    }
    case '07': {
      // 拨向：顺时针拧 90°，并把被拧的牌基础气压永久 +1。
      for (const dir of ports) {
        const target = portNeighbor(cell, dir);
        const targetInst = target >= 0 ? state.board[target] : null;
        if (!isActive(targetInst)) continue;
        targetInst.rotation = (targetInst.rotation + 1) % 4;
        targetInst.bonus += 1;
        events.push({
          type: 'rotate',
          uid: inst.uid,
          cell,
          targetUid: targetInst.uid,
          targetCell: target,
          baseGain: 1,
          direction: dir,
          rotation: targetInst.rotation,
        });
      }
      break;
    }
    case '09': {
      // 抽压 · 收容：四个端口方向上每有一张已裁废纸，自身 +3。
      const blankCells = [];
      for (const dir of ports) {
        const target = portNeighbor(cell, dir);
        const targetInst = target >= 0 ? state.board[target] : null;
        if (targetInst && targetInst.blank) blankCells.push(target);
      }
      if (blankCells.length) {
        const gain = blankCells.length * 3;
        inst.bonus += gain;
        events.push({
          type: 'reclaim',
          uid: inst.uid,
          cell,
          blanks: blankCells.length,
          gain,
          targetCells: blankCells,
        });
      }
      break;
    }
    case '13': {
      // 增压 · 虚火：竖轴端口连通纵列压力表，只塞 3 点不进得分的火星压力。
      if (portsOnAxis(ports, 'v')) {
        const line = colLine(col);
        state.lines[line].spark += 3;
        events.push({
          type: 'spark',
          uid: inst.uid,
          cell,
          line,
          amount: 3,
          direction: ports.find((d) => directionAxis(d) === 'v'),
        });
      }
      break;
    }
    case '14': {
      // 拨向：上、左、右（随端口朝向）相邻的所有牌同时顺时针转 90°。
      const targets = [];
      for (const dir of ports) {
        const target = portNeighbor(cell, dir);
        const targetInst = target >= 0 ? state.board[target] : null;
        if (!isActive(targetInst)) continue;
        targetInst.rotation = (targetInst.rotation + 1) % 4;
        targets.push({ uid: targetInst.uid, cell: target, rotation: targetInst.rotation, direction: dir });
      }
      if (targets.length > 0) events.push({ type: 'whirl', uid: inst.uid, cell, targets });
      break;
    }
    default:
      break;
  }
}

/** 11 · 守宫：第一次顶到上边框时，发放一枚一次性防爆栓；用掉后不补。 */
function grantBoundary11Shields(state, events) {
  for (let cell = 0; cell < 9; cell++) {
    const inst = state.board[cell];
    if (!isActive(inst) || inst.cardId !== '11' || inst.boundaryAwarded) continue;
    if (!topBoundaryActive(cell, inst)) continue;
    inst.boundaryAwarded = true;
    inst.shield += 1;
    if (events) events.push({ type: 'boundary', uid: inst.uid, cell, amount: 1 });
  }
}

function evaluateWelds(state, cell, events) {
  const inst = state.board[cell];
  if (!isActive(inst) || inst.cardId !== '10') return;
  const lid = rowLine(cellRow(cell));
  if (state.lines[lid].weld) return;
  const data = computeLineData(state, lid);
  if (data.total === 8 || data.total === 12) {
    state.lines[lid].weld = true;
    events.push({ type: 'weld', uid: inst.uid, cell, lines: [lid], total: data.total });
  }
}

/* ------------------------------------------------------------------ */
/* 落子 / 用夹 / 结束回合                                                */
/* ------------------------------------------------------------------ */

function switchTurnInPlace(state) {
  state.turn = otherColor(state.turn);
  state.turnNo += 1;
  state.phase = 'playing';
}

function finishInPlace(state) {
  state.status = 'finished';
  state.phase = 'finished';
  const scores = computeFinalScores(state);
  state.result = { ...scores, finishedAtTurn: state.turnNo, lastPlayer: state.turn };
}

function shouldFinish(state) {
  return state.board.every(Boolean) || (state.hands.red.length === 0 && state.hands.blue.length === 0);
}

/**
 * 落下一张牌。
 * @param {object} state
 * @param {{cardId:string, cell:number, target?:number}} action
 * @param {{trace?:boolean}} options
 * @returns {{state:object, steps:Array}}
 */
export function playCard(state, action, options = {}) {
  const trace = options.trace !== false;
  if (!state || state.status !== 'playing') throw new Error('对局已结束');
  if (state.phase !== 'playing') throw new Error('当前处于落子后窗口，请先使用微调夹或结束回合');
  const { cardId, cell } = action;
  if (!Number.isInteger(cell) || cell < 0 || cell > 8) throw new Error('格子编号不合法');
  if (state.board[cell]) throw new Error('这个格子已经被占据');
  const actor = state.turn;
  const handIndex = state.hands[actor].indexOf(cardId);
  if (handIndex < 0) throw new Error('手牌中没有这张牌');
  const card = getCard(cardId);

  const s = clone(state);
  s.hands[actor].splice(handIndex, 1);
  const inst = {
    uid: `${actor}-${cardId}`,
    cardId,
    owner: actor,
    rotation: card.plain ? (action.rotation ? 1 : 0) : 0,
    bonus: 0,
    drain: 0,
    shield: 0,
    blank: false,
    boundaryAwarded: false,
  };
  s.board[cell] = inst;

  const steps = trace ? [] : null;
  if (trace) steps.push({ kind: 'place', cell, uid: inst.uid, cardId, state: clone(s), events: [] });

  const onPlayEvents = [];
  resolveOnPlay(s, cell, actor, onPlayEvents);
  grantBoundary11Shields(s, onPlayEvents);
  if (trace) steps.push({ kind: 'onPlay', cell, uid: inst.uid, state: clone(s), events: onPlayEvents });

  const weldEvents = [];
  evaluateWelds(s, cell, weldEvents);
  if (trace && weldEvents.length > 0) steps.push({ kind: 'weld', cell, uid: inst.uid, state: clone(s), events: weldEvents });

  settleBursts(s, [rowLine(cellRow(cell)), colLine(cellCol(cell))], steps, trace);

  if (shouldFinish(s)) {
    finishInPlace(s);
  } else if (
    s.clamp.available &&
    s.clamp.owner === actor &&
    s.board.filter(Boolean).length === 8
  ) {
    // 只保留第 8 手（盘面剩最后一格）的终局前追夹窗口。
    // 其余回合直接用夹或落子前用夹，落子后立即换手，不再停下来点“结束回合”。
    s.phase = 'postPlay';
  } else {
    switchTurnInPlace(s);
  }

  return { state: s, steps: steps || [] };
}

/** 使用黄铜微调夹。只能在持有者的回合、整局一次；落子前或落子后均可。 */
export function applyClamp(state, lineId, sign, options = {}) {
  const trace = options.trace !== false;
  if (!state || state.status !== 'playing') throw new Error('对局已结束');
  if (!LINE_META[lineId]) throw new Error('战线不合法');
  if (sign !== 2 && sign !== -2) throw new Error('微调夹只能拨向 +2 或 -2');
  if (!state.clamp.available) throw new Error('黄铜微调夹已经用过');
  if (state.clamp.owner !== state.turn) throw new Error('现在不是微调夹持有者的回合');
  if (state.phase !== 'playing' && state.phase !== 'postPlay') throw new Error('当前不能使用微调夹');

  const s = clone(state);
  const actor = s.turn;
  s.clamp.available = false;
  s.clamp.line = lineId;
  s.clamp.value = sign;
  s.lines[lineId].clamp = sign;

  const steps = trace ? [] : null;
  if (trace) {
    steps.push({
      kind: 'clamp',
      line: lineId,
      owner: actor,
      state: clone(s),
      events: [{ type: 'clamp', line: lineId, owner: actor, value: sign }],
    });
  }
  settleBursts(s, [lineId], steps, trace);
  if (s.phase === 'playing' && shouldFinish(s)) finishInPlace(s);
  return { state: s, steps: steps || [] };
}

/** 落子后选择不使用/已用完微调夹，结束当前回合。 */
export function passTurn(state) {
  if (!state || state.status !== 'playing') throw new Error('对局已结束');
  if (state.phase !== 'postPlay') throw new Error('只有落子后的等待窗口才需要结束回合');
  const s = clone(state);
  switchTurnInPlace(s);
  if (shouldFinish(s)) finishInPlace(s);
  return s;
}

/** 当前手牌所有合法落子（无目标选择：效果方向已焊死在铜嘴上），用于 AI 与测试。 */
export function legalPlayActions(state) {
  if (!state || state.status !== 'playing' || state.phase !== 'playing') return [];
  const actions = [];
  const actor = state.turn;
  const empties = [];
  for (let cell = 0; cell < 9; cell++) if (!state.board[cell]) empties.push(cell);
  for (const cardId of state.hands[actor]) {
    const plain = Boolean(getCard(cardId).plain);
    for (const cell of empties) {
      actions.push({ type: 'play', cardId, cell, rotation: 0 });
      if (plain) actions.push({ type: 'play', cardId, cell, rotation: 1 });
    }
  }
  return actions;
}

/** 当前回合可用的微调夹选项（仅持有者回合）。 */
export function legalClampActions(state) {
  if (!state || state.status !== 'playing') return [];
  if (!state.clamp.available || state.clamp.owner !== state.turn) return [];
  const actions = [];
  for (const line of LINE_IDS) for (const sign of [2, -2]) actions.push({ type: 'clamp', line, sign });
  return actions;
}

/* ------------------------------------------------------------------ */
/* 描述文案（工具函数，UI 与日志复用）                                     */
/* ------------------------------------------------------------------ */

export function uidToCell(state, uid) {
  for (let c = 0; c < 9; c++) if (state.board[c] && state.board[c].uid === uid) return c;
  return -1;
}

export function describeEvents(state, events) {
  const lines = [];
  const nameOf = (cell) => (state.board[cell] ? CARD_BY_ID[state.board[cell].cardId].name : '卡牌');
  for (const ev of events) {
    switch (ev.type) {
      case 'shield':
        lines.push(`【固封 · 栓】为 ${cellLabel(ev.targetCell)} 的【${nameOf(ev.targetCell)}】扣上一枚防爆栓`);
        break;
      case 'boundary':
        lines.push(`【增压 · 边界感应】${cellLabel(ev.cell)} 的【${nameOf(ev.cell)}】顶到上边框：+2 点并获得一枚防爆栓`);
        break;
      case 'inject':
        lines.push(`【增压】向 ${cellLabel(ev.targetCell)} 的【${nameOf(ev.targetCell)}】注入 2 点`);
        break;
      case 'steal':
        lines.push(`【抽压】从 ${cellLabel(ev.targetCell)} 的【${nameOf(ev.targetCell)}】抽走 2 点气压，自身 +2`);
        break;
      case 'rotate':
        lines.push(`【拨向】将 ${cellLabel(ev.targetCell)} 的【${nameOf(ev.targetCell)}】顺时针旋转 90°，基础气压 +1`);
        break;
      case 'whirl':
        lines.push(`【拨向】将相邻的 ${ev.targets.length} 张卡牌同时顺时针旋转 90°`);
        break;
      case 'alarm':
        lines.push(`【限阀】${LINE_META[ev.line].label} 红线永久 -2`);
        break;
      case 'reclaim':
        lines.push(`【抽压】吸收 ${ev.blanks} 张相邻空白废纸，此牌 +${ev.gain} 点`);
        break;
      case 'spark':
        lines.push(`【增压】${LINE_META[ev.line].label} 额外塞入 +3 虚火压力`);
        break;
      case 'weld':
        lines.push(`【固封 · 锁】${ev.lines.map((l) => LINE_META[l].short).join(' / ')} 压力表焊死，本局不再爆表`);
        break;
      case 'clamp':
        lines.push(`【黄铜微调夹】${LINE_META[ev.line].short} ${ev.value > 0 ? `+${ev.value}` : ev.value}，${ev.value > 0 ? '增压引爆' : '泄压保命'}`);
        break;
      case 'burst': {
        const cutNames = ev.cutUids.map((uid) => {
          const c = uidToCell(state, uid);
          return c >= 0 ? `${cellLabel(c)}【${nameOf(c)}】` : '卡牌';
        });
        const shieldText = ev.shieldedUids.length > 0 ? `；${ev.shieldedUids.length} 枚防爆栓挡下一次裁剪` : '';
        const cutText = cutNames.length > 0 ? `${cutNames.join('、')} 被裁成空白废纸` : '无人被裁，防爆栓吸收了冲击';
        lines.push(`4:44 过载裁剪！${LINE_META[ev.line].label} ${ev.pressure} > ${ev.threshold}：${cutText}${shieldText}`);
        if (ev.buffed?.length) {
          const gain = ev.buffed.reduce((sum, b) => sum + (b.amount || 0), 0);
          lines.push(`【余压】相邻的牌被裁，${ev.buffed.length} 张空白晒纸永久 +${gain} 点`);
        }
        break;
      }
      default:
        break;
    }
  }
  return lines;
}

/** 给测试/调试使用：从空白九宫快速搭一个牌面。 */
export function setCardForTest(state, cell, cardId, owner, overrides = {}) {
  getCard(cardId);
  state.board[cell] = {
    uid: `${owner}-${cardId}`,
    cardId,
    owner,
    rotation: 0,
    bonus: 0,
    drain: 0,
    shield: 0,
    blank: false,
    boundaryAwarded: false,
    ...overrides,
  };
  return state;
}
