/**
 * 对手 AI · 雾港守夜人
 * 轻量两级推演：
 *   1. 用启发式给所有「手牌 × 空槽 × 目标」快速排序；
 *   2. 对前 12 个候选，模拟红方最优回应，选最抗揍的一手。
 * 微调夹在落子前评分；落子后的 postPlay 窗口则逐一比较 6 条战线 × ±2。
 * 没有随机数（同局面必走同一步），也没有任何隐藏信息（只读公开盘面与自己的手牌）。
 */
import { getCard } from './cards.js';
import {
  LINE_IDS,
  applyClamp,
  computeLineData,
  legalPlayActions,
  otherColor,
  passTurn,
  playCard,
} from './engine.js';

const WIN = 1_000_000;
const QUICK_CANDIDATES = 12;
const CLAMP_SHORTLIST = 2;
const CLAMP_PLAYS_PER_LINE = 3;

/** 从指定视角评估当前或已终局局面。 */
export function evaluateState(state, perspective = 'blue') {
  const opp = otherColor(perspective);
  if (state.status === 'finished' && state.result) {
    const r = state.result;
    if (r.winner === 'draw') return 0;
    const win = r.winner === perspective;
    const lineDiff = (perspective === 'red' ? r.redLines - r.blueLines : r.blueLines - r.redLines);
    const totalDiff = (perspective === 'red' ? r.redTotal - r.blueTotal : r.blueTotal - r.redTotal);
    return (win ? WIN : -WIN) + lineDiff * 40 + totalDiff * 1.2;
  }
  let value = 0;
  let aiTotal = 0;
  let oppTotal = 0;
  for (const lid of LINE_IDS) {
    const d = computeLineData(state, lid);
    const own = perspective === 'red' ? d.red : d.blue;
    const other = perspective === 'red' ? d.blue : d.red;
    aiTotal += own;
    oppTotal += other;
    const diff = own - other;
    if (diff > 0) value += 32 + Math.min(diff, 15) * 1.2;
    else if (diff < 0) value -= 32 + Math.min(-diff, 15) * 1.2;
  }
  value += (aiTotal - oppTotal) * 2.2;
  return value;
}

function safeApplyClamp(state, line, sign) {
  return applyClamp(state, line, sign, { trace: false }).state;
}
function safePlay(state, action) {
  return playCard(state, action, { trace: false }).state;
}

/** 落子（或任何动作）结束后，把状态推进到“该对方行动”的视角，用于评分。 */
function quickAfterAI(state, aiColor) {
  if (state.status === 'finished') return evaluateState(state, aiColor);
  if (state.turn === aiColor && state.phase === 'postPlay') {
    // 快速评分中假设用夹选择最优：先看结束回合
    let best = evaluateState(passTurn(state), aiColor);
    if (state.clamp.available && state.clamp.owner === aiColor) {
      for (const line of LINE_IDS) {
        for (const sign of [2, -2]) {
          let t = safeApplyClamp(state, line, sign);
          if (t.status !== 'finished') t = passTurn(t);
          best = Math.max(best, evaluateState(t, aiColor));
        }
      }
    }
    return best;
  }
  return evaluateState(state, aiColor);
}

function quickAfterPlay(state, action, aiColor) {
  return quickAfterAI(safePlay(state, action), aiColor);
}

/** 对方回合的最优回应（取对 AI 最不利的结果）。 */
function worstReplyScore(stateAfterAI, aiColor) {
  let s = stateAfterAI;
  if (s.status === 'finished') return evaluateState(s, aiColor);
  if (s.turn === aiColor) {
    if (s.phase === 'postPlay') s = passTurn(s);
    else return evaluateState(s, aiColor);
  }
  if (s.status === 'finished') return evaluateState(s, aiColor);
  const opp = otherColor(aiColor);
  const actions = legalPlayActions(s);
  if (actions.length === 0) return evaluateState(s, aiColor);
  let worst = Number.POSITIVE_INFINITY;
  for (const action of actions) {
    let after = safePlay(s, action);
    let value;
    if (after.status === 'finished') {
      value = evaluateState(after, aiColor);
    } else if (after.phase === 'postPlay' && after.turn === opp) {
      // 若对方也有微调夹（例如玩家执蓝、AI 执红），把对方的用夹/不用夹都算进最优回应。
      if (after.clamp.available && after.clamp.owner === opp) {
        let oppBest = evaluateState(passTurn(after), aiColor);
        for (const line of LINE_IDS) {
          for (const sign of [2, -2]) {
            let t = safeApplyClamp(after, line, sign);
            if (t.status !== 'finished') t = passTurn(t);
            oppBest = Math.min(oppBest, evaluateState(t, aiColor));
          }
        }
        value = oppBest;
      } else {
        value = evaluateState(passTurn(after), aiColor);
      }
    } else {
      value = evaluateState(after, aiColor);
    }
    if (value < worst) worst = value;
  }
  return worst;
}

/** 完整深度：AI 落子 + 对手最强回应。落子后的微调夹交由 postPlay 的专门决策另行处理。 */
function fullScoreAfterPlay(state, action, aiColor) {
  let after = safePlay(state, action);
  if (after.status === 'finished') return evaluateState(after, aiColor);
  if (after.turn === aiColor && after.phase === 'postPlay') after = passTurn(after);
  return worstReplyScore(after, aiColor);
}

function actionSortKey(action) {
  if (action.type === 'clamp') return `${action.line}:${action.sign}`;
  if (action.type === 'pass') return 'pass';
  return `${action.cardId}:${action.cell}:${action.target ?? 'x'}`;
}

