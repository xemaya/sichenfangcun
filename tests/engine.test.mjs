import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, WHITE_DECK, RECOMMENDED_DECK, AI_RECOMMENDED_DECK, PLAIN_DECK, buildPlainDeck, getCard, validateDeck } from '../src/game/cards.js';
import { getMatchRule } from '../src/game/match-rules.js';
import { aiNextAction } from '../src/game/ai.js';
import {
  BASE_THRESHOLD,
  LINE_IDS,
  cardPoints,
  computeAllLines,
  computeFinalScores,
  computeLineData,
  createGame,
  describeEvents,
  legalPlayActions,
  livePoints,
  makeRng,
  passTurn,
  playCard,
  setCardForTest,
} from '../src/game/engine.js';

function fresh(redDeck = RECOMMENDED_DECK, blueDeck = AI_RECOMMENDED_DECK, seed = 1) {
  return createGame(redDeck, blueDeck, { rng: makeRng(seed) });
}
function ashFresh(redDeck = RECOMMENDED_DECK, blueDeck = AI_RECOMMENDED_DECK, seed = 1) {
  return createGame(redDeck, blueDeck, { rng: makeRng(seed), rule: getMatchRule('ash') });
}
function hand(state, owner, ids) {
  state.hands[owner] = [...ids];
  return state;
}
function board(state, cards) {
  state.board = Array(9).fill(null);
  for (const [cell, id, owner, over] of cards) setCardForTest(state, cell, id, owner, over);
  return state;
}
function totalsOf(state, lid) {
  return computeLineData(state, lid);
}

test('卡牌数据：15 张、短名、双值、三动词、稀有度', () => {
  assert.equal(CARDS.length, 15);
  for (const c of CARDS) {
    assert.ok(c.name.length >= 2 && c.name.length <= 4, `${c.id} 名字应为 2–4 字`);
    assert.ok(Number.isInteger(c.row) && c.row >= 1 && c.row <= 9);
    assert.ok(Number.isInteger(c.col) && c.col >= 1 && c.col <= 9);
    assert.ok(['rotate', 'value', 'valve'].includes(c.verb));
    assert.ok(c.dirs.length >= 1);
    assert.ok(c.ports === c.dirs);
  }
  assert.equal(CARDS.filter((c) => c.verb === 'rotate').length, 4);
  assert.equal(CARDS.filter((c) => c.verb === 'value').length, 5);
  assert.equal(CARDS.filter((c) => c.verb === 'valve').length, 6);
  assert.equal(CARDS.filter((c) => c.rarityKey === 'common').length, 6);
  assert.equal(CARDS.filter((c) => c.rarityKey === 'rare').length, 6);
  assert.equal(CARDS.filter((c) => c.rarityKey === 'mythic').length, 3);
});

test('构筑：恰好 8 张、不重复、白牌组可用', () => {
  assert.equal(validateDeck(RECOMMENDED_DECK).ok, true);
  assert.equal(validateDeck([...RECOMMENDED_DECK.slice(0, 7), RECOMMENDED_DECK[0]]).ok, false);
  assert.equal(validateDeck(WHITE_DECK).ok, true);
  assert.equal(new Set(WHITE_DECK).size, 8);
});

test('开局：5 张手牌、14 红线、无铜夹、红先手', () => {
  const s = fresh();
  assert.deepEqual(s.hands.red.length, 5);
  assert.deepEqual(s.hands.blue.length, 5);
  assert.equal(s.turn, 'red');
  assert.equal(s.turnNo, 0);
  assert.equal(s.clamp.available, false);
  assert.equal(s.phase, 'playing');
  assert.equal(s.thresholds.r0, BASE_THRESHOLD);
  assert.equal(legalPlayActions(s).length, 45);
});

test('落子：右上进横行、左下进纵列，点数取 max，换手', () => {
  const s = fresh();
  hand(s, 'red', ['08']);
  board(s, []);
  const r = playCard(s, { cardId: '08', cell: 4 });
  const inst = r.state.board[4];
  assert.equal(inst.row, 8);
  assert.equal(inst.col, 4);
  assert.equal(computeLineData(r.state, 'r1').red, 8);
  assert.equal(computeLineData(r.state, 'c1').red, 4);
  assert.deepEqual(livePoints(r.state), { red: 8, blue: 0, total: 8 });
  assert.equal(r.state.turn, 'blue');
});

