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
    clamp: { owner: 'blue', available: true, line: null, value: 0 },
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

export function rotationAxis(dir) {
  return dir % 2 === 0 ? 'v' : 'h';
}

/** 卡牌在指定战线上的当前点数（不含箭头时就是它在两条线上相同的部分）。 */
export function cardValueInLine(state, cell, inst, lid) {
  if (!inst || inst.blank) return 0;
  const card = getCard(inst.cardId);
  const meta = LINE_META[lid];
  const row = cellRow(cell);
  const col = cellCol(cell);
  let value = card.base + (inst.bonus || 0) - (inst.drain || 0);

  // 11 · 诺蒙：顶行 +2，中心 -2
  if (card.id === '11') {
    if (row === 0) value += 2;
    if (cell === 4) value -= 2;
  }

  // 02 / 03 老街坊羁绊（不分敌我，在同行或同列即可）
  if (card.id === '02' || card.id === '03') {
    const mateId = card.id === '02' ? '03' : '02';
    // 规则书：满足“同行或同列存在”后，两张牌“各自获得 +2 点”。
    // 因此这是一次牌面点数增益：该牌的横行与竖列都按加值后的点数计入。
    const nearby = [...lineCells(rowLine(row)), ...lineCells(colLine(col))];
    const mate = nearby.some((other) => other !== cell && isActive(state.board[other]) && state.board[other].cardId === mateId);
    if (mate) value += 2;
  }

  // 15 铁链连船：同一横行、同一方、除自身之外的牌点数 +2。
  // 与箭头“只在指向战线生效”不同，这里写的是“获得 +2 点”，所以两条战线都用加值后的点数。
  if (card.id !== '15') {
    let chains = 0;
    for (const other of lineCells(rowLine(row))) {
      const inst2 = state.board[other];
      if (isActive(inst2) && inst2.cardId === '15' && inst2.owner === inst.owner) chains += 1;
    }
    value += 2 * chains;
  }

  // 08 / 14 铜齿箭头：只有它所指向的那条战线获得箭头加成
  if (card.arrow && rotationAxis(inst.rotation) === (meta.type === 'row' ? 'h' : 'v')) {
    value += inst.arrowBonus || 0;
  }

  return Math.max(0, value);
}

/** 该牌是否免疫裁剪（01 留白；11 位于中心格时）。空白废纸本身也永远不会再被裁剪。 */
export function isProtected(state, cell, inst = state.board[cell]) {
  if (!inst) return false;
  if (inst.blank) return true;
  if (inst.cardId === '01') return true;
  if (inst.cardId === '11' && cell === 4) return true;
  return false;
}

export function targetOptions(state, cardId, cell, actor = state.turn) {
  switch (cardId) {
    case '04':
      return orthCells(cell).filter((c) => isActive(state.board[c]) && state.board[c].owner === actor);
    case '06': {
      // 只偷敌方；没有敌方邻牌时宁可不发动，也不吸自己人。
      return verticalCells(cell).filter((c) => isActive(state.board[c]) && state.board[c].owner !== actor);
    }
    case '07':
      return orthCells(cell).filter((c) => isActive(state.board[c]));
    default:
      return [];
  }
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
  let beavers = 0;
  for (const cell of cells) {
    const inst = state.board[cell];
    if (!inst) continue;
    if (isActive(inst) && inst.cardId === '12') beavers += 1;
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
  const threshold = baseThreshold + 4 * beavers;
  const total = red + blue + spark + clamp;
  const weld = Boolean(lineState.weld);
  const hasChain = meta.type === 'row' && cells.some((c) => isActive(state.board[c]) && state.board[c].cardId === '15');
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
    beavers,
    baseThreshold,
    threshold,
    total,
    weld,
    hasChain,
    overloaded: !weld && total > threshold,
    overage: total - threshold,
  };
}

export function computeAllLines(state) {
  return Object.fromEntries(LINE_IDS.map((lid) => [lid, computeLineData(state, lid)]));
}

