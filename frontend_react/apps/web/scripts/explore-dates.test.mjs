import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/explore-dates.ts', import.meta.url), 'utf8');
const exports = {};
vm.runInNewContext(ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS}}).outputText, {exports});
const dates = query => Array.from(exports.initialExploreDates(new URLSearchParams(query), '2026-12-09'));

test('browse all in any city includes the December launch and later events', () => {
  for (const city of ['Paris', 'Zurich', 'London', 'Helsinki', 'Online']) {
    assert.deepEqual(dates(`city=${city}`), ['', '']);
  }
});
test('explicit shared date filters are preserved', () => {
  assert.deepEqual(dates('date_from=2026-12-25&date_to=2027-01-31'), ['2026-12-25', '2027-01-31']);
  assert.deepEqual(dates('date_to=2027-01-01'), ['', '2027-01-01']);
  assert.deepEqual(dates('date_from=2026-12-25'), ['2026-12-25', '']);
});
test('explicit all-events bounds stay unbounded after reload, including quick picks', () => {
  assert.deepEqual(dates('date_from=&date_to=&free=true'), ['', '']);
  assert.deepEqual(dates('date_from=&date_to=&event_type=Online'), ['', '']);
});
test('free and online quick picks include upcoming events without a week cutoff', () => {
  assert.deepEqual(dates('free=true'), ['2026-12-09', '']);
  assert.deepEqual(dates('event_type=Online'), ['2026-12-09', '']);
});
