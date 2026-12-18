import test from 'node:test';
import assert from 'node:assert/strict';
import { RECOMMENDED_DECK, AI_RECOMMENDED_DECK } from '../src/game/cards.js';
import { createGame, legalPlayActions, makeRng, playCard } from '../src/game/engine.js';
import { aiNextAction, applyAIAction, evaluateState } from '../src/game/ai.js';

test('AI 开局：返回合法落子并推进对局', () => {
  const s = createGame(RECOMMENDED_DECK, AI_RECOMMENDED_DECK, { rng: makeRng(11) });
  const afterRed = playCard(s, legalPlayActions(s)[0]).state;
  assert.equal(afterRed.turn, 'blue');
  const t0 = Date.now();
  const action = aiNextAction(afterRed, 'blue');
  assert.ok(action && action.type === 'play');
  const legal = legalPlayActions(afterRed);
  assert.ok(legal.some((a) => a.cardId === action.cardId && a.cell === action.cell));
  const afterBlue = applyAIAction(afterRed, action);
  assert.equal(afterBlue.turn, 'red');
  assert.ok(Date.now() - t0 < 5000);
});

test('AI 不读对手真实手牌：公开局面相同，红方手牌不同也走同一步', () => {
  const s = createGame(RECOMMENDED_DECK, AI_RECOMMENDED_DECK, { rng: makeRng(11) });
  const afterRed = playCard(s, legalPlayActions(s)[0]).state;
  const a = structuredClone(afterRed);
  const b = structuredClone(afterRed);
  a.hands.red = ['01', '04', '10', '14'];
  b.hands.red = ['02', '05', '08', '15'];
  assert.deepEqual(aiNextAction(a, 'blue'), aiNextAction(b, 'blue'));
});

test('AI 自对弈：多个种子正常终局', () => {
  for (let seed = 1; seed <= 6; seed += 1) {
    let s = createGame(RECOMMENDED_DECK, AI_RECOMMENDED_DECK, { rng: makeRng(seed * 41) });
    let guard = 0;
    while (s.status === 'playing') {
      if (++guard > 30) throw new Error('AI 自对弈未终止');
      const action = aiNextAction(s, s.turn);
      assert.ok(action);
      s = applyAIAction(s, action);
    }
    assert.equal(s.status, 'finished');
    assert.equal(s.board.every(Boolean), true);
    assert.ok(s.result);
  }
});

test('终局评估：胜方为正、负方为负、平局为 0', () => {
  const rng = makeRng(123);
  let s = createGame(RECOMMENDED_DECK, AI_RECOMMENDED_DECK, { rng });
  while (s.status === 'playing') {
    const actions = legalPlayActions(s);
    s = playCard(s, actions[Math.floor(rng() * actions.length)]).state;
  }
  if (s.result.winner === 'red') {
    assert.ok(evaluateState(s, 'red') > 900000);
    assert.ok(evaluateState(s, 'blue') < -900000);
  } else if (s.result.winner === 'blue') {
    assert.ok(evaluateState(s, 'blue') > 900000);
    assert.ok(evaluateState(s, 'red') < -900000);
  } else {
    assert.equal(evaluateState(s, 'red'), 0);
    assert.equal(evaluateState(s, 'blue'), 0);
  }
});

test('AI 执红/执蓝都能打完整局', () => {
  let s = createGame(RECOMMENDED_DECK, AI_RECOMMENDED_DECK, { rng: makeRng(901) });
  let guard = 0;
  while (s.status === 'playing') {
    if (++guard > 30) throw new Error('AI 对局未终止');
    const action = aiNextAction(s, s.turn);
    assert.ok(action);
    s = applyAIAction(s, action);
  }
  assert.equal(s.status, 'finished');
  assert.equal(s.board.every(Boolean), true);
});
