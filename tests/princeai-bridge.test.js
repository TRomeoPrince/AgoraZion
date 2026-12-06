import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRINCE_AI_ORIGIN,
  PRINCE_AI_URL,
  isPrinceAIReadyMessage,
  postPrinceAITheme
} from '../src/princeai-bridge.js';

const THEMES = [
  'light', 'dark',
  'continuum-light', 'continuum-dark',
  'little-universe-light', 'little-universe-dark'
];

test('PrinceAI uses the embedded local workspace URL', () => {
  assert.equal(PRINCE_AI_ORIGIN, 'http://127.0.0.1:8000');
  assert.equal(PRINCE_AI_URL, 'http://127.0.0.1:8000/?embed=1');
});

test('only the registered PrinceAI frame can complete the appearance handshake', () => {
  const target = {};
  const ready = {
    origin: PRINCE_AI_ORIGIN,
    source: target,
    data: { type: 'agora:workspace-ready', module: 'princeai' }
  };
  assert.equal(isPrinceAIReadyMessage(ready, target), true);
  assert.equal(isPrinceAIReadyMessage({ ...ready, origin: 'https://example.com' }, target), false);
  assert.equal(isPrinceAIReadyMessage({ ...ready, source: {} }, target), false);
  assert.equal(isPrinceAIReadyMessage({ ...ready, data: { type: 'agora:workspace-ready', module: 'other' } }, target), false);
});

test('appearance messages use the exact loopback target origin and all six Agora themes', () => {
  for (const theme of THEMES) {
    const target = {
      closed: false,
      messages: [],
      postMessage(message, origin) { this.messages.push({ message, origin }); }
    };
    const tokens = { canvas: '#faf8f3', dark: '#182237', radius: '18px' };
    assert.equal(postPrinceAITheme(target, theme, tokens), true);
    assert.equal(target.messages[0].origin, PRINCE_AI_ORIGIN);
    assert.equal(target.messages[0].message.type, 'agora:theme');
    assert.equal(target.messages[0].message.theme, theme);
    assert.equal(target.messages[0].message.tokens, tokens);
  }
});

test('invalid themes and incomplete payloads are never sent', () => {
  const target = { postMessage() { throw new Error('must not send'); } };
  assert.equal(postPrinceAITheme(target, 'not-a-theme', {}), false);
  assert.equal(postPrinceAITheme(target, 'dark', null), false);
  assert.equal(postPrinceAITheme(null, 'dark', {}), false);
});