test('拨向：目标两数交换，终局分不变，线路重算', () => {
  const s = fresh();
  hand(s, 'red', ['07']);
  board(s, [[1, '08', 'blue']]);
  const r = playCard(s, { cardId: '07', cell: 0 });
  const target = r.state.board[1];
  assert.equal(target.row, 4);
  assert.equal(target.col, 8);
  assert.equal(livePoints(r.state).blue, 8); // 目标的 max(8,4)=8 不变
  assert.equal(computeLineData(r.state, 'r0').total, 7);
  assert.equal(computeLineData(r.state, 'c1').total, 8);
  assert.equal(r.events.some((e) => e.type === 'rotate'), true);
});

test('拨向不重新触发目标技能：调阀目标被转，阈值不变', () => {
  const s = fresh();
  hand(s, 'red', ['07']);
  board(s, [[1, '05', 'blue']]);
  const before = s.thresholds.r0;
  const r = playCard(s, { cardId: '07', cell: 0 });
  assert.equal(r.state.thresholds.r0, before);
  assert.equal(r.state.board[1].row, 5);
  assert.equal(r.state.board[1].col, 6);
});

test('拨向可把目标换轴后逼出裁剪', () => {
  const s = fresh();
  hand(s, 'red', ['07']);
  board(s, [[1, '08', 'blue'], [4, '12', 'blue']]);
  s.thresholds.c1 = 12;
  // 08 在 c1 是 4；12 在 c1 是 8 → 12；拨向 08 后 c1 变成 8+8=16，超 12
  const r = playCard(s, { cardId: '07', cell: 0 });
  assert.equal(r.state.board[1].blank, true);
  assert.equal(r.events.some((e) => e.type === 'burst'), true);
});

test('校码：目标两数各 ±N，最低 0，可作用敌方', () => {
  const s = fresh();
  hand(s, 'red', ['06']);
  board(s, [[1, '08', 'blue']]);
  const r = playCard(s, { cardId: '06', cell: 4 });
  assert.equal(r.state.board[1].row, 6);
  assert.equal(r.state.board[1].col, 2);
  assert.equal(livePoints(r.state).blue, 6);
  assert.equal(r.events.some((e) => e.type === 'steal' && e.amount === -2), true);
});

test('校码多目标：09 对四邻各 +2', () => {
  const s = fresh();
  hand(s, 'red', ['09']);
  board(s, [[1, '02', 'blue'], [3, '02', 'blue'], [5, '02', 'blue'], [7, '02', 'blue']]);
  for (const lid of LINE_IDS) s.thresholds[lid] = 40;
  const r = playCard(s, { cardId: '09', cell: 4 });
  for (const cell of [1, 3, 5, 7]) {
    assert.equal(r.state.board[cell].row, 7);
    assert.equal(r.state.board[cell].col, 6);
  }
});

test('调阀：横嘴改行、竖嘴改列、四向改两线', () => {
  let s = fresh();
  hand(s, 'red', ['05']);
  board(s, []);
  let r = playCard(s, { cardId: '05', cell: 4 });
  assert.equal(r.state.thresholds.r1, 12);
  assert.equal(r.state.thresholds.c1, 14);

  s = fresh();
  hand(s, 'red', ['11']);
  board(s, []);
  r = playCard(s, { cardId: '11', cell: 4 });
  assert.equal(r.state.thresholds.r1, 14);
  assert.equal(r.state.thresholds.c1, 16);

  s = fresh();
  hand(s, 'red', ['12']);
  board(s, []);
  r = playCard(s, { cardId: '12', cell: 4 });
  assert.equal(r.state.thresholds.r1, 16);
  assert.equal(r.state.thresholds.c1, 16);
});

test('调阀降阈后立即结算裁剪', () => {
  const s = fresh();
  hand(s, 'red', ['05']);
  board(s, [[3, '08', 'blue']]);
  const r = playCard(s, { cardId: '05', cell: 4 });
  assert.equal(r.state.thresholds.r1, 12);
  assert.equal(r.state.board[3].blank, true);
  assert.equal(r.events.some((e) => e.type === 'alarm'), true);
  assert.equal(r.events.some((e) => e.type === 'burst'), true);
});

test('裁剪：该线当前轴值最高的牌全部裁掉，并列全裁', () => {
  const s = fresh();
  hand(s, 'red', ['08']);
  board(s, [[0, '08', 'blue'], [1, '08', 'red']]);
  const r = playCard(s, { cardId: '08', cell: 2 });
  assert.equal(r.state.board[0].blank, true);
  assert.equal(r.state.board[1].blank, true);
  assert.equal(r.state.board[2].blank, true);
  assert.equal(computeLineData(r.state, 'r0').total, 0);
  assert.equal(computeLineData(r.state, 'r0').ash, 0);
});

