import test from 'node:test';
import assert from 'node:assert/strict';
import { API_BASE, renderConnectPage } from '../src/connect.js';

test('Echo Connect has a stable API endpoint and an independent connection view', () => {
  assert.equal(API_BASE, 'https://echo-connect-api.echo-hub-romeo.workers.dev');
  const page = renderConnectPage();
  assert.match(page, /Connect your accounts/);
  assert.match(page, /each person connects their own accounts/i);
  assert.match(page, /Independent workspaces/);
});
