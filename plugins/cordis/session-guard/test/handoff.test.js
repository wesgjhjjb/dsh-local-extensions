import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareHandoffDraft } from '../handoff.js';

test('inserts a handoff prompt at the captured selection without submitting', () => {
  const selection = { start: 5, end: 9, revision: 3 };
  const calls = [];
  const inputActions = {
    captureInsertion() {
      calls.push(['capture']);
      return selection;
    },
    insertText(text, target) {
      calls.push(['insert', text, target]);
      return true;
    },
    submit() {
      calls.push(['submit']);
    },
  };

  const inserted = prepareHandoffDraft(inputActions, 'Prepare a handoff.');

  assert.equal(inserted, true);
  assert.deepEqual(calls, [
    ['capture'],
    ['insert', 'Prepare a handoff.', selection],
  ]);
});

test('returns false when the revision-guarded insertion is rejected', () => {
  const inputActions = {
    captureInsertion: () => ({ revision: 1 }),
    insertText: () => false,
  };

  assert.equal(prepareHandoffDraft(inputActions, 'Prepare a handoff.'), false);
});

test('returns false when insertion actions are unavailable', () => {
  assert.equal(prepareHandoffDraft(undefined, 'Prepare a handoff.'), false);
  assert.equal(prepareHandoffDraft({}, 'Prepare a handoff.'), false);
});