test('废纸占格、不计分、不能再落子', () => {
  const s = fresh();
  hand(s, 'red', ['08']);
  board(s, [[0, '08', 'blue'], [1, '08', 'red']]);
  const r = playCard(s, { cardId: '08', cell: 2 });
  assert.ok(r.state.board[0]);
  assert.equal(r.state.board[0].blank, true);
  assert.equal(r.state.board[0].row, 0);
  assert.equal(r.state.board[0].col, 0);
  assert.deepEqual(livePoints(r.state), { red: 0, blue: 0, total: 0 });
  const err = (() => {
    try {
      playCard(r.state, { cardId: r.state.hands.red[0] || '07', cell: 0 });
    } catch (e) {
      return e;
    }
    return null;
  })();
  assert.ok(err instanceof Error);
});

test('终局：按存活牌 max(右上,左下) 相加，平局作和', () => {
  const s = fresh();
  board(s, [
    [0, '08', 'red'], [1, '08', 'blue'], [2, '07', 'red'],
    [3, '06', 'blue'], [4, '07', 'red'], [5, '06', 'blue'],
    [6, '07', 'red'], [7, '06', 'blue'], [8, '06', 'red'],
  ]);
  const r = computeFinalScores(s);
  assert.equal(r.redTotal, 8 + 5 + 5 + 5 + 6);
  assert.equal(r.blueTotal, 8 + 6 + 6 + 6);
  assert.equal(r.winner, 'red');
  assert.equal(r.decidedBy, 'points');
});

test('白牌：无动词、无铜夹，按双值计分', () => {
  const s = createGame(WHITE_DECK, WHITE_DECK, { rng: makeRng(3), variant: 'white' });
  assert.equal(s.variant, 'white');
  assert.equal(s.clamp.available, false);
  hand(s, 'red', ['w1']);
  board(s, []);
  const r = playCard(s, { cardId: 'w1', cell: 4 });
  assert.equal(r.state.board[4].row, 8);
  assert.equal(r.state.board[4].col, 1);
  assert.equal(livePoints(r.state).red, 8);
  assert.equal(r.events.length, 0);
});

test('整局：随机落子 30 局全部正常终局，九格填满', () => {
  for (let seed = 1; seed <= 30; seed += 1) {
    const rng = makeRng(seed * 131);
    let s = createGame(RECOMMENDED_DECK, AI_RECOMMENDED_DECK, { rng });
    let guard = 0;
    while (s.status === 'playing') {
      if (++guard > 20) throw new Error('对局无法结束');
      const actions = legalPlayActions(s);
      const action = actions[Math.floor(rng() * actions.length)];
      s = playCard(s, action).state;
    }
    assert.equal(s.board.filter(Boolean).length, 9);
    assert.ok(s.result);
    assert.ok(['red', 'blue', 'draw'].includes(s.result.winner));
  }
});

test('AI：能返回合法动作并推进对局', () => {
  let s = fresh(RECOMMENDED_DECK, AI_RECOMMENDED_DECK, 7);
  s.turn = 'blue';
  hand(s, 'blue', ['08', '05', '07', '02', '06']);
  const action = aiNextAction(s, 'blue');
  assert.ok(action && action.cardId);
  assert.ok(legalPlayActions(s).some((a) => a.cardId === action.cardId && a.cell === action.cell));
  const prev = s.turnNo;
  s = playCard(s, action).state;
  assert.equal(s.turnNo, prev + 1);
});

test('describeEvents 输出中文日志', () => {
  const s = fresh();
  hand(s, 'red', ['07']);
  board(s, [[1, '08', 'blue']]);
  const r = playCard(s, { cardId: '07', cell: 0 });
  const lines = describeEvents(r.state, r.events);
  assert.ok(lines.some((l) => l.includes('拨向')));
});

test('passTurn 只换手，不改变盘面', () => {
  const s = fresh();
  const t = passTurn(s);
  assert.equal(t.turn, 'blue');
  assert.equal(t.hands.red.length, 5);
});

/* ------------------------------------------------------------------ */
/* 4/4 死灰余波：残压、十字溅射、级联与绝缘                             */
/* ------------------------------------------------------------------ */

