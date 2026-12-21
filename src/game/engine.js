/**
 * 《司辰方寸》· 4:44 — 动词版规则引擎
 *
 * 卡牌只有 row / col / verb / n / dirs。
 * 落子触发一次动词：拨向换数、校码 ±N、调阀改红线；随后立即重算六线并裁剪。
 * 终局：存活牌 max(row, col) 相加，多者胜。
 */
import { CARD_BY_ID, getCard } from './cards.js';
import { getMatchRule } from './match-rules.js';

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
  const rule = options.rule && typeof options.rule === 'object' ? { ...options.rule } : getMatchRule(options.rule || 'standard');
  const handSize = Math.min(5, Math.max(1, Number(rule.handSize) || 5));
  const red = shuffle(redDeck, rng);
  const blue = shuffle(blueDeck, rng);
  const thresholds = Object.fromEntries(LINE_IDS.map((lid) => [lid, Number(rule.threshold) || BASE_THRESHOLD]));
  if (options.variant === 'pressure') {
    const pressureRule = {
      id: 'pressure',
      name: '压力锅',
      short: '压力锅',
      desc: '炸个不停 · 移除被裁牌 · 锅压每裁一张 −1',
      scoreMode: 'max',
      threshold: 14,
      handSize: 4,
      ashPressure: 0,
      splashMode: 'none',
    };
    return {
      variant: 'pressure',
      plain: true,
      pressure: true,
      rule: pressureRule,
      scoreMode: 'max',
      ashPressure: 0,
      splashMode: 'none',
      heat: 0,
      heatFloor: 10,
      heatMode: true,
      cutCount: 0,
      bounty: { red: 0, blue: 0 },
      board: Array(9).fill(null),
      hands: { red: red.slice(0, 4), blue: blue.slice(0, 4) },
      decks: { red: red.slice(4), blue: blue.slice(4) },
      turn: rng() < 0.5 ? 'red' : 'blue',
      turnNo: 0,
      phase: 'playing',
      status: 'playing',
      thresholds: Object.fromEntries(LINE_IDS.map((lid) => [lid, 14])),
      lines: createEmptyLines(),
      clamp: { owner: 'blue', available: false, line: null, value: 0 },
      result: null,
    };
  }
  if (options.variant === 'plain') {
    const plainRule = {
      id: 'plain',
      name: '素版',
      short: '素版',
      desc: '单数字 · 固定 14 · 1 张镇盘 · 摸 4 打 1',
      scoreMode: 'max',
      threshold: 14,
      handSize: 4,
      ashPressure: 0,
      splashMode: 'none',
    };
    const plainThresholds = Object.fromEntries(LINE_IDS.map((lid) => [lid, 14]));
    const seedValue = 3 + Math.floor(rng() * 5);
    const seedCell = Math.floor(rng() * 9);
    const seed = makeInst(`p${seedValue}`, null, { neutral: true });
    const board = Array(9).fill(null);
    board[seedCell] = seed;
    return {
      variant: 'plain',
      plain: true,
      rule: plainRule,
      scoreMode: 'max',
      ashPressure: 0,
      splashMode: 'none',
      board,
      hands: { red: red.slice(0, 4), blue: blue.slice(0, 4) },
      decks: { red: red.slice(4), blue: blue.slice(4) },
      turn: rng() < 0.5 ? 'red' : 'blue',
      turnNo: 0,
      phase: 'playing',
      status: 'playing',
      thresholds: plainThresholds,
      lines: createEmptyLines(),
      clamp: { owner: 'blue', available: false, line: null, value: 0 },
      result: null,
    };
  }
  return {
    variant,
    rule: { ...rule, handSize },
    scoreMode: rule.scoreMode === 'min' ? 'min' : 'max',
    ashPressure: Math.max(0, Number(rule.ashPressure) || 0),
    splashMode: ['none', 'first', 'all'].includes(rule.splashMode) ? rule.splashMode : 'none',
    board: Array(9).fill(null),
    hands: { red: red.slice(0, handSize), blue: blue.slice(0, handSize) },
    decks: { red: red.slice(handSize), blue: blue.slice(handSize) },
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

export const ASH_PRESSURE = 4;

export function cardValueInLine(state, cell, inst = state.board[cell], lid) {
  if (!inst) return 0;
  // 死灰废纸：固定残压，绝对锁死；不受拨向/校码/溅射影响。
  if (inst.blank) return Number(state?.ashPressure ?? ASH_PRESSURE);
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
  let neutral = 0;
  let ash = 0;
  for (const cell of cells) {
    const inst = state.board[cell];
    if (!inst) continue;
    const value = cardValueInLine(state, cell, inst, lid);
    if (inst.blank) {
      ash += Number(state?.ashPressure ?? ASH_PRESSURE);
    } else if (inst.owner === 'red') {
      red += value;
    } else if (inst.owner === 'blue') {
      blue += value;
    } else {
      neutral += value;
    }
    cards.push({ cell, uid: inst.uid, cardId: inst.cardId, owner: inst.owner, neutral: Boolean(inst.neutral), value, blank: Boolean(inst.blank), ash: Boolean(inst.blank) });
  }
  const baseThreshold = state.thresholds?.[lid] ?? BASE_THRESHOLD;
  const threshold = state.pressure
    ? Math.max(Number(state.heatFloor ?? 10), baseThreshold - Number(state.heat || 0))
    : baseThreshold;
  const total = red + blue + neutral + ash;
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
    neutral,
    ash,
    spark: 0,
    clamp: 0,
    expanders: 0,
    baseThreshold: threshold,
    threshold,
    total,
    weld: false,
    hasChain: false,
    chainOwners: [],
    overloaded: state.pressure ? total >= threshold : total > threshold,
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
  if (!inst) return 0;
  if (inst.ember) return 3;
  if (!isActive(inst)) return 0;
  if (inst.neutral) return 0;
  const row = Number(inst.row) || 0;
  const col = Number(inst.col) || 0;
  const base = state?.scoreMode === 'min' ? Math.min(row, col) : Math.max(row, col);
  return inst.trait === 'gem' ? base * 2 : base;
}

export function livePoints(state) {
  let red = 0;
  let blue = 0;
  for (let cell = 0; cell < 9; cell += 1) {
    const inst = state.board[cell];
    if (!inst) continue;
    const p = cardPoints(state, cell, inst);
    if (inst.owner === 'red') red += p;
    else if (inst.owner === 'blue') blue += p;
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
  const variant = state.variant === 'white' ? 'white' : state.variant === 'plain' ? 'plain' : state.variant === 'pressure' ? 'pressure' : 'classic';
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
  const bounty = state.pressure ? (state.bounty || { red: 0, blue: 0 }) : { red: 0, blue: 0 };
  const redTotal = state.pressure ? (bounty.red || 0) : points.red + (bounty.red || 0);
  const blueTotal = state.pressure ? (bounty.blue || 0) : points.blue + (bounty.blue || 0);
  let winner = null;
  let decidedBy = 'points';
  if (redTotal > blueTotal) winner = 'red';
  else if (blueTotal > redTotal) winner = 'blue';
  else {
    winner = 'draw';
    decidedBy = 'draw';
  }
  return {
    lines,
    redLines,
    blueLines,
    redTotal,
    blueTotal,
    survivorRed: points.red,
    survivorBlue: points.blue,
    bounty,
    winner,
    decidedBy,
    variant,
    scoreMode: state.scoreMode === 'min' ? 'min' : 'max',
    ruleName: state.rule?.name || '标准局',
    handSize: state.rule?.handSize || 5,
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
    trait: card.trait || null,
    traitLabel: card.traitLabel || null,
    shieldUsed: false,
    chainUsed: false,
    ember: false,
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
      events.push({ type: 'rotate', direction: dir, cell, targetCell, cardId: target.cardId, before, after: { row: target.row, col: target.col } });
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
        direction: dir,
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

function linesOfCell(cell) {
  return [rowLine(cellRow(cell)), colLine(cellCol(cell))];
}

/**
 * 死灰余波：
 * - 只有存活牌可被裁；死灰 4/4 绝缘。
 * - 同批先全部翻面，再统一向四邻存活牌 +1/+1 溅射。
 * - 溅射可能抬高相邻线，触发下一轮连爆；无存活牌可裁的线直接 stalled。
 */
/**
 * 压力锅：每一轮同时读六线，标记所有该裁的牌，按格去重后一次移除，
 * 再统一降红线。这样对角线镜像局面不会因横/纵结算顺序不同而分叉。
 */
function settlePressure(work) {
  const rounds = [];
  let guard = 0;
  while (guard < 80) {
    guard += 1;
    const lines = Object.fromEntries(LINE_IDS.map((lid) => [lid, computeLineData(work, lid)]));
    const bursts = [];
    const cutMap = new Map();
    for (const lid of LINE_IDS) {
      const d = lines[lid];
      if (!d.overloaded) continue;
      const live = d.cards.filter((c) => !c.blank);
      if (!live.length) continue;
      const peak = Math.max(...live.map((c) => c.value));
      const selected = live.filter((c) => c.value === peak);
      const cutCards = selected.map((c) => ({ cell: c.cell, cardId: c.cardId, owner: c.owner, value: c.value, trait: null }));
      bursts.push({
        type: 'burst',
        line: lid,
        cutCells: selected.map((c) => c.cell),
        cutCards,
        shielded: [],
        chainHits: [],
        splashed: [],
        pressure: d.total,
        threshold: d.threshold,
        round: rounds.length + 1,
        reverse: false,
      });
      for (const c of cutCards) {
        if (!cutMap.has(c.cell)) cutMap.set(c.cell, { ...c, lines: [] });
        cutMap.get(c.cell).lines.push(lid);
      }
    }
    if (!bursts.length) break;
    const cutItems = [...cutMap.values()];
    for (const c of cutItems) work.board[c.cell] = null;
    work.cutCount = (work.cutCount || 0) + cutItems.length;
    work.heat = (work.heat || 0) + cutItems.length;
    work.bounty[work.turn] = (work.bounty[work.turn] || 0) + cutItems.length;

    const events = [...bursts];
    for (const c of cutItems) {
      events.push({
        type: 'cut',
        cell: c.cell,
        cardId: c.cardId,
        owner: c.owner,
        value: c.value,
        line: c.lines[0],
        lines: c.lines,
        removed: true,
        ash: false,
        ember: false,
      });
    }
    rounds.push({
      line: bursts.map((b) => b.line),
      lines: bursts.map((b) => b.line),
      cutCells: cutItems.map((c) => c.cell),
      shielded: [],
      splashed: [],
      pressure: bursts.reduce((sum, b) => sum + b.pressure, 0),
      events,
      state: clone(work),
    });
  }
  return { rounds, stalled: [] };
}

function settleBursts(work, triggerCell = null) {
  if (work.pressure) return settlePressure(work);
  const rounds = [];
  const stalled = new Set();
  const reverseLines = new Set();
  let focus = new Set();
  let guard = 0;
  const triggerTrait = work.plain && triggerCell != null ? work.board[triggerCell]?.trait : null;
  while (guard < 80) {
    guard += 1;
    const lines = Object.fromEntries(LINE_IDS.map((lid) => [lid, computeLineData(work, lid)]));
    const overloaded = LINE_IDS.filter((lid) => !stalled.has(lid) && lines[lid].overloaded);
    if (!overloaded.length) break;
    const preferred = overloaded.filter((lid) => focus.has(lid));
    const lid = (preferred.length ? preferred : overloaded)[0];
    const d = lines[lid];
    const candidates = d.cards.filter((c) => !c.blank);
    if (!candidates.length) {
      stalled.add(lid);
      focus.delete(lid);
      continue;
    }

    // 逆爆：只有「这张牌落子触发」的线才改裁最小；它先躺在桌上被别的牌引爆，仍按最大。
    const reverse = Boolean(
      work.plain &&
      triggerTrait === 'reverse' &&
      triggerCell != null &&
      !reverseLines.has(lid) &&
      linesOfCell(triggerCell).includes(lid),
    );
    if (reverse) reverseLines.add(lid);
    let value = reverse ? Infinity : -Infinity;
    for (const c of candidates) value = reverse ? Math.min(value, c.value) : Math.max(value, c.value);
    let selected = candidates.filter((c) => c.value === value);

    // 护盾：若本次将被裁的牌里有首次护盾，盾吸收这次爆裂，整线本次不再裁。
    const shielded = [];
    if (work.plain) {
      selected = selected.filter((c) => {
        const inst = work.board[c.cell];
        if (inst?.trait === 'shield' && !inst.shieldUsed) {
          inst.shieldUsed = true;
          inst.shielded = true;
          shielded.push({ cell: c.cell, cardId: c.cardId, owner: c.owner });
          return false;
        }
        return true;
      });
    }
    if (work.plain && shielded.length && selected.length === 0) {
      const events = [
        { type: 'burst', line: lid, cutCells: [], cutCards: [], shielded, splashed: [], pressure: d.total, threshold: d.threshold, round: rounds.length + 1 },
        ...shielded.map((x) => ({ type: 'shield', ...x, line: lid })),
      ];
      rounds.push({ line: lid, cutCells: [], shielded, splashed: [], pressure: d.total, events, state: clone(work) });
      stalled.add(lid);
      focus.delete(lid);
      continue;
    }

    // 连坐：被裁的诺蒙会拉同线次大的存活牌一起下去；护盾仍可挡。
    const chainHits = [];
    if (work.plain) {
      const already = new Set(selected.map((c) => c.cell));
      let guardChain = 0;
      for (let idx = 0; idx < selected.length && guardChain < 6; idx += 1) {
        const inst = work.board[selected[idx].cell];
        if (inst?.trait !== 'chain' || inst.chainUsed) continue;
        inst.chainUsed = true;
        const next = candidates
          .filter((c) => !already.has(c.cell) && !selected.some((s) => s.cell === c.cell))
          .sort((a, b) => b.value - a.value)[0];
        if (!next) continue;
        const nextInst = work.board[next.cell];
        if (nextInst?.trait === 'shield' && !nextInst.shieldUsed) {
          nextInst.shieldUsed = true;
          nextInst.shielded = true;
          shielded.push({ cell: next.cell, cardId: next.cardId, owner: next.owner, chainedBy: selected[idx].cell });
          continue;
        }
        already.add(next.cell);
        selected.push(next);
        chainHits.push({ fromCell: selected[idx].cell, cell: next.cell, cardId: next.cardId, owner: next.owner, value: next.value });
        guardChain += 1;
      }
    }

    const cutCells = selected.map((c) => c.cell);
    const cutCards = selected.map((c) => ({ cell: c.cell, cardId: c.cardId, owner: c.owner, value: c.value, trait: work.board[c.cell]?.trait || null }));

    // 压力锅：被裁牌直接移除，空格可继续落子；普通局仍翻成废纸。
    if (work.pressure) {
      for (const c of cutCards) work.board[c.cell] = null;
      work.cutCount = (work.cutCount || 0) + cutCards.length;
      work.heat = (work.heat || 0) + cutCards.length;
      work.bounty[work.turn] = (work.bounty[work.turn] || 0) + cutCards.length;
    } else {
      // 先整批结算：普通牌 0/0，余烬牌保留主人计 3 分，压力归 0。
      for (const c of cutCards) {
        const inst = work.board[c.cell];
        const ember = inst.trait === 'ember';
        inst.blank = true;
        inst.ash = !ember;
        inst.ember = ember;
        if (!ember) inst.owner = null;
        const ashValue = ember ? 0 : Number(work.ashPressure ?? ASH_PRESSURE);
        inst.ashValue = ashValue;
        inst.row = ashValue;
        inst.col = ashValue;
        inst.rotation = 0;
      }
    }

    // 死灰局仍保留十字溅射；素版没有死灰/溅射。
    const splashed = [];
    const splashMode = work.splashMode || 'all';
    const shouldSplash = !work.plain && splashMode !== 'none' && (splashMode !== 'first' || rounds.length === 0);
    if (shouldSplash) {
      for (const cell of cutCells) {
        for (const targetCell of neighborCells(cell, ORTH)) {
          const target = work.board[targetCell];
          if (!isActive(target)) continue;
          target.row = Math.max(0, Number(target.row) + 1);
          target.col = Math.max(0, Number(target.col) + 1);
          splashed.push({ fromCell: cell, targetCell, targetUid: target.uid, amount: 1 });
        }
      }
    }

    const events = [
      {
        type: 'burst',
        line: lid,
        cutCells,
        cutCards,
        shielded,
        chainHits,
        splashed,
        pressure: d.total,
        threshold: d.threshold,
        round: rounds.length + 1,
        reverse,
      },
    ];
    for (const c of cutCards) {
      events.push({
        type: 'cut',
        cell: c.cell,
        cardId: c.cardId,
        owner: c.owner,
        line: lid,
        value: c.value,
        trait: c.trait,
        ash: work.pressure ? false : !work.board[c.cell]?.ember,
        ember: work.pressure ? false : Boolean(work.board[c.cell]?.ember),
        removed: Boolean(work.pressure),
      });
    }
    for (const x of shielded) events.push({ type: 'shield', ...x, line: lid });
    for (const x of chainHits) events.push({ type: 'chain', ...x, line: lid });
    for (const x of splashed) events.push({ type: 'splash', ...x });

    focus = new Set();
    for (const cell of cutCells) for (const l of linesOfCell(cell)) focus.add(l);
    for (const x of splashed) for (const l of linesOfCell(x.targetCell)) focus.add(l);
    rounds.push({ line: lid, cutCells, shielded, splashed, pressure: d.total, events, state: clone(work) });
  }
  return { rounds, stalled: [...stalled] };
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
  const { rounds } = settleBursts(work, cell);

  const steps = [
    { kind: 'place', state: placeState, cell, events: [] },
    { kind: 'onPlay', state: onPlayState, cell, events: verbEvents },
  ];
  for (const round of rounds) {
    steps.push({ kind: 'burst', state: round.state, events: round.events });
  }

  if (work.plain && work.decks[actor].length) {
    work.hands[actor].push(work.decks[actor].shift());
  }
  work.turn = otherColor(actor);
  finishInPlace(work);
  return {
    state: work,
    steps,
    events: [...verbEvents, ...rounds.flatMap((r) => r.events)],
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
      out.push(`${cellLabel(ev.cell)} 的【${name}】被裁成 4/4 死灰（${LINE_META[ev.line].short}）。`);
    } else if (ev.type === 'splash') {
      const target = ev.targetUid ? '' : '';
      out.push(`${cellLabel(ev.targetCell)} 被十字溅射 +1/+1${target}。`);
    } else if (ev.type === 'burst') {
      out.push(`4:44 · ${LINE_META[ev.line].label} 超压 ${ev.pressure} / ${ev.threshold}，裁剪 ${ev.cutCells.length} 张，溅射 ${ev.splashed?.length || 0} 处。`);
    }
  }
  return out;
}