function rankActions(actions) {
  return [...actions].sort((a, b) => actionSortKey(a).localeCompare(actionSortKey(b)));
}

/**
 * 选择当前局面下 AI 的下一步。
 * @param {object} state
 * @param {'red'|'blue'} aiColor
 * @returns {{type:'play',cardId:string,cell:number,target?:number}|{type:'clamp',line:string,sign:number}|{type:'pass'}|null}
 */
export function aiNextAction(state, aiColor = 'blue') {
  if (!state || state.status !== 'playing' || state.turn !== aiColor) return null;
  if (state.phase === 'postPlay') return choosePostPlay(state, aiColor);
  if (state.phase !== 'playing') return null;
  return choosePlaying(state, aiColor);
}

function chooseBestPlay(state, aiColor, shortlist = QUICK_CANDIDATES) {
  const actions = rankActions(legalPlayActions(state));
  if (actions.length === 0) return { action: null, score: -Infinity };
  const quick = actions
    .map((action) => ({ action, q: quickAfterPlay(state, action, aiColor) }))
    .sort((a, b) => b.q - a.q || actionSortKey(a.action).localeCompare(actionSortKey(b.action)));
  const pool = quick.slice(0, Math.min(shortlist, quick.length));
  let best = { action: pool[0].action, score: -Infinity, quick: pool[0].q };
  for (const item of pool) {
    let score;
    const after = safePlay(state, item.action);
    if (after.status === 'finished') score = evaluateState(after, aiColor);
    else {
      let next = after;
      if (next.turn === aiColor && next.phase === 'postPlay') next = passTurn(next);
      score = worstReplyScore(next, aiColor);
    }
    if (score > best.score + 1e-9 || (Math.abs(score - best.score) < 1e-9 && item.q > best.quick)) {
      best = { action: item.action, score, quick: item.q };
    }
  }
  return best;
}

function choosePlaying(state, aiColor) {
  const base = chooseBestPlay(state, aiColor, QUICK_CANDIDATES);
  if (!base.action) return null;
  if (!(state.clamp.available && state.clamp.owner === aiColor)) return base.action;

  // 落子前用夹：先快速排出 12 种微调夹 × 最佳落子的组合，再对前 2 种做二步推演。
  const clampCandidates = [];
  for (const line of LINE_IDS) {
    for (const sign of [2, -2]) {
      let afterClamp = safeApplyClamp(state, line, sign);
      if (afterClamp.status === 'finished') {
        clampCandidates.push({ clamp: { type: 'clamp', line, sign }, q: evaluateState(afterClamp, aiColor), plays: [], afterClamp });
        continue;
      }
      if (afterClamp.turn !== aiColor || afterClamp.phase !== 'playing') continue;
      const plays = legalPlayActions(afterClamp);
      if (plays.length === 0) continue;
      const ranked = plays
        .map((action) => ({ action, q: quickAfterPlay(afterClamp, action, aiColor) }))
        .sort((a, b) => b.q - a.q || actionSortKey(a.action).localeCompare(actionSortKey(b.action)))
        .slice(0, CLAMP_PLAYS_PER_LINE);
      clampCandidates.push({ clamp: { type: 'clamp', line, sign }, q: ranked[0].q, plays: ranked, afterClamp });
    }
  }
  clampCandidates.sort((a, b) => b.q - a.q || actionSortKey(a.clamp).localeCompare(actionSortKey(b.clamp)));

  let bestClamp = null;
  let bestClampScore = -Infinity;
  for (const cand of clampCandidates.slice(0, CLAMP_SHORTLIST)) {
    let candBest = -Infinity;
    for (const item of cand.plays) {
      let after = safePlay(cand.afterClamp, item.action);
      let score;
      if (after.status === 'finished') score = evaluateState(after, aiColor);
      else {
        if (after.turn === aiColor && after.phase === 'postPlay') after = passTurn(after);
        score = worstReplyScore(after, aiColor);
      }
      if (score > candBest) candBest = score;
    }
    // 很保守地偏向“把夹留到落子后”：只有明显更好才在落子前用掉。
    if (candBest > bestClampScore) {
      bestClampScore = candBest;
      bestClamp = cand.clamp;
    }
  }
  if (bestClamp && bestClampScore > base.score + 3) return bestClamp;
  return base.action;
}

function choosePostPlay(state, aiColor) {
  if (!(state.clamp.available && state.clamp.owner === aiColor)) return { type: 'pass' };

  let passState = passTurn(state);
  let bestAction = { type: 'pass' };
  let bestScore = passState.status === 'finished' ? evaluateState(passState, aiColor) : worstReplyScore(passState, aiColor);

  for (const line of LINE_IDS) {
    for (const sign of [2, -2]) {
      let t = safeApplyClamp(state, line, sign);
      if (t.status === 'finished') {
        const v = evaluateState(t, aiColor);
        if (v > bestScore + 0.5) {
          bestScore = v;
          bestAction = { type: 'clamp', line, sign };
        }
        continue;
      }
      t = passTurn(t);
      const v = t.status === 'finished' ? evaluateState(t, aiColor) : worstReplyScore(t, aiColor);
      if (v > bestScore + 0.5) {
        bestScore = v;
        bestAction = { type: 'clamp', line, sign };
      }
    }
  }
  return bestAction;
}

/** 执行一个 AI 动作（并应用），方便测试与无 UI 回放。 */
export function applyAIAction(state, action) {
  if (!action) return state;
  if (action.type === 'play') return safePlay(state, action);
  if (action.type === 'clamp') return safeApplyClamp(state, action.line, action.sign);
  if (action.type === 'pass') return passTurn(state);
  throw new Error(`未知 AI 动作：${action.type}`);
}