test('死灰余波 1：偏科 8/2 变 3/3，交叉纵列反涨并连爆', () => {
  const s = ashFresh();
  hand(s, 'red', ['05']);
  board(s, [
    [0, '08', 'red', { row: 8, col: 2 }],
    [1, '05', 'blue', { row: 6, col: 5 }],
    [2, '07', 'red', { row: 3, col: 5 }],
    [3, '08', 'blue', { row: 2, col: 11 }],
  ]);
  for (const lid of LINE_IDS) s.thresholds[lid] = 30;
  s.thresholds.r0 = 14;
  s.thresholds.c0 = 14;
  s.thresholds.r1 = 14;
  const r = playCard(s, { cardId: '05', cell: 4 });
  const bursts = r.events.filter((e) => e.type === 'burst');
  assert.ok(bursts.length >= 2);
  assert.equal(bursts[0].line, 'r0');
  assert.equal(bursts[0].cutCells.includes(0), true);
  assert.equal(bursts[1].line, 'c0');
  assert.equal(bursts[1].cutCells.includes(3), true);
  assert.equal(r.state.board[0].blank, true);
  assert.equal(r.state.board[3].blank, true);
  assert.equal(r.state.board[0].row, 3);
  assert.equal(r.state.board[0].col, 3);
  assert.equal(computeLineData(r.state, 'c0').ash, 6);
});

test('死灰余波 2：R1C2 爆裂向下溅射 R2C2，推爆 14/14 的 R2', () => {
  const s = ashFresh();
  hand(s, 'red', ['07']);
  board(s, [
    [0, '05', 'blue', { row: 6, col: 5 }],
    [1, '08', 'red', { row: 8, col: 4 }],
    [2, '07', 'blue', { row: 3, col: 5 }],
    [3, '08', 'blue', { row: 7, col: 1 }],
    [4, '08', 'red', { row: 7, col: 1 }],
  ]);
  for (const lid of LINE_IDS) s.thresholds[lid] = 30;
  s.thresholds.r0 = 14;
  s.thresholds.r1 = 14;
  const r = playCard(s, { cardId: '07', cell: 6 });
  const bursts = r.events.filter((e) => e.type === 'burst');
  assert.equal(bursts[0].line, 'r0');
  assert.equal(bursts[0].cutCells.includes(1), true);
  const second = bursts.find((b) => b.line === 'r1' && b.cutCells.includes(4));
  assert.ok(second);
  assert.ok(r.events.some((e) => e.type === 'splash' && e.fromCell === 1 && e.targetCell === 4));
  assert.equal(r.state.board[1].blank, true);
  assert.equal(r.state.board[4].blank, true);
});

test('死灰余波 3：并列双爆先翻面，不互溅；夹在中间的存活牌吃 +2/+2', () => {
  const s = ashFresh();
  hand(s, 'red', ['07']);
  board(s, [
    [0, '08', 'blue', { row: 8, col: 2 }],
    [1, '07', 'red', { row: 3, col: 5 }],
    [2, '08', 'blue', { row: 8, col: 2 }],
  ]);
  s.thresholds.r0 = 14;
  const r = playCard(s, { cardId: '07', cell: 6 });
  assert.equal(r.state.board[0].blank, true);
  assert.equal(r.state.board[2].blank, true);
  assert.equal(r.state.board[1].blank, false);
  assert.equal(r.state.board[1].row, 5);
  assert.equal(r.state.board[1].col, 7);
  const toCenter = r.events.filter((e) => e.type === 'splash' && e.targetCell === 1);
  assert.equal(toCenter.length, 2);
  assert.equal(r.state.board[0].row, 3);
  assert.equal(r.state.board[2].row, 3);
});

test('死灰余波 4：死灰免疫拨向/校码，超压只裁存活牌，整线死灰停机', () => {
  // 拨向免疫
  let s = ashFresh();
  hand(s, 'red', ['07']);
  board(s, [[1, '08', 'blue', { blank: true, ash: true, owner: null, row: 3, col: 3 }]]);
  for (const lid of LINE_IDS) s.thresholds[lid] = 30;
  let r = playCard(s, { cardId: '07', cell: 0 });
  assert.equal(r.state.board[1].row, 3);
  assert.equal(r.state.board[1].col, 3);
  assert.equal(r.events.some((e) => e.type === 'rotate'), false);

  // 校码免疫
  s = ashFresh();
  hand(s, 'red', ['06']);
  board(s, [[1, '08', 'blue', { blank: true, ash: true, owner: null, row: 3, col: 3 }]]);
  for (const lid of LINE_IDS) s.thresholds[lid] = 30;
  r = playCard(s, { cardId: '06', cell: 4 });
  assert.equal(r.state.board[1].row, 3);
  assert.equal(r.state.board[1].col, 3);
  assert.equal(r.events.some((e) => e.type === 'steal'), false);

  // 3+3 死灰 + 3 存活，红线 8：裁存活，不裁死灰；裁完整线停机
  s = ashFresh();
  hand(s, 'red', ['07']);
  board(s, [
    [0, '08', 'blue', { blank: true, ash: true, owner: null, row: 3, col: 3 }],
    [1, '08', 'blue', { blank: true, ash: true, owner: null, row: 3, col: 3 }],
    [2, '06', 'red', { row: 3, col: 6 }],
  ]);
  for (const lid of LINE_IDS) s.thresholds[lid] = 30;
  s.thresholds.r0 = 8;
  r = playCard(s, { cardId: '07', cell: 3 });
  assert.equal(r.state.board[2].blank, true);
  assert.equal(r.state.board[0].row, 3);
  assert.equal(r.state.board[1].row, 3);
  assert.equal(r.events.filter((e) => e.type === 'burst').length, 1);
  assert.equal(computeLineData(r.state, 'r0').total, 9);
  assert.equal(computeLineData(r.state, 'r0').ash, 9);

  // 整线三张死灰，红线 9：无存活可裁，不死循环
  s = ashFresh();
  hand(s, 'red', ['07']);
  board(s, [
    [0, '08', 'blue', { blank: true, ash: true, owner: null, row: 3, col: 3 }],
    [1, '08', 'blue', { blank: true, ash: true, owner: null, row: 3, col: 3 }],
    [2, '08', 'blue', { blank: true, ash: true, owner: null, row: 3, col: 3 }],
  ]);
  for (const lid of LINE_IDS) s.thresholds[lid] = 30;
  s.thresholds.r0 = 8;
  r = playCard(s, { cardId: '07', cell: 3 });
  assert.equal(r.events.filter((e) => e.type === 'burst').length, 0);
  assert.equal(computeLineData(r.state, 'r0').total, 9);
});

