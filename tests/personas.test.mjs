import test from 'node:test';
import assert from 'node:assert/strict';
import { validateDeck } from '../src/game/cards.js';
import { PERSONAS, DEFAULT_PERSONA_ID, getPersona, isPersonaId } from '../src/game/personas.js';

test('v1.1：三位街坊牌手各有合法八张流派卡组与专属台词', () => {
  assert.equal(PERSONAS.length, 3);
  assert.equal(isPersonaId(DEFAULT_PERSONA_ID), true);
  assert.deepEqual(
    PERSONAS.map((p) => p.id),
    ['barton', 'qibo', 'watchman'],
  );
  for (const p of PERSONAS) {
    assert.equal(validateDeck(p.deck).ok, true, `${p.name} 的牌组不合法`);
    assert.equal(new Set(p.deck).size, 8);
    assert.ok(p.title && p.level && p.startLine && p.winLine && p.loseLine && p.drawLine);
    assert.ok(p.playLines.length >= 3);
    assert.equal(getPersona(p.id), p);
  }
  // 三套牌组确实不同，而不是换皮
  assert.equal(new Set(PERSONAS.map((p) => p.deck.join(','))).size, 3);
  assert.equal(getPersona('no-such-persona').id, DEFAULT_PERSONA_ID);
});
