/**
 * 《司辰方寸》· 4:44 — 动词版规则引擎
 *
 * 卡牌只有 row / col / verb / n / dirs。
 * 落子触发一次动词：拨向换数、校码 ±N、调阀改红线；随后立即重算六线并裁剪。
 * 终局：存活牌 max(row, col) 相加，多者胜。
 */
import { CARD_BY_ID, getCard } from './cards.js';

export const COLORS = ['red', 'blue'];
export const LINE_IDS = ['r0', 'r1', 'r2', 'c0', 'c1', 'c2'];
export const BASE_THRESHOLD = 14;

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
export const isActive = (inst) => Boolean(inst) && inst.blank !== true;
export const isAlive = isActive;

export const DIRECTIONS = ['up', 'right', 'down', 'left'];
export const DIR_VECTOR = { up: [-1, 0], right: [0, 1], down: [1, 0], left: [0, -1] };

function clone(value) {
  return structuredClone(value);
}

export function shuffle(list, rng = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createEmptyLines() {
  return Object.fromEntries(LINE_IDS.map((lid) => [lid, { alarm: 0, spark: 0, clamp: 0, weld: false }]));
}

export function createGame(redDeck, blueDeck, options = {}) {
  const rng = options.rng || Math.random;
  const variant = options.variant === 'white' ? 'white' : 'classic';
  const red = shuffle(redDeck, rng);
  const blue = shuffle(blueDeck, rng);
  const thresholds = Object.fromEntries(LINE_IDS.map((lid) => [lid, BASE_THRESHOLD]));
  return {
    variant,
    board: Array(9).fill(null),
    hands: { red: red.slice(0, 5), blue: blue.slice(0, 5) },
    decks: { red: red.slice(5), blue: blue.slice(5) },
    turn: 'red',
    turnNo: 0,
    phase: 'playing',
    status: 'playing',
    thresholds,
    lines: createEmptyLines(),
    clamp: { owner: 'blue', available: false, line: null, value: 0 },
    result: null,
  };
}

export function neighborCells(cell, dirs = ORTH) {
  const row = cellRow(cell);
  const col = cellCol(cell);
  const out = [];
  for (const d of dirs) {
    const vec = Array.isArray(d) ? d : DIR_VECTOR[d];
    if (!vec) continue;
    const [dr, dc] = vec;
    const nr = row + dr;
    const nc = col + dc;
    if (nr < 0 || nr > 2 || nc < 0 || nc > 2) continue;
    out.push(nr * 3 + nc);
  }
  return out;
}

export const orthCells = (cell) => neighborCells(cell, ORTH);
export const verticalCells = (cell) => neighborCells(cell, VERTICAL);
export const lineCells = (lid) => {
  const meta = LINE_META[lid];
  if (!meta) return [];
  const out = [];
  for (let i = 0; i < 3; i += 1) out.push(meta.type === 'row' ? meta.index * 3 + i : i * 3 + meta.index);
  return out;
};
export const cellLines = (cell) => [rowLine(cellRow(cell)), colLine(cellCol(cell))];

export function rotateDirection(dir, rotation = 0) {
  const i = DIRECTIONS.indexOf(dir);
  if (i < 0) return dir;
  return DIRECTIONS[(i + rotation) % 4];
}

export function cardPorts(inst) {
  const card = CARD_BY_ID[inst?.cardId];
  return card?.dirs || [];
}

export function directionAxis(dir) {
  return dir === 'left' || dir === 'right' ? 'h' : 'v';
}

export function portsOnAxis(ports, axis) {
  return (ports || []).some((p) => directionAxis(p) === axis);
}

export function portNeighbor(cell, dir) {
  const [next] = neighborCells(cell, [dir]);
  return next ?? null;
}

export function directionFromTo(from, to) {
  const dr = cellRow(to) - cellRow(from);
  const dc = cellCol(to) - cellCol(from);
  if (dr === -1 && dc === 0) return 'up';
  if (dr === 0 && dc === 1) return 'right';
  if (dr === 1 && dc === 0) return 'down';
  if (dr === 0 && dc === -1) return 'left';
  return null;
}

export const topBoundaryActive = () => false;

export function cardValueInLine(state, cell, inst = state.board[cell], lid) {
  if (!isActive(inst)) return 0;
  const meta = LINE_META[lid];
  if (!meta) return 0;
  return meta.type === 'row' ? Number(inst.row) || 0 : Number(inst.col) || 0;
}

export function isProtected() {
  return false;
}

export function computeLineData(state, lid) {
  const meta = LINE_META[lid];
  if (!meta) throw new Error(`未知战线：${lid}`);
  const cells = lineCells(lid);
  const cards = [];
  let red = 0;
  let blue = 0;
  for (const cell of cells) {
    const inst = state.board[cell];
    if (!inst) continue;
    const value = cardValueInLine(state, cell, inst, lid);
    if (!inst.blank) {
      if (inst.owner === 'red') red += value;
      else blue += value;
    }
    cards.push({ cell, uid: inst.uid, cardId: inst.cardId, owner: inst.owner, value, blank: Boolean(inst.blank) });
  }
  const threshold = state.thresholds?.[lid] ?? BASE_THRESHOLD;
  const total = red + blue;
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
    spark: 0,
    clamp: 0,
    expanders: 0,
    baseThreshold: threshold,
    threshold,
    total,
    weld: false,
    hasChain: false,
    chainOwners: [],
    overloaded: total > threshold,
    overage: total - threshold,
  };
}

