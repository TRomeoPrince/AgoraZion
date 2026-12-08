import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// Regression: the editor forms contain <input name="id">. In browsers that input
// shadows form.id (HTMLFormElement overrides built-in properties with named
// fields), so comparing form.id to 'idea-form' is always false and the form never
// saves. The test DOM cannot reproduce this, so guard the source instead.
const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

test('handleSubmit identifies forms by attribute, never by the shadowable form.id property', () => {
  assert.doesNotMatch(app, /form\.id\s*===/, 'compare getAttribute("id"), not form.id');
  assert.match(app, /form\.getAttribute\('id'\)/);
});

test('every form with a hidden id field is dispatched by handleSubmit', () => {
  const forms = [...app.matchAll(/<form[^>]*id="([a-z-]+-form)"[^>]*>\s*<input[^>]*name="id"/g)].map(m => m[1]);
  assert.ok(forms.length >= 5, `expected the five editor forms, found ${forms.length}`);
  for (const id of forms) assert.ok(app.includes(`formId==='${id}'`), `${id} is not handled in handleSubmit`);
});
