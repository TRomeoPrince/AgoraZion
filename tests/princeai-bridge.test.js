import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRINCE_AI_ORIGIN,
  PRINCE_AI_URL,
  isPrinceAIReadyMessage,
  postPrinceAITheme
} from '../src/princeai-bridge.js';

test('PrinceAI opens on the expected local service origin', () => {
  assert.equal(PRINCE_AI_ORIGIN, 'http://127.0.0.1:8000');
  assert.equal(PRINCE_AI_URL, 'http://127.0.0.1:8000/?agora=1');
});

test('only the registered PrinceAI window can complete the appearance handshake', () => {
  const target = {};
  const ready = {
    origin: PRINCE_AI_ORIGIN,
    source: target,
    data: { type: 'agora:workspace-ready', module: 'prince-ai' }
  };
  assert.equal(isPrinceAIReadyMessage(ready, target), true);
  assert.equal(isPrinceAIReadyMessage({ ...ready, origin: 'https://example.com' }, target), false);
  assert.equal(isPrinceAIReadyMessage({ ...ready, source: {} }, target), false);
  assert.equal(isPrinceAIReadyMessage({ ...ready, data: { type: 'agora:workspace-ready', module: 'other' } }, target), false);
});

test('appearance messages accept only the six canonical Agora themes', () => {
  for (const theme of ['light', 'dark', 'continuum-light', 'continuum-dark', 'little-universe-light', 'little-universe-dark']) {
    const target = { closed: false, messages: [], postMessage(message, origin) { this.messages.push({ message, origin }); } };
    assert.equal(postPrinceAITheme(target, theme, { accent: '#ad7844' }), true);
    assert.equal(target.messages[0].origin, PRINCE_AI_ORIGIN);
    assert.equal(target.messages[0].message.type, 'agora:theme');
    assert.equal(target.messages[0].message.theme, theme);
  }
  const target = { closed: false, postMessage() { throw new Error('must not send'); } };
  assert.equal(postPrinceAITheme(target, 'not-a-theme', {}), false);
  assert.equal(postPrinceAITheme({ ...target, closed: true }, 'dark', {}), false);
});
