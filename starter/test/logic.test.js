'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Logic = require('../logic');

test('logic.js가 로드된다', () => {
  assert.equal(typeof Logic, 'object');
});
