import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

// Transpile a src/lib module and its local imports; `stubs` replaces the rest.
function load(file, stubs = {}) {
  const source = readFileSync(new URL(`../src/lib/${file}.ts`, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const exports = {};
  vm.runInNewContext(outputText, { exports, URL, Intl, Date, process: { env: {} },
    require: name => stubs[name] ?? (name.startsWith('@/lib/') ? load(name.slice(6), stubs) : {}) });
  return exports;
}
const plain = v => JSON.parse(JSON.stringify(v));
const stubs = {
  '@eventmind/types': { DEFAULT_CURRENCY: 'EUR', CURRENCIES: [{ code: 'EUR', symbol: '€', locale: 'en-IE' }] },
  '@/lib/event-server': { siteOrigin: () => 'https://www.newfind.events' },
};
const L = load('landing', stubs);
const seo = load('seo', stubs);
const media = load('event-media', stubs);
const sourcePrice = load('source-price', stubs);
const brussels = L.cityBySlug('brussels');
const imported = {
  id: '1', title: 'Expo </script>', source: 'openagenda', price: 0, currency: 'EUR', category: 'Creative', event_type: 'In-Person', status: 'published',
  start_date: '2026-12-26T18:00:00Z', end_date: '2026-12-26T20:00:00Z', capacity: 0, tickets_sold: 0, organization_name: 'Museum',
  location: { name: 'Hall', city: 'BRUXELLES', country: 'BE', latitude: 50.85, longitude: 4.35 },
};
const native = { ...imported, id: '2', source: 'native' };

test('the weekend follows the city zone and never starts in the past', () => {
  const w = iso => plain(L.weekendIn('Europe/Brussels', new Date(iso)));
  assert.deepEqual(w('2026-12-22T09:00:00Z'), ['2026-12-26', '2026-12-27']);
  assert.deepEqual(w('2026-12-26T09:00:00Z'), ['2026-12-26', '2026-12-27']);
  assert.deepEqual(w('2026-12-27T09:00:00Z'), ['2026-12-27', '2026-12-27']);
  // 23:30 UTC on Sunday is already Monday in Brussels.
  assert.deepEqual(w('2026-12-27T23:30:00Z'), ['2027-01-02', '2027-01-03']);
});

test('weekend page keeps running events, after the one-off ones, and drops the rest', () => {
  const running = { ...imported, id: 'run', start_date: '2026-12-01T10:00:00Z', end_date: '2027-01-10T10:00:00Z' };
  const later = { ...imported, id: 'late', start_date: '2027-01-05T10:00:00Z', end_date: '2027-01-05T12:00:00Z' };
  const out = L.applyFilter([running, imported, later], L.filterBySlug('this-weekend'), brussels, new Date('2026-12-22T09:00:00Z'));
  assert.deepEqual(plain(out.map(e => e.id)), ['1', 'run']);
});

test('an imported listing with an unknown price is never presented as free', () => {
  assert.equal(sourcePrice.isConfirmedFree(imported), false);
  assert.equal(sourcePrice.isConfirmedFree(native), true);
  assert.equal(media.priceLabel(imported), 'Price not listed');
  assert.equal(media.priceLabel(native), 'Free');
  assert.equal(seo.eventJsonLd(imported, 'u').offers, undefined);
  assert.equal(seo.eventJsonLd(native, 'u').offers.price, 0);
});

test('event markup carries the venue coordinates and cannot break out of its script tag', () => {
  const data = seo.eventJsonLd(imported, 'https://www.newfind.events/event/1');
  assert.deepEqual(plain(data.location.geo), { '@type': 'GeoCoordinates', latitude: 50.85, longitude: 4.35 });
  assert.equal(data.startDate, imported.start_date);
  assert.ok(!seo.jsonLd(data).includes('</script>'));
});

test('thin pages stay out of search results', () => {
  assert.equal(L.isIndexable(4), false);
  assert.equal(L.isIndexable(5), true);
  assert.equal(L.isIndexable(2, L.filterBySlug('music')), false);
  assert.equal(L.isIndexable(3, L.filterBySlug('music')), true);
  const m = seo.pageMetadata({ title: 't', description: 'd', path: '/x', index: false });
  assert.deepEqual(plain(m.robots), { index: false, follow: true });
  assert.equal(m.alternates.canonical, '/x');
});

test('events map to the nearest city page, and unlocated ones to none', () => {
  assert.equal(L.landingCityFor(imported).slug, 'brussels');
  assert.equal(L.landingCityFor({ location: { latitude: 0, longitude: 0 } }), undefined);
  assert.equal(L.landingCityFor({ location: { latitude: 53.48, longitude: -2.24 } }), undefined);
});

test('city names from the feeds read as English', () => {
  assert.equal(L.cityName('LONDRES'), 'London');
  assert.equal(L.cityName('ESCH-SUR-ALZETTE'), 'Esch-sur-Alzette');
  assert.equal(L.cityName("Villeneuve-d'Ascq"), "Villeneuve-d'Ascq");
  assert.equal(L.cityName(''), undefined);
});

test('slugs are unique, so no page shadows another', () => {
  for (const list of [L.LANDING_CITIES, L.LANDING_FILTERS]) assert.equal(new Set(list.map(x => x.slug)).size, list.length);
});