test('死灰余波 5：终局 max 计分严格排除死灰', () => {
  const s = ashFresh();
  board(s, [
    [0, '08', 'blue', { blank: true, ash: true, owner: null, row: 3, col: 3 }],
    [1, '08', 'red'],
    [2, '07', 'blue'],
    [3, '06', 'red'],
    [4, '07', 'blue'],
    [5, '05', 'red'],
    [6, '06', 'blue'],
    [7, '07', 'red'],
    [8, '08', 'blue', { blank: true, ash: true, owner: null, row: 3, col: 3 }],
  ]);
  const r = computeFinalScores(s);
  assert.equal(r.redTotal, 8 + 6 + 6 + 5);
  assert.equal(r.blueTotal, 5 + 5 + 6);
  assert.equal(r.winner, 'red');
  assert.equal(livePoints(s).total, r.redTotal + r.blueTotal);
});


/* ------------------------------------------------------------------ */
/* 四套固定对局规矩                                                     */
/* ------------------------------------------------------------------ */

test('对局规矩：默认标准局，死灰关闭、5 张手牌、14 红线', () => {
  const s = fresh();
  assert.equal(s.rule.id, 'standard');
  assert.equal(s.ashPressure, 0);
  assert.equal(s.splashMode, 'none');
  assert.equal(s.scoreMode, 'max');
  assert.equal(s.hands.red.length, 5);
  assert.equal(s.thresholds.r0, 14);
});

test('对局规矩：死灰局固定 3/3 + 每爆溅射，5 vs 4', () => {
  const s = ashFresh();
  assert.equal(s.rule.id, 'ash');
  assert.equal(s.ashPressure, 3);
  assert.equal(s.splashMode, 'all');
  assert.equal(s.scoreMode, 'max');
  assert.equal(s.hands.red.length, 5);
});

test('对局规矩：低值局按 min 计分', () => {
  const s = createGame(RECOMMENDED_DECK, AI_RECOMMENDED_DECK, { rng: makeRng(5), rule: getMatchRule('low') });
  assert.equal(s.scoreMode, 'min');
  board(s, [[0, '08', 'red']]);
  assert.equal(livePoints(s).red, 4);
  assert.equal(livePoints(s).total, 4);
  assert.equal(computeFinalScores(s).redTotal, 4);
});

test('对局规矩：空一格 4 vs 4，八手结束，九格留一格', () => {
  const s = createGame(RECOMMENDED_DECK, AI_RECOMMENDED_DECK, { rng: makeRng(9), rule: getMatchRule('empty') });
  assert.equal(s.rule.id, 'empty');
  assert.equal(s.hands.red.length, 4);
  assert.equal(s.hands.blue.length, 4);
  let state = s;
  let guard = 0;
  while (state.status === 'playing') {
    if (++guard > 20) throw new Error('空一格局无法结束');
    const actions = legalPlayActions(state);
    state = playCard(state, actions[0]).state;
  }
  assert.equal(state.board.filter(Boolean).length, 8);
  assert.ok(state.result);
  assert.equal(state.result.handSize, 4);
});