/** 实时战线比分（仅用于 HUD，不是终局裁定）。 */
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

/** 终局裁定：先比战线数，再比盘面存活卡牌身价总和（每张牌取其横/竖较高身价计一次）。 */
export function computeFinalScores(state) {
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
    const value = Math.max(
      cardValueInLine(state, cell, inst, rowLine(cellRow(cell))),
      cardValueInLine(state, cell, inst, colLine(cellCol(cell))),
    );
    if (inst.owner === 'red') redTotal += value;
    else blueTotal += value;
  }
  let winner = null;
  let decidedBy = 'lines';
  if (redLines > blueLines) winner = 'red';
  else if (blueLines > redLines) winner = 'blue';
  else if (redTotal > blueTotal) {
    winner = 'red';
    decidedBy = 'total';
  } else if (blueTotal > redTotal) {
    winner = 'blue';
    decidedBy = 'total';
  } else {
    winner = 'draw';
    decidedBy = 'draw';
  }
  return { lines, redLines, blueLines, redTotal, blueTotal, winner, decidedBy };
}

/* ------------------------------------------------------------------ */
/* 裁剪 / 爆表                                                          */
/* ------------------------------------------------------------------ */

function blankInstance(inst) {
  inst.blank = true;
  inst.bonus = 0;
  inst.drain = 0;
  inst.shield = 0;
  inst.arrowBonus = 0;
  inst.rotation = 0;
}