export function computeAllLines(state) {
  return Object.fromEntries(LINE_IDS.map((lid) => [lid, computeLineData(state, lid)]));
}

export function cardFaceValue(inst) {
  if (!inst || inst.blank) return 0;
  return Math.max(Number(inst.row) || 0, Number(inst.col) || 0);
}

export function cardPoints(state, cell, inst = state.board[cell]) {
  if (!isActive(inst)) return 0;
  return Math.max(Number(inst.row) || 0, Number(inst.col) || 0);
}

export function livePoints(state) {
  let red = 0;
  let blue = 0;
  for (let cell = 0; cell < 9; cell += 1) {
    const inst = state.board[cell];
    if (!isActive(inst)) continue;
    const p = cardPoints(state, cell, inst);
    if (inst.owner === 'red') red += p;
    else blue += p;
  }
  return { red, blue, total: red + blue };
}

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

export function computeFinalScores(state) {
  const variant = state.variant === 'white' ? 'white' : 'classic';
  const points = livePoints(state);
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
  let winner = null;
  let decidedBy = 'points';
  if (points.red > points.blue) winner = 'red';
  else if (points.blue > points.red) winner = 'blue';
  else {
    winner = 'draw';
    decidedBy = 'draw';
  }
  return {
    lines,
    redLines,
    blueLines,
    redTotal: points.red,
    blueTotal: points.blue,
    winner,
    decidedBy,
    variant,
  };
}

function makeInst(cardId, owner, overrides = {}) {
  const card = getCard(cardId);
  return {
    uid: `${owner}-${cardId}-${Math.random().toString(36).slice(2, 7)}`,
    cardId,
    owner,
    row: card.row,
    col: card.col,
    verb: card.verb,
    n: card.n,
    swapped: false,
    rotation: 0,
    blank: false,
    ...overrides,
  };
}

export function setCardForTest(state, cell, cardId, owner, overrides = {}) {
  state.board[cell] = makeInst(cardId, owner, overrides);
  return state.board[cell];
}

function affectedLines(state, cell, dirs) {
  const lines = new Set();
  for (const dir of dirs || []) {
    if (dir === 'left' || dir === 'right') lines.add(rowLine(cellRow(cell)));
    else if (dir === 'up' || dir === 'down') lines.add(colLine(cellCol(cell)));
  }
  return [...lines];
}

function applyVerb(work, inst, cell, events) {
  const dirs = inst.dirs || CARD_BY_ID[inst.cardId]?.dirs || [];
  if (!dirs.length || inst.verb === 'none') return;
  if (inst.verb === 'rotate') {
    for (const dir of dirs) {
      const targetCell = portNeighbor(cell, dir);
      if (targetCell == null) continue;
      const target = work.board[targetCell];
      if (!isActive(target)) continue;
      const before = { row: target.row, col: target.col };
      [target.row, target.col] = [target.col, target.row];
      target.swapped = !target.swapped;
      events.push({ type: 'rotate', cell, targetCell, cardId: target.cardId, before, after: { row: target.row, col: target.col } });
    }
    return;
  }
  if (inst.verb === 'value') {
    const delta = Number(inst.n) || 0;
    for (const dir of dirs) {
      const targetCell = portNeighbor(cell, dir);
      if (targetCell == null) continue;
      const target = work.board[targetCell];
      if (!isActive(target)) continue;
      const before = { row: target.row, col: target.col };
      target.row = Math.max(0, target.row + delta);
      target.col = Math.max(0, target.col + delta);
      events.push({
        type: delta >= 0 ? 'inject' : 'steal',
        cell,
        targetCell,
        cardId: target.cardId,
        amount: delta,
        before,
        after: { row: target.row, col: target.col },
      });
    }
    return;
  }
  if (inst.verb === 'valve') {
    const delta = Number(inst.n) || 0;
    const lines = affectedLines(work, cell, dirs);
    for (const lid of lines) {
      const before = work.thresholds[lid];
      work.thresholds[lid] = Math.max(1, before + delta);
      events.push({ type: 'alarm', cell, line: lid, value: delta, before, after: work.thresholds[lid] });
    }
  }
}