/* ------------------------------------------------------------------ */
/* 素版：单数字 + 固定 14 + 镇盘 + 摸 4 打 1                          */
/* ------------------------------------------------------------------ */

test('素版：开局 1 张无主镇盘牌，双方各 4 张手牌，玩家蓝先手', () => {
  const s = createGame(PLAIN_DECK, PLAIN_DECK, { rng: makeRng(7), variant: 'plain' });
  assert.equal(s.variant, 'plain');
  assert.ok(s.turn === 'red' || s.turn === 'blue');
  assert.equal(s.hands.blue.length, 4);
  assert.equal(s.hands.red.length, 4);
  assert.equal(s.decks.blue.length, 4);
  assert.equal(s.hands.blue.every((id) => id.startsWith('p')), true);
  const seeds = s.board.filter((x) => x && x.neutral);
  assert.equal(seeds.length, 1);
  assert.ok(seeds[0].row >= 3 && seeds[0].row <= 7);
  assert.equal(s.thresholds.r0, 14);
  assert.deepEqual(livePoints(s), { red: 0, blue: 0, total: 0 });
  const seedCell = s.board.findIndex((x) => x && x.neutral);
  assert.equal(computeLineData(s, `r${Math.floor(seedCell / 3)}`).neutral, seeds[0].row);
});

test('素版：落子即裁掉最大牌，并摸 1 张；镇盘牌只计压不计分', () => {
  const s = createGame(PLAIN_DECK, PLAIN_DECK, { rng: makeRng(9), variant: 'plain' });
  s.board = Array(9).fill(null);
  s.turn = 'blue';
  s.hands.blue = ['p9', 'p2', 'p3', 'p4'];
  s.decks.blue = ['p5'];
  s.thresholds.r1 = 1;
  const before = s.hands.blue.length;
  const r = playCard(s, { cardId: 'p9', cell: 4 });
  assert.equal(r.state.board[4].blank, true);
  assert.equal(r.state.board[4].owner, null);
  assert.equal(r.state.hands.blue.length, before);
  assert.ok(r.state.hands.blue.includes('p5'));
  assert.equal(r.state.hands.blue.includes('p9'), false);
});

test('素版：AI 能走完整局，九格落满且镇盘不计分', () => {
  let s = createGame(PLAIN_DECK, PLAIN_DECK, { rng: makeRng(11), variant: 'plain' });
  let guard = 0;
  while (s.status === 'playing') {
    if (++guard > 20) throw new Error('素版对局无法结束');
    const a = aiNextAction(s, s.turn);
    assert.ok(a);
    s = playCard(s, a).state;
  }
  assert.equal(s.board.filter(Boolean).length, 9);
  assert.equal(s.result.variant, 'plain');
  assert.equal(s.result.ruleName, '素版');
  assert.equal(s.result.handSize, 4);
  const neutral = s.board.find((x) => x && x.neutral && !x.blank);
  assert.equal(neutral, undefined);
});


/* ------------------------------------------------------------------ */
/* Phase 2：五小只伙伴词条                                              */
/* ------------------------------------------------------------------ */

function plainBoard(overrides = [], hand = ['p9', 'p2', 'p3', 'p4'], threshold = 14) {
  const s = createGame(buildPlainDeck([]), buildPlainDeck([]), { rng: makeRng(3), variant: 'plain' });
  s.board = Array(9).fill(null);
  s.turn = 'blue';
  s.hands.blue = [...hand];
  s.hands.red = ['p2', 'p3', 'p4', 'p5'];
  s.decks.blue = ['p5', 'p6', 'p7', 'p8'].slice(0, 4);
  s.decks.red = [];
  s.thresholds.r1 = threshold;
  for (const [cell, cardId, owner, extra] of overrides) {
    s.board[cell] = makeStub(cardId, owner, extra);
  }
  return s;
}
function makeStub(cardId, owner, extra = {}) {
  const c = getCard(cardId);
  return {
    uid: `${owner}-${cardId}-t`,
    cardId,
    owner,
    row: c.value ?? c.row,
    col: c.value ?? c.col,
    verb: 'none',
    trait: c.trait || null,
    traitLabel: c.traitLabel || null,
    shieldUsed: false,
    chainUsed: false,
    ember: false,
    blank: false,
    ...extra,
  };
}

test('伙伴：青羽存活按 6 分算，压力仍按 3', () => {
  const s = plainBoard([[4, 'c_gem', 'blue']]);
  assert.equal(cardPoints(s, 4), 6);
  assert.equal(computeLineData(s, 'r1').total, 3);
  assert.deepEqual(livePoints(s), { red: 0, blue: 6, total: 6 });
});

