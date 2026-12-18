/**
 * 白牌试验模拟器
 * ------------------------------------------------------------
 * 只用 1–8 的数字牌，验证最基础的六线规则：
 *   落子 → 六线求和 → 超过 14 裁最高 → 九格落满 → 赢线多者胜 → 平线比存活牌点数和。
 * 不涉及异能、铜嘴与铜夹。
 *
 * 运行：node scripts/white-sim.mjs [games]
 */
import {
  LINE_IDS,
  cardFaceValue,
  computeLineData,
  createGame,
  makeRng,
  playCard,
} from '../src/game/engine.js';
import { WHITE_DECK, getCard } from '../src/game/cards.js';

const GAMES = Number(process.argv[2] || 600) || 600;

function legalActions(state) {
  const actor = state.turn;
  const empties = [];
  for (let c = 0; c < 9; c++) if (!state.board[c]) empties.push(c);
  const out = [];
  for (const cardId of state.hands[actor]) {
    const plain = Boolean(getCard(cardId).plain);
    for (const cell of empties) {
      out.push({ cardId, cell, rotation: 0 });
      if (plain) out.push({ cardId, cell, rotation: 1 });
    }
  }
  return out;
}

function lineScore(state, color) {
  let lineDiff = 0;
  let ownPoints = 0;
  let oppPoints = 0;
  for (const lid of LINE_IDS) {
    const d = computeLineData(state, lid);
    const me = color === 'red' ? d.red : d.blue;
    const other = color === 'red' ? d.blue : d.red;
    if (me > other) lineDiff += 1;
    else if (me < other) lineDiff -= 1;
    ownPoints += me;
    oppPoints += other;
  }
  return { lineDiff, ownPoints, oppPoints };
}

/** 简单的一步贪心：看落子之后的战线差、点数差，以及对自家大牌被裁的预防。 */
function greedyAction(state, { bias = 0 } = {}) {
  const actions = legalActions(state);
  let best = null;
  let bestScore = -Infinity;
  for (const action of actions) {
    let after;
    try {
      after = playCard(state, action, { trace: false }).state;
    } catch {
      continue;
    }
    const { lineDiff, ownPoints, oppPoints } = lineScore(after, state.turn);
    let score = (ownPoints - oppPoints) * 12 + lineDiff * 10;
    // 自家大牌在“差 3 点内”的线上当最高牌，扣风险分
    for (const lid of LINE_IDS) {
      const d = computeLineData(after, lid);
      if (d.overloaded) continue;
      const margin = d.threshold - d.total;
      if (margin > 3) continue;
      let top = 0;
      let topOwner = null;
      for (const c of d.cards) {
        if (c.blank) continue;
        if (c.value > top) {
          top = c.value;
          topOwner = c.owner;
        }
      }
      if (topOwner === state.turn) score -= top * (4 - margin) * 2;
    }
    // 时序偏置：正数偏向早出大牌，负数偏向留大牌
    if (bias) score += bias * getCard(action.cardId).base;
    if (score > bestScore) {
      bestScore = score;
      best = action;
    }
  }
  return best;
}

function randomAction(state, rng) {
  const actions = legalActions(state);
  return actions[Math.floor(rng() * actions.length)];
}

function runGame(policyRed, policyBlue, seed, opts = {}) {
  const { redCount = 5, blueCount = 5, first = 'red' } = opts;
  const rng = makeRng(seed * 7919 + 13);
  let s = createGame(WHITE_DECK, WHITE_DECK, { rng: makeRng(seed * 37 + 5), variant: 'white' });
  s.hands.red = s.hands.red.slice(0, redCount);
  s.hands.blue = s.hands.blue.slice(0, blueCount);
  s.turn = first;
  let cuts = 0;
  const cutValues = [];
  let turns = 0;
  while (s.status === 'playing' && turns++ < 20) {
    const before = s.board.map((x) => (x && !x.blank ? cardFaceValue(x) : 0));
    const policy = s.turn === 'red' ? policyRed : policyBlue;
    const action = policy(s, rng);
    if (!action) break;
    s = playCard(s, action, { trace: false }).state;
    for (let c = 0; c < 9; c++) {
      if (before[c] && s.board[c]?.blank) {
        cuts += 1;
        cutValues.push(before[c]);
      }
    }
  }
  return { state: s, cuts, cutValues };
}

function summarize(name, rows) {
  let red = 0;
  let blue = 0;
  let draw = 0;
  let lineTie = 0;
  let cuts = 0;
  let redPts = 0;
  let bluePts = 0;
  for (const row of rows) {
    const w = row.state.result?.winner || 'draw';
    if (w === 'red') red += 1;
    else if (w === 'blue') blue += 1;
    else draw += 1;
    if (row.state.result && row.state.result.redLines === row.state.result.blueLines) lineTie += 1;
    cuts += row.cuts;
    redPts += row.state.result?.redTotal || 0;
    bluePts += row.state.result?.blueTotal || 0;
  }
  const n = rows.length;
  const pct = (v) => `${((v / n) * 100).toFixed(1)}%`;
  console.log(
    `${name.padEnd(22)} n=${String(n).padStart(4)}  red ${pct(red).padStart(6)}  blue ${pct(blue).padStart(6)}  draw ${pct(draw).padStart(5)}` +
      `  | 平均点数 ${(redPts / n).toFixed(1)}:${(bluePts / n).toFixed(1)}  平线 ${pct(lineTie).padStart(6)}  | 平均裁剪 ${(cuts / n).toFixed(2)}`,
  );
  const bucket = new Map();
  for (const row of rows) {
    for (const v of row.cutValues) bucket.set(v, (bucket.get(v) || 0) + 1);
  }
  const order = [...bucket.keys()].sort((a, b) => a - b);
  if (order.length) {
    console.log('  被裁牌面值分布：' + order.map((v) => `${v}×${bucket.get(v)}`).join('  '));
  }
}

function batch(name, redPolicy, bluePolicy, n, opts) {
  const rows = [];
  for (let seed = 1; seed <= n; seed++) rows.push(runGame(redPolicy, bluePolicy, seed, opts));
  summarize(name, rows);
  return rows;
}

// 1) 纯随机：看基础盘面本身的倾向
batch('随机 vs 随机', (s, rng) => randomAction(s, rng), (s, rng) => randomAction(s, rng), Math.min(GAMES, 2000));

// 2) 同样贪心：看先手优势
batch('贪心 vs 贪心', (s) => greedyAction(s), (s) => greedyAction(s), GAMES);

// 3) 贪心对随机：看有没有“技巧”
batch('贪心(红) vs 随机', (s) => greedyAction(s), (s, rng) => randomAction(s, rng), GAMES);

// 4) 早出大牌 vs 留大牌：同一套贪心，只加时序偏置
batch('早出大牌 vs 留大牌', (s) => greedyAction(s, { bias: 20 }), (s) => greedyAction(s, { bias: -20 }), GAMES);

// 5) 交换座位，抵消先手
batch('留大牌(红) vs 早出(蓝)', (s) => greedyAction(s, { bias: -20 }), (s) => greedyAction(s, { bias: 20 }), GAMES);
// 6) 手牌张数与座位的对照：5 张先手 / 4 张先手 / 4+5 互换 / 4v4 空一格
batch('4v4 · 空一格', (s) => greedyAction(s), (s) => greedyAction(s), GAMES, { redCount: 4, blueCount: 4, first: 'red' });

batch('4v4 · 空一格 · 随机', (s, rng) => randomAction(s, rng), (s, rng) => randomAction(s, rng), Math.min(GAMES, 2000), { redCount: 4, blueCount: 4, first: 'red' });
