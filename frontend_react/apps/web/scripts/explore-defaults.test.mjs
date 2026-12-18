import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/app/explore/page.tsx', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(`${source}\nexport { ExploreContent };`, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
});

// Render the real page with inert UI components and capture its search request.
// This exercises URL initialisation and query construction together.
async function searchParams(query = '') {
  const url = new URLSearchParams(query);
  const brussels = { name: 'Brussels', lat: 50.8503, lng: 4.3517, country: 'BE' };
  let request;
  let queryOptions;
  const modules = {
    'react': {
      useState: initial => [typeof initial === 'function' ? initial() : initial, () => {}],
      useEffect: () => {}, useCallback: fn => fn, useMemo: fn => fn(),
      useRef: current => ({ current }),
    },
    'react/jsx-runtime': { jsx: () => null, jsxs: () => null },
    'next/navigation': { useRouter: () => ({}), useSearchParams: () => url },
    '@tanstack/react-query': {
      useInfiniteQuery: options => {
        queryOptions = options;
        return { data: { pages: [[]] }, isPending: false, isError: false };
      },
    },
    '@/lib/data-source': { eventsSource: { search: async params => {
      request = params;
      return { data: [] };
    } } },
    '@eventmind/store': {
      DEFAULT_CITY: brussels, CITIES: [brussels], isOnlineCity: city => city.name === 'Online',
      useLocationStore: selector => selector({ selectedCity: brussels, _hasHydrated: true }),
    },
    '@eventmind/types': { EVENT_FORMATS: { online: 'Online', inPerson: 'In-Person' } },
    '@/lib/currency': { formatPrice: amount => String(amount), currencySymbol: () => '€' },
    '@/components/FormControls': { inputCls: () => '' },
    '@/lib/date-range': {
      isoDate: date => date.toISOString().slice(0, 10),
      addDays: (date, days) => new Date(date.getTime() + days * 86400000),
    },
  };
  const exports = {};
  vm.runInNewContext(outputText, { exports, URLSearchParams,
    require: name => modules[name] ?? {},
  });
  exports.ExploreContent();
  assert.equal(queryOptions.enabled, true);
  await queryOptions.queryFn({ pageParam: 0 });
  return request;
}

for (const [city, lat, lng] of [
  ['Helsinki', 60.1699, 24.9384], ['Amsterdam', 52.3676, 4.9041],
  ['Brussels', 50.8503, 4.3517], ['Paris', 48.8566, 2.3522],
  ['London', 51.5074, -0.1278], ['Zurich', 47.3769, 8.5417],
]) {
  test(`Browse all in ${city} has no automatic date cutoff`, async () => {
    const request = await searchParams(new URLSearchParams({ city, lat, lng }).toString());
    assert.equal(request.lat, lat);
    assert.equal(request.lng, lng);
    assert.equal(request.radius, 200);
    assert.equal(request.date_from, undefined);
    assert.equal(request.date_to, undefined);
  });
}

test('direct Explore and Free links also default to all upcoming dates', async () => {
  for (const query of ['', 'free=true', 'date_from=&date_to=']) {
    const request = await searchParams(query);
    assert.equal(request.date_from, undefined);
    assert.equal(request.date_to, undefined);
    if (query === 'free=true') assert.equal(request.price_max, 0);
  }
});

test('Online links remain independent of city and have no automatic date cutoff', async () => {
  const request = await searchParams('event_type=Online');
  assert.equal(request.event_type, 'Online');
  assert.equal(request.lat, undefined);
  assert.equal(request.lng, undefined);
  assert.equal(request.date_from, undefined);
  assert.equal(request.date_to, undefined);
});

test('explicit shared date filters stay inclusive and unchanged', async () => {
  const request = await searchParams('date_from=2026-12-25&date_to=2026-12-28');
  assert.equal(request.date_from, '2026-12-25');
  assert.equal(request.date_to, '2026-12-28T23:59:59.999999Z');
  assert.equal((await searchParams('date_from=2026-12-25')).date_to, undefined);
  assert.equal((await searchParams('date_to=2026-12-28')).date_from, undefined);
});