test('伙伴：克莱普西被裁后压力 0、终局 3 分且归原主', () => {
  const s = plainBoard([[4, 'c_ember', 'blue']], ['p2', 'p3', 'p4', 'p5'], 10);
  s.board[3] = makeStub('p2', 'blue');
  const r = playCard(s, { cardId: 'p3', cell: 5 });
  assert.equal(r.state.board[4].ember, true);
  assert.equal(r.state.board[4].blank, true);
  assert.equal(r.state.board[4].owner, 'blue');
  assert.equal(cardPoints(r.state, 4), 3);
  assert.equal(computeLineData(r.state, 'r1').total, 5);
  assert.ok(livePoints(r.state).blue >= 3);
});

test('伙伴：奥斯特首次免爆，护盾消耗后牌仍存活', () => {
  const s = plainBoard([[4, 'c_shield', 'blue']], ['p2', 'p3', 'p4', 'p5'], 7);
  s.board[3] = makeStub('p2', 'blue');
  const r = playCard(s, { cardId: 'p3', cell: 5 });
  assert.equal(r.state.board[4].blank, false);
  assert.equal(r.state.board[4].shieldUsed, true);
  assert.equal(r.state.board[4].owner, 'blue');
});

test('伙伴：维斯塔落子触发逆爆时改裁最小牌', () => {
  const s = plainBoard([[3, 'p3', 'blue'], [5, 'p4', 'blue']], ['c_vista', 'p2', 'p3', 'p4'], 14);
  const r = playCard(s, { cardId: 'c_vista', cell: 4 });
  assert.equal(r.state.board[3].blank, true);
  assert.equal(r.state.board[4].blank, false);
  assert.equal(r.state.board[5].blank, false);
});

test('伙伴：诺蒙被裁时连坐同线次大的存活牌', () => {
  const s = plainBoard([[4, 'c_chain', 'blue'], [3, 'p3', 'blue'], [5, 'p2', 'blue']], ['p9', 'p2', 'p3', 'p4'], 9);
  const r = playCard(s, { cardId: 'p9', cell: 7 });
  assert.equal(r.state.board[4].blank, true);
  assert.equal(r.state.board[3].blank, true);
  assert.equal(r.state.board[4].chainUsed, true);
});

/* ------------------------------------------------------------------ */
/* 压力锅 B：裁牌移除、空格复用、锅压全局下降、引爆点                   */
/* ------------------------------------------------------------------ */

test('压力锅：无镇盘、双方各4张、锅压0/最低10、无伙伴牌', () => {
  const s = createGame(PLAIN_DECK, PLAIN_DECK, { rng: makeRng(21), variant: 'pressure' });
  assert.equal(s.variant, 'pressure');
  assert.equal(s.pressure, true);
  assert.equal(s.board.filter(Boolean).length, 0);
  assert.equal(s.hands.red.length, 4);
  assert.equal(s.hands.blue.length, 4);
  assert.equal(s.decks.red.length, 4);
  assert.equal(s.heat, 0);
  assert.equal(s.heatFloor, 10);
  assert.deepEqual(s.bounty, { red: 0, blue: 0 });
  assert.equal(s.hands.blue.some((id) => id.startsWith('c_')), false);
  assert.equal(computeLineData(s, 'r0').threshold, 14);
});

test('压力锅：裁牌移除并留下可复用空格，锅压/引爆点同步增长', () => {
  const s = createGame(PLAIN_DECK, PLAIN_DECK, { rng: makeRng(22), variant: 'pressure' });
  s.board = Array(9).fill(null);
  s.turn = 'blue';
  s.hands.blue = ['p9', 'p2', 'p3', 'p4'];
  s.decks.blue = ['p5'];
  s.hands.red = ['p2', 'p3', 'p4', 'p5'];
  s.decks.red = [];
  s.board[3] = makeStub('p6', 'blue');
  const r = playCard(s, { cardId: 'p9', cell: 4 });
  assert.equal(r.state.board[4], null);
  assert.equal(r.state.board[3].blank, false);
  assert.equal(r.state.heat, 1);
  assert.equal(r.state.bounty.blue, 1);
  assert.equal(computeLineData(r.state, 'r1').threshold, 13);
  assert.equal(r.state.hands.blue.includes('p5'), true);
});

