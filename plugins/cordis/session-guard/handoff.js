export function prepareHandoffDraft(inputActions, prompt) {
  if (typeof inputActions?.captureInsertion !== 'function'
    || typeof inputActions?.insertText !== 'function') {
    return false;
  }

  const selection = inputActions.captureInsertion();
  return inputActions.insertText(prompt, selection);
}
