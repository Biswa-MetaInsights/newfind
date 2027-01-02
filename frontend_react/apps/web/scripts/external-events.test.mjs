import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/external-events.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
const exports = {};
vm.runInNewContext(outputText, { exports, URL });
const { externalProviderName, externalTicketUrl, isExternalEvent } = exports;

for (const [source, name, domain] of [
  ['nyc-parks', 'NYC Parks', 'www.nycgovparks.org'],
  ['gridzae', 'Gridzae', 'gridzae.com'],
  ['fossunited', 'FOSS United', 'fossunited.org'],
  ['openagenda', 'OpenAgenda', 'openagenda.com'],
  ['helsinki', 'Helsinki Events', 'hel.fi'],
  ['ticketmaster', 'Ticketmaster', 'ticketmaster.com'],
  ['techsnap', 'Techsnap', 'techsnap.in'],
  ['blr-today', 'original listing', 'iiwc.in'],
]) test(`${name}: original listing works and unrelated URLs stay blocked`, () => {
  const event = { source, event_website: `https://${domain}/events/example` };
  assert.equal(isExternalEvent(event), true);
  assert.equal(externalProviderName(event), name);
  assert.equal(externalTicketUrl(event), event.event_website);
  for (const event_website of [`https://${domain}.evil.test/a`, `http://${domain}/a`,
    `https://user:password@${domain}/a`, `https://${domain}:8443/a`, 'javascript:alert(1)', 'https://example.com']) {
    assert.equal(externalTicketUrl({ ...event, event_website }), undefined);
  }
});

test('native and unknown sources cannot redirect visitors to a provider', () => {
  assert.equal(isExternalEvent({ source: 'native' }), false);
  assert.equal(externalTicketUrl({ source: 'unknown', event_website: 'https://gridzae.com' }), undefined);
});