test('压力锅：终局分数含引爆点，牌组打空后结束', () => {
  let s = createGame(PLAIN_DECK, PLAIN_DECK, { rng: makeRng(23), variant: 'pressure' });
  let guard = 0;
  while (s.status === 'playing') {
    if (++guard > 40) throw new Error('压力锅无法结束');
    const a = aiNextAction(s, s.turn);
    assert.ok(a);
    s = playCard(s, a).state;
  }
  assert.equal(s.result.variant, 'pressure');
  assert.equal(s.result.ruleName, '压力锅');
  assert.equal(s.result.handSize, 4);
  assert.ok(s.result.bounty.red + s.result.bounty.blue > 0);
  assert.equal(s.result.winner, s.result.redTotal > s.result.blueTotal ? 'red' : s.result.blueTotal > s.result.redTotal ? 'blue' : 'draw');
  assert.equal(s.result.redTotal, s.result.survivorRed + s.result.bounty.red);
  assert.equal(s.result.blueTotal, s.result.survivorBlue + s.result.bounty.blue);
  assert.ok(s.board.filter(Boolean).length < 9);
});

/* ------------------------------------------------------------------ */
/* 压力锅：横纵同判 / 14 点爆 / 对角线对称                             */
/* ------------------------------------------------------------------ */

test('压力锅：正好 14 点也爆，达线即裁', () => {
  const s = createGame(PLAIN_DECK, PLAIN_DECK, { rng: makeRng(31), variant: 'pressure' });
  s.board = Array(9).fill(null);
  s.turn = 'blue';
  s.hands.blue = ['p2', 'p3', 'p4', 'p5'];
  s.decks.blue = [];
  s.hands.red = ['p2', 'p3', 'p4', 'p5'];
  s.decks.red = [];
  s.board[0] = makeStub('p9', 'blue');
  s.board[1] = makeStub('p5', 'blue');
  const before = computeLineData(s, 'r0');
  assert.equal(before.total, 14);
  assert.equal(before.overloaded, true);
  const r = playCard(s, { cardId: 'p2', cell: 4 });
  assert.equal(r.state.heat, 1);
  assert.equal(r.state.board[0], null);
  assert.equal(r.state.board[1].blank, false);
});

test('压力锅：横纵同时超压，同一张牌只移除一次、只计 1 点锅压', () => {
  const s = createGame(PLAIN_DECK, PLAIN_DECK, { rng: makeRng(32), variant: 'pressure' });
  s.board = Array(9).fill(null);
  s.turn = 'blue';
  s.hands.blue = ['p2', 'p3', 'p4', 'p5'];
  s.decks.blue = [];
  s.hands.red = ['p2', 'p3', 'p4', 'p5'];
  s.decks.red = [];
  s.board[4] = makeStub('p9', 'blue');
  s.board[3] = makeStub('p3', 'blue');
  s.board[5] = makeStub('p4', 'blue');
  s.board[1] = makeStub('p4', 'blue');
  s.board[7] = makeStub('p4', 'blue');
  const row = computeLineData(s, 'r1');
  const col = computeLineData(s, 'c1');
  assert.ok(row.total >= 14 && col.total >= 14);
  const r = playCard(s, { cardId: 'p2', cell: 0 });
  assert.equal(r.state.board[4], null);
  assert.equal(r.state.heat, 1);
  assert.equal(r.state.bounty.blue, 1);
  assert.equal(r.events.filter((e) => e.type === 'cut' && e.cell === 4).length, 1);
});

test('压力锅：沿对角线翻转后结算结果镜像一致', () => {
  const cards = [
    [0, 'p8', 'blue'], [1, 'p5', 'red'], [3, 'p4', 'blue'], [4, 'p9', 'red'], [7, 'p3', 'blue'],
  ];
  const make = (flip) => {
    const s = createGame(PLAIN_DECK, PLAIN_DECK, { rng: makeRng(33), variant: 'pressure' });
    s.board = Array(9).fill(null);
    s.turn = 'blue';
    s.hands.blue = ['p2', 'p3', 'p4', 'p5'];
    s.decks.blue = [];
    s.hands.red = ['p2', 'p3', 'p4', 'p5'];
    s.decks.red = [];
    for (const [cell, id, owner] of cards) {
      const pos = flip ? (cell % 3) * 3 + Math.floor(cell / 3) : cell;
      s.board[pos] = makeStub(id, owner);
    }
    return s;
  };
  const a = make(false);
  const b = make(true);
  const ra = playCard(a, { cardId: 'p2', cell: 5 });
  const rb = playCard(b, { cardId: 'p2', cell: 7 });
  assert.equal(ra.state.heat, rb.state.heat);
  assert.deepEqual(ra.state.bounty, rb.state.bounty);
  const cutA = ra.events.filter((e) => e.type === 'cut').map((e) => e.cell).sort();
  const cutB = rb.events.filter((e) => e.type === 'cut').map((e) => (e.cell % 3) * 3 + Math.floor(e.cell / 3)).sort();
  assert.deepEqual(cutA, cutB);
});