function cuttable(lineData, state) {
  const meta = LINE_META[lineData.id];
  let pool = lineData.cards.filter((c) => {
    const inst = state.board[c.cell];
    return inst && !inst.blank && !isProtected(state, c.cell, inst);
  });
  // 15 · 铁链连船：横行过载时，只要存在可裁的敌方卡牌，就先裁敌方（不管谁更大）。
  if (meta.type === 'row' && lineData.hasChain && pool.length > 0) {
    const chainOwners = [];
    for (const cell of lineData.cells) {
      const inst = state.board[cell];
      if (isActive(inst) && inst.cardId === '15' && !chainOwners.includes(inst.owner)) chainOwners.push(inst.owner);
    }
    if (chainOwners.length === 1) {
      const enemies = pool.filter((c) => c.owner !== chainOwners[0]);
      if (enemies.length > 0) pool = enemies;
    }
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

    // 露水护盾挡下裁剪后，同一股超压不能在本轮结算中立刻再斩它一次。
    // 该线本轮挂起；下一次落子 / 用夹会开启新的结算轮，再重新检定。
    if (shieldCells.length > 0 && cutCells.length === 0) stalled.add(lid);

    // 01 留白：所在行或列每一次实际发生的过载裁剪，各自永久 +4。
    const buffed = [];
    for (const cell of lineCells(lid)) {
      const inst = state.board[cell];
      if (isActive(inst) && inst.cardId === '01') {
        inst.bonus += 4;
        buffed.push({ cell, uid: inst.uid, amount: 4 });
      }
    }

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

function resolveOnPlay(state, cell, actor, requestedTarget, events, skipTarget = false) {
  const inst = state.board[cell];
  const cardId = inst.cardId;
  const row = cellRow(cell);
  const col = cellCol(cell);

  switch (cardId) {
    case '04': {
      const options = targetOptions(state, '04', cell, actor);
      if (options.length > 0) {
        const target = options.includes(requestedTarget) ? requestedTarget : options[0];
        const targetInst = state.board[target];
        targetInst.shield += 1;
        events.push({ type: 'shield', uid: inst.uid, cell, targetUid: targetInst.uid, targetCell: target, amount: 1 });
      }
      break;
    }
    case '06': {
      const options = targetOptions(state, '06', cell, actor);
      if (options.length > 0) {
        const target = options.includes(requestedTarget) ? requestedTarget : options[0];
        const targetInst = state.board[target];
        targetInst.drain += 2;
        inst.bonus += 2;
        events.push({ type: 'steal', uid: inst.uid, cell, targetUid: targetInst.uid, targetCell: target, amount: 2 });
      }
      break;
    }
    case '07': {
      if (skipTarget) break;
      const options = targetOptions(state, '07', cell, actor);
      if (options.length > 0) {
        const target = options.includes(requestedTarget) ? requestedTarget : options[0];
        const targetInst = state.board[target];
        targetInst.rotation = (targetInst.rotation + 1) % 4;
        const arrowGain = Boolean(getCard(targetInst.cardId).arrow);
        if (arrowGain) targetInst.arrowBonus += 1;
        events.push({
          type: 'rotate',
          uid: inst.uid,
          cell,
          targetUid: targetInst.uid,
          targetCell: target,
          arrowGain,
          rotation: targetInst.rotation,
        });
      }
      break;
    }
    case '14': {
      const targets = orthCells(cell).filter((c) => {
        const t = state.board[c];
        return isActive(t) && Boolean(getCard(t.cardId).arrow);
      });
      const list = [];
      for (const c of targets) {
        const t = state.board[c];
        t.rotation = (t.rotation + 1) % 4;
        list.push({ uid: t.uid, cell: c, rotation: t.rotation });
      }
      if (list.length > 0) events.push({ type: 'whirl', uid: inst.uid, cell, targets: list });
      break;
    }
    case '03': {
      let hasButter = false;
      for (const c of [...lineCells(rowLine(row)), ...lineCells(colLine(col))]) {
        if (c === cell) continue;
        const t = state.board[c];
        if (isActive(t) && t.cardId === '02') {
          hasButter = true;
          break;
        }
      }
      if (!hasButter && col + 1 < 3) {
        const right = cell + 1;
        const targetInst = state.board[right];
        if (isActive(targetInst)) {
          targetInst.bonus += 1;
          events.push({
            type: 'pepperRight',
            uid: inst.uid,
            cell,
            targetUid: targetInst.uid,
            targetCell: right,
            amount: 1,
          });
        }
      }
      break;
    }
    case '05': {
      const line = rowLine(row);
      state.lines[line].alarm += 2;
      events.push({ type: 'alarm', uid: inst.uid, cell, line, amount: 2 });
      break;
    }
    case '09': {
      const blanks = state.board.filter((c) => c && c.blank).length;
      if (blanks > 0) {
        const gain = blanks * 3;
        inst.bonus += gain;
        events.push({ type: 'reclaim', uid: inst.uid, cell, blanks, gain });
      }
      break;
    }
    case '13': {
      const line = colLine(col);
      state.lines[line].spark += 3;
      events.push({ type: 'spark', uid: inst.uid, cell, line, amount: 3 });
      break;
    }
    default:
      break;
  }
}

function evaluateWelds(state, cell, events) {
  const inst = state.board[cell];
  if (!isActive(inst) || inst.cardId !== '10') return;
  const welded = [];
  for (const lid of cellLines(cell)) {
    if (state.lines[lid].weld) continue;
    const data = computeLineData(state, lid);
    const fours = data.cards.filter((c) => !c.blank && c.value === 4);
    if (fours.length === 2) {
      state.lines[lid].weld = true;
      welded.push(lid);
    }
  }
  if (welded.length > 0) {
    events.push({
      type: 'weld',
      uid: inst.uid,
      cell,
      lines: welded,
      cards: welded.map((lid) => ({ line: lid, fours: computeLineData(state, lid).cards.filter((c) => !c.blank && c.value === 4).map((c) => c.cell) })),
    });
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
  const { cardId, cell, target } = action;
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
    rotation: card.arrow ? card.arrow.initialDir : 0,
    arrowBonus: card.arrow ? card.arrow.bonus : 0,
    bonus: 0,
    drain: 0,
    shield: 0,
    blank: false,
  };
  s.board[cell] = inst;

  const steps = trace ? [] : null;
  if (trace) steps.push({ kind: 'place', cell, uid: inst.uid, cardId, state: clone(s), events: [] });

  const onPlayEvents = [];
  resolveOnPlay(s, cell, actor, target, onPlayEvents, Boolean(action.skipTarget));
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

/** 当前手牌所有合法落子（包含每个可选目标），用于 AI 与测试。 */
export function legalPlayActions(state) {
  if (!state || state.status !== 'playing' || state.phase !== 'playing') return [];
  const actions = [];
  const actor = state.turn;
  const empties = [];
  for (let cell = 0; cell < 9; cell++) if (!state.board[cell]) empties.push(cell);
  for (const cardId of state.hands[actor]) {
    for (const cell of empties) {
      const targets = targetOptions(state, cardId, cell, actor);
      if (targets.length === 0) actions.push({ type: 'play', cardId, cell });
      else {
        for (const target of targets) actions.push({ type: 'play', cardId, cell, target });
        // 07 拨齿可选：不拧任何邻牌，纯落子。
        if (cardId === '07') actions.push({ type: 'play', cardId, cell, skipTarget: true });
      }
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
        lines.push(`【破晓生机】为 ${cellLabel(ev.targetCell)} 的【${nameOf(ev.targetCell)}】套上露水护盾`);
        break;
      case 'steal':
        lines.push(`【窃时】从 ${cellLabel(ev.targetCell)} 的【${nameOf(ev.targetCell)}】吸走 2 点重量，自身 +2`);
        break;
      case 'rotate':
        lines.push(`【拨齿】将 ${cellLabel(ev.targetCell)} 的【${nameOf(ev.targetCell)}】顺时针旋转 90°${ev.arrowGain ? '，铜齿箭头 +1' : ''}`);
        break;
      case 'whirl':
        lines.push(`【擒纵风翼】将相邻的 ${ev.targets.length} 张带箭头卡牌顺时针旋转 90°`);
        break;
      case 'pepperRight':
        lines.push(`【隔街斗嘴】使右侧 ${cellLabel(ev.targetCell)} 的【${nameOf(ev.targetCell)}】+1 点`);
        break;
      case 'alarm':
        lines.push(`【乱鸣】${LINE_META[ev.line].label} 红线永久 -2`);
        break;
      case 'reclaim':
        lines.push(`【拾遗】借 ${ev.blanks} 张空白废纸，此牌 +${ev.gain} 点`);
        break;
      case 'spark':
        lines.push(`【尾巴烟花】${LINE_META[ev.line].label} 额外塞入 +3 火星压力`);
        break;
      case 'weld':
        lines.push(`【四点四十四】${ev.lines.map((l) => LINE_META[l].short).join(' / ')} 压力表焊死，本局不再爆表`);
        break;
      case 'clamp':
        lines.push(`【黄铜微调夹】${LINE_META[ev.line].short} ${ev.value > 0 ? `+${ev.value}` : ev.value}，${ev.value > 0 ? '增压引爆' : '泄压保命'}`);
        break;
      case 'burst': {
        const cutNames = ev.cutUids.map((uid) => {
          const c = uidToCell(state, uid);
          return c >= 0 ? `${cellLabel(c)}【${nameOf(c)}】` : '卡牌';
        });
        const shieldText = ev.shieldedUids.length > 0 ? `；${ev.shieldedUids.length} 张护盾挡下一次裁剪` : '';
        const cutText = cutNames.length > 0 ? `${cutNames.join('、')} 被裁成空白废纸` : '无人被裁，护盾吸收了冲击';
        lines.push(`4:44 过载裁剪！${LINE_META[ev.line].label} ${ev.pressure} > ${ev.threshold}：${cutText}${shieldText}`);
        if (ev.buffed?.length) lines.push(`【留白】${ev.buffed.length} 张空白晒纸各永久 +4 点`);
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
  const card = getCard(cardId);
  state.board[cell] = {
    uid: `${owner}-${cardId}`,
    cardId,
    owner,
    rotation: card.arrow ? card.arrow.initialDir : 0,
    arrowBonus: card.arrow ? card.arrow.bonus : 0,
    bonus: 0,
    drain: 0,
    shield: 0,
    blank: false,
    ...overrides,
  };
  return state;
}