function settleCuts(work) {
  const rounds = [];
  for (let guard = 0; guard < 20; guard += 1) {
    const overloaded = LINE_IDS.filter((lid) => {
      const d = computeLineData(work, lid);
      return d.overloaded;
    });
    if (!overloaded.length) break;
    const roundEvents = [];
    for (const lid of overloaded) {
      const d = computeLineData(work, lid);
      let max = 0;
      for (const c of d.cards) if (!c.blank) max = Math.max(max, c.value);
      if (max <= 0) continue;
      const cutCells = [];
      const cutEvents = [];
      for (const c of d.cards) {
        if (c.blank || c.value !== max) continue;
        const inst = work.board[c.cell];
        if (!isActive(inst)) continue;
        inst.blank = true;
        cutCells.push(c.cell);
        cutEvents.push({ type: 'cut', cell: c.cell, cardId: c.cardId, owner: c.owner, line: lid, value: max });
      }
      if (cutCells.length) {
        roundEvents.push({ type: 'burst', line: lid, cutCells, pressure: d.total, threshold: d.threshold });
        roundEvents.push(...cutEvents);
      }
    }
    if (!roundEvents.length) break;
    rounds.push(roundEvents);
  }
  return rounds;
}

function finishInPlace(state) {
  if (state.status !== 'playing') return;
  if (state.board.every(Boolean) || (state.hands.red.length === 0 && state.hands.blue.length === 0)) {
    state.status = 'finished';
    state.phase = 'finished';
    state.result = computeFinalScores(state);
  }
}

function switchTurnInPlace(state) {
  state.turn = otherColor(state.turn);
}

export function playCard(state, action, options = {}) {
  const actor = state.turn;
  if (!state || state.status !== 'playing') throw new Error('对局已经结束');
  const { cardId, cell } = action;
  if (!Number.isInteger(cell) || cell < 0 || cell > 8) throw new Error('格子不存在');
  if (state.board[cell]) throw new Error('这个格子已经有牌');
  const hand = state.hands[actor];
  const idx = hand.indexOf(cardId);
  if (idx < 0) throw new Error('这张牌不在手牌里');

  const work = clone(state);
  const card = getCard(cardId);
  work.hands[actor].splice(idx, 1);
  work.board[cell] = makeInst(cardId, actor);
  work.turnNo += 1;
  const placeState = clone(work);

  const verbEvents = [];
  applyVerb(work, work.board[cell], cell, verbEvents);
  const onPlayState = clone(work);
  const cutRounds = settleCuts(work);

  const steps = [
    { kind: 'place', state: placeState, cell, events: [] },
    { kind: 'onPlay', state: onPlayState, cell, events: verbEvents },
  ];
  let burstState = onPlayState;
  for (const round of cutRounds) {
    burstState = clone(burstState);
    // 把本轮裁剪应用到 burst 快照
    for (const ev of round) if (ev.type === 'cut') burstState.board[ev.cell].blank = true;
    const burstEvents = round.filter((ev) => ev.type === 'burst' || ev.type === 'cut');
    steps.push({ kind: 'burst', state: burstState, events: burstEvents });
  }

  work.turn = otherColor(actor);
  finishInPlace(work);
  return {
    state: work,
    steps,
    events: [...verbEvents, ...cutRounds.flat()],
    card,
  };
}

export function applyClamp(state) {
  return { state, steps: [], events: [] };
}

export function passTurn(state) {
  if (!state || state.status !== 'playing') return state;
  const work = clone(state);
  switchTurnInPlace(work);
  finishInPlace(work);
  return work;
}

export function legalPlayActions(state) {
  if (!state || state.status !== 'playing') return [];
  const out = [];
  for (let cell = 0; cell < 9; cell += 1) {
    if (state.board[cell]) continue;
    for (const cardId of state.hands[state.turn]) out.push({ type: 'play', cardId, cell });
  }
  return out;
}

export function legalClampActions() {
  return [];
}

export function uidToCell(state, uid) {
  for (let cell = 0; cell < 9; cell += 1) if (state.board[cell]?.uid === uid) return cell;
  return -1;
}

export function describeEvents(state, events = []) {
  const out = [];
  for (const ev of events) {
    const name = ev.cardId ? getCard(ev.cardId).name : '';
    if (ev.type === 'rotate') {
      out.push(`${name} 被拨向：${ev.before.row}/${ev.before.col} → ${ev.after.row}/${ev.after.col}。`);
    } else if (ev.type === 'inject' || ev.type === 'steal') {
      const s = ev.amount >= 0 ? '+' : '−';
      out.push(`${name} 校码 ${s}${Math.abs(ev.amount)}：${ev.before.row}/${ev.before.col} → ${ev.after.row}/${ev.after.col}。`);
    } else if (ev.type === 'alarm') {
      out.push(`${LINE_META[ev.line].label} 红线 ${ev.value >= 0 ? '+' : '−'}${Math.abs(ev.value)}：${ev.before} → ${ev.after}。`);
    } else if (ev.type === 'cut') {
      out.push(`${cellLabel(ev.cell)} 的【${name}】被裁成废纸（${LINE_META[ev.line].short}）。`);
    } else if (ev.type === 'burst') {
      out.push(`4:44 · ${LINE_META[ev.line].label} 超压 ${ev.pressure} / ${ev.threshold}，裁剪 ${ev.cutCells.length} 张。`);
    }
  }
  return out;
}
