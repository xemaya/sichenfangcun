/**
 * 对手 AI · 西堤街坊牌手
 * 1 层贪心：枚举所有落子，按点数、裁剪差、线路压力与自危程度评分。
 * 只读公开盘面与自己的手牌，不读取对方手牌。
 */
import { LINE_IDS, cardPoints, computeLineData, legalPlayActions, passTurn, playCard } from './engine.js';

const WIN = 1_000_000;

export function evaluateState(state, perspective = 'blue') {
  if (state.status === 'finished' && state.result) {
    const r = state.result;
    if (r.winner === 'draw') return 0;
    const win = r.winner === perspective;
    const diff = (perspective === 'red' ? r.redTotal - r.blueTotal : r.blueTotal - r.redTotal);
    return (win ? WIN : -WIN) + diff * 8;
  }
  const opp = perspective === 'red' ? 'blue' : 'red';
  let ownPts = 0;
  let oppPts = 0;
  let ownBlank = 0;
  let oppBlank = 0;
  for (const inst of state.board) {
    if (!inst) continue;
    if (inst.blank) continue;
    const p = cardPoints(state, 0, inst);
    if (inst.owner === perspective) ownPts += p;
    else oppPts += p;
  }
  let value = (ownPts - oppPts) * 10 + (oppBlank - ownBlank) * 3;
  for (const lid of LINE_IDS) {
    const d = computeLineData(state, lid);
    let own = 0;
    let enemy = 0;
    for (const c of d.cards) {
      if (c.blank) continue;
      if (c.owner === perspective) own += c.value;
      else enemy += c.value;
    }
    if (own > enemy) value += 1.5;
    value += (own - enemy) * 0.04;
    const danger = Math.max(0, d.total - (d.threshold - 3));
    if (own > 0) value -= danger * 0.25;
    if (enemy > 0) value += danger * 0.18;
    // 临界区高价值牌：隔壁一旦爆裂溅射 +1 就会陪葬。
    let exposedHigh = false;
    for (const c of d.cards) {
      if (c.blank || c.owner !== perspective) continue;
      const inst = state.board[c.cell];
      if (inst && Math.max(Number(inst.row) || 0, Number(inst.col) || 0) >= 6) exposedHigh = true;
    }
    if (exposedHigh && d.total >= d.threshold - 1 && d.total <= d.threshold) value -= 10;
  }
  return value;
}

export function aiNextAction(state, aiColor = 'blue') {
  if (!state || state.status !== 'playing' || state.turn !== aiColor) return null;
  const actions = legalPlayActions(state);
  if (!actions.length) return { type: 'pass' };
  let best = null;
  let bestScore = -Infinity;
  for (const action of actions) {
    let res;
    try {
      res = playCard(state, action);
    } catch {
      continue;
    }
    const score = evaluateState(res.state, aiColor);
    if (score > bestScore + 1e-9) {
      bestScore = score;
      best = action;
    }
  }
  return best;
}

export function applyAIAction(state, action) {
  if (!action) return state;
  if (action.type === 'pass') return passTurn(state);
  return playCard(state, action).state;
}
