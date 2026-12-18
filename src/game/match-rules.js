/**
 * 对局规矩：四个固定预设，不做自定义旋钮。
 * 所有预设共享同一套三动词 / 双数值 / max 卡面规则；
 * 只在计分、红线、手牌结构、死灰上各改一件事。
 */
export const MATCH_RULES = {
  standard: {
    id: 'standard',
    name: '标准局',
    short: '标准',
    desc: 'max 计分 · 14 红线 · 5 vs 4 · 死灰关闭',
    scoreMode: 'max',
    threshold: 14,
    handSize: 5,
    ashPressure: 0,
    splashMode: 'none',
  },
  ash: {
    id: 'ash',
    name: '死灰局',
    short: '死灰',
    desc: 'max 计分 · 14 红线 · 5 vs 4 · 死灰 3/3 级联',
    scoreMode: 'max',
    threshold: 14,
    handSize: 5,
    ashPressure: 3,
    splashMode: 'all',
  },
  low: {
    id: 'low',
    name: '低值局',
    short: '低值',
    desc: 'min 计分 · 14 红线 · 5 vs 4 · 死灰关闭',
    scoreMode: 'min',
    threshold: 14,
    handSize: 5,
    ashPressure: 0,
    splashMode: 'none',
  },
  empty: {
    id: 'empty',
    name: '空一格',
    short: '空一格',
    desc: 'max 计分 · 14 红线 · 4 vs 4 · 九格留一格',
    scoreMode: 'max',
    threshold: 14,
    handSize: 4,
    ashPressure: 0,
    splashMode: 'none',
  },
};

export const DEFAULT_MATCH_RULE = 'standard';
export const MATCH_RULE_IDS = Object.keys(MATCH_RULES);

export function getMatchRule(id) {
  return MATCH_RULES[id] || MATCH_RULES[DEFAULT_MATCH_RULE];
}
