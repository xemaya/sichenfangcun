/**
 * v1.1 · 西堤街坊的三位牌手。
 * 每位牌手绑定一套 8 张流派卡组与专属台词；AI 决策本身只读公开盘面与自己的手牌。
 */
import { AI_RECOMMENDED_DECK } from './cards.js';

export const PERSONAS = [
  {
    id: 'barton',
    name: '巴顿叔',
    title: '街坊铺场流',
    level: '入门',
    seal: '巴',
    accent: '#cf925b',
    blurb: '黄油卷配炸鱼摊，街坊连携、占满六线。',
    deck: ['02', '03', '04', '08', '09', '11', '12', '15'],
    startLine: '坐吧坐吧，黄油卷要趁热，牌也要趁热落。',
    playLines: [
      '老街坊，搭把手！',
      '这一口火候，正好。',
      '慢慢来，别烫着嘴。',
      '桌子热了，牌也顺了。',
    ],
    clampLine: '等等，先让我把火候拧一拧。',
    winLine: '这一桌，还是街坊的手艺香。',
    loseLine: '嗐，下回多抹点黄油再来。',
    drawLine: '锅还在灶上，下回接着吃。',
  },
  {
    id: 'qibo',
    name: '晒纸齐伯',
    title: '过载自爆流',
    level: '进阶',
    seal: '晒',
    accent: '#d38d63',
    blurb: '01 晒纸越爆越白，把红线当作自己的武器。',
    deck: ['01', '02', '03', '05', '06', '09', '13', '15'],
    startLine: '纸晒得越白，底下越有东西。敢不敢把表针往红里推？',
    playLines: [
      '晒纸的规矩：越白越好，越险越妙。',
      '火候到了，别怕响。',
      '旧的不去，新的不来。',
      '听，红线在响。',
    ],
    clampLine: '再添一把火，看看能烧到哪儿。',
    winLine: '纸白了，表也响了，妙啊。',
    loseLine: '有意思，有纸味。下回再晒一炉。',
    drawLine: '半干半湿，也算一张好纸。',
  },
  {
    id: 'watchman',
    name: '雾港守夜人',
    title: '调律匠 · 拧齿焊表流',
    level: '高手',
    seal: '律',
    accent: '#69a7bd',
    blurb: '拨齿、焊表、算准四十四分；每一步都替你记着。',
    deck: [...AI_RECOMMENDED_DECK],
    startLine: '九格之内，每一齿都有它的时刻。',
    playLines: [
      '我替你数着四十四分。',
      '这一齿，偏了半毫。',
      '焊点已冷，落子无悔。',
      '钟声一响，账就清了。',
    ],
    clampLine: '最后一齿，我来拨准。',
    winLine: '四时四十四分，一分不差。',
    loseLine: '表慢了一齿。下一局，我会拨回来。',
    drawLine: '分秒相抵，算是钟表的一场平手。',
  },
];

export const DEFAULT_PERSONA_ID = 'watchman';

const PERSONA_BY_ID = Object.fromEntries(PERSONAS.map((p) => [p.id, p]));

export function getPersona(id) {
  return PERSONA_BY_ID[id] || PERSONA_BY_ID[DEFAULT_PERSONA_ID];
}

export function isPersonaId(id) {
  return Boolean(PERSONA_BY_ID[id]);
}
