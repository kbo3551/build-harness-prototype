'use strict';
const path = require('node:path');

// Node's structured test events preserve skip/TODO outcomes and actual execution.
module.exports = async function* (events) {
  const tests = [];
  let summary = null;
  for await (const event of events) {
    const d = event.data;
    if (event.type === 'test:pass' || event.type === 'test:fail') {
      // Node reports an empty file itself as a passing test. It is not an assertion.
      const emptyFile = event.type === 'test:pass' && d.file && path.resolve(d.name) === path.resolve(d.file);
      if (d.details?.type !== 'suite' && !emptyFile) {
        tests.push({ name: d.name, ok: event.type === 'test:pass',
          skipped: Boolean(d.skip), todo: Boolean(d.todo),
          error: d.details?.error?.message || null });
      }
    }
    if (event.type === 'test:summary' && d.file === undefined) summary = d;
  }
  yield JSON.stringify({ tests, summary }) + '\n';
};
