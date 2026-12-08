import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/external-events.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
const exports = {};
vm.runInNewContext(outputText, { exports, URL });
const { externalTicketUrl, externalProviderName, isExternalEvent } = exports;

test('free provider listings link to their original source', () => {
  const oa = { source: 'openagenda', event_website: 'https://openagenda.com/city/events/123' };
  const hel = { source: 'helsinki', event_website: 'https://www.hel.fi/en/events/example' };
  assert.equal(externalTicketUrl(oa), oa.event_website);
  assert.equal(externalTicketUrl(hel), hel.event_website);
  assert.equal(externalProviderName(hel), 'Helsinki Events');
  assert.equal(isExternalEvent(hel), true);
  assert.equal(isExternalEvent({ source: 'native' }), false);
});

test('provider links reject spoofed hosts, credentials, scripts and other sources', () => {
  for (const url of ['https://hel.fi.evil.example/a', 'https://user:pass@hel.fi/a',
    'https://hel.fi:8000/a', 'http://hel.fi/a', 'javascript:alert(1)', '//hel.fi/a']) {
    assert.equal(externalTicketUrl({ source: 'helsinki', event_website: url }), undefined);
  }
  assert.equal(externalTicketUrl({ source: 'openagenda', event_website: 'https://hel.fi/a' }), undefined);
  assert.equal(externalTicketUrl({ source: 'unknown', event_website: 'https://hel.fi/a' }), undefined);
});
