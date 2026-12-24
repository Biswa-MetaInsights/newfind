import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/app/explore/explore-client.tsx', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
});

// The real distances, so a change to the default is caught here.
const load = (path, modules = {}) => {
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  vm.runInNewContext(code, { exports, Intl, require: name => modules[name] ?? {} });
  return exports;
};
const discoveryQuery = load('../src/lib/discovery-query.ts', {
  '@eventmind/types': { EVENT_FORMATS: { online: 'Online', inPerson: 'In-Person' } },
});

const sourcePrice = load('../src/lib/source-price.ts', {
  '@/lib/currency': { formatPrice: amount => String(amount) },
  '@/lib/external-events': load('../src/lib/external-events.ts'),
});

// Render the real page with inert UI components and capture its search request.
// This exercises URL initialisation and query construction together.
async function renderExplore(query = '', rows = []) {
  const url = new URLSearchParams(query);
  const brussels = { name: 'Brussels', lat: 50.8503, lng: 4.3517, country: 'BE' };
  let request;
  let queryOptions;
  const elements = [];
  const savedCities = [];
  const Navbar = () => null;
  const CityPicker = () => null;
  const jsx = (type, props) => {
    const element = { type, props };
    elements.push(element);
    return element;
  };
  const modules = {
    'react': {
      useState: initial => [typeof initial === 'function' ? initial() : initial, () => {}],
      useEffect: () => {}, useCallback: fn => fn, useMemo: fn => fn(),
      useRef: current => ({ current }),
    },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    '@/lib/i18n': { useT: () => (text, vars = {}) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name])) },
    '@/components/navbar/Navbar': { Navbar },
    '@/components/CityPicker': { CityPicker },
    'next/navigation': { useRouter: () => ({}), useSearchParams: () => url },
    '@tanstack/react-query': {
      useInfiniteQuery: options => {
        queryOptions = options;
        return { data: { pages: [rows] }, isPending: false, isError: false };
      },
    },
    '@/lib/data-source': { eventsSource: { search: async params => {
      request = params;
      return { data: [] };
    } } },
    '@eventmind/store': {
      DEFAULT_CITY: brussels, CITIES: [brussels], isOnlineCity: city => city.name === 'Online',
      useLocationStore: selector => selector({ selectedCity: brussels, _hasHydrated: true,
        setCity: city => savedCities.push(city),
      }),
    },
    '@eventmind/types': { EVENT_FORMATS: { online: 'Online', inPerson: 'In-Person' } },
    '@/lib/currency': { formatPrice: amount => String(amount), currencySymbol: () => '€' },
    '@/components/FormControls': { inputCls: () => '' },
    '@/lib/discovery-query': discoveryQuery,
    '@/lib/source-price': sourcePrice,
    '@/lib/card-adapters': { toCarouselEvent: event => event },
    '@/lib/date-range': {
      isoDate: date => date.toISOString().slice(0, 10),
      addDays: (date, days) => new Date(date.getTime() + days * 86400000),
    },
  };
  const exports = {};
  vm.runInNewContext(outputText, { exports, URLSearchParams,
    require: name => modules[name] ?? {},
  });
  const root = exports.ExploreContent();
  assert.equal(queryOptions.enabled, true);
  await queryOptions.queryFn({ pageParam: 0 });
  return { request, savedCities, root,
    navbar: elements.find(element => element.type === Navbar).props,
    picker: elements.find(element => element.type === CityPicker).props,
  };
}

const searchParams = async query => (await renderExplore(query)).request;

for (const [city, lat, lng] of [
  ['Helsinki', 60.1699, 24.9384], ['Amsterdam', 52.3676, 4.9041],
  ['Brussels', 50.8503, 4.3517], ['Paris', 48.8566, 2.3522],
  ['London', 51.5074, -0.1278], ['Zurich', 47.3769, 8.5417],
]) {
  test(`Browse all in ${city} has no automatic date cutoff`, async () => {
    const request = await searchParams(new URLSearchParams({ city, lat, lng }).toString());
    assert.equal(request.lat, lat);
    assert.equal(request.lng, lng);
    assert.equal(request.radius, 100);
    assert.equal(request.date_from, undefined);
    assert.equal(request.date_to, undefined);
  });
}

test('direct Explore and Free links also default to all upcoming dates', async () => {
  for (const query of ['', 'free=true', 'date_from=&date_to=']) {
    const request = await searchParams(query);
    assert.equal(request.date_from, undefined);
    assert.equal(request.date_to, undefined);
    if (query === 'free=true') assert.equal(request.price_max, undefined); // the API's Free drops every imported listing; the page filters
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

test('Explore and header share the URL city and save explicit selections together', async () => {
  const { navbar, picker, savedCities } = await renderExplore('city=Helsinki&lat=60.1699&lng=24.9384');
  assert.equal(navbar.city.name, 'Helsinki');
  assert.equal(navbar.city, picker.value);
  assert.equal(navbar.onCityChange, picker.onChange);
  assert.equal(savedCities.length, 0, 'opening a shared URL must not replace the saved city');
  const next = { name: 'Amsterdam', lat: 52.3676, lng: 4.9041, country: 'NL' };
  picker.onChange(next);
  assert.equal(savedCities[0], next);
});

// Collects what the page would print, so copy split across expressions still reads as one string.
const textOf = node => Array.isArray(node) ? node.map(textOf).join('')
  : typeof node === 'string' || typeof node === 'number' ? String(node)
  : node?.props ? textOf(node.props.children) : '';

test('empty results name the search area, or say that online events have none', async () => {
  const near = textOf((await renderExplore('city=Helsinki&lat=60.1699&lng=24.9384&radius=50')).root);
  assert.match(near, /Nothing matches your search/);
  assert.match(near, /No listings within 50 km of Helsinki\. Try clearing some filters\./);
  const plain = textOf((await renderExplore()).root);
  assert.match(plain, /No listings within 100 km of Brussels\. Try another location\./);
  const online = textOf((await renderExplore('event_type=Online')).root);
  assert.match(online, /No online events match your search/);
  assert.match(online, /shown across all locations\. Try clearing some filters\./);
  assert.doesNotMatch(online, / km of /);
});

test('the home city row lists the nearest events first', () => {
  const params = discoveryQuery.homeCityParams({ name: 'Brussels', lat: 50.8503, lng: 4.3517 });
  assert.equal(params.radius, 100);
  assert.equal(params.sort, 'distance');
});

test('the Free filter shows listings whose source says they are free, and no others', async () => {
  const row = (id, extra) => ({ id, title: id, category: 'Other', price: 0, source: 'openagenda', location: { country: 'BE' }, capacity: 0, tickets_sold: 0,
    start_date: '2027-01-05T10:00:00Z', ...extra });
  const says = conditions => ({ description: ['Text', conditions, 'This listing shows the next published session.'].join('\n\n') });
  const { root } = await renderExplore('free=true', [
    row('native-free', { source: 'native' }), row('native-paid', { source: 'native', price: 10 }),
    row('free', says('Entrée libre')), row('paid', says('10 €')), row('unknown', says('Sur réservation')),
  ]);
  assert.match(textOf(root), /2 events found/);
});

test('a shared link keeps its own distance', async () => {
  assert.equal((await searchParams('city=Amsterdam&lat=52.3676&lng=4.9041&radius=200')).radius, 200);
});

test('one tap widens the search, straight to the maximum when nothing was found', () => {
  const { widerRadius } = discoveryQuery;
  assert.equal(widerRadius(25, true), 100);
  assert.equal(widerRadius(100, true), 200);
  assert.equal(widerRadius(25, false), 200);
  assert.equal(widerRadius(200, true), null);
  assert.equal(widerRadius(200, false), null);
});

test('cards name the city and country, and never a country as the venue', () => {
  const { cardPlace } = load('../src/lib/card-adapters.ts');
  const place = (...args) => ({ ...cardPlace(...args) });
  assert.deepEqual(place({ name: 'Pays-Bas', city: 'Amsterdam', country: 'NL' }), { venue: '', place: 'Amsterdam, Netherlands' });
  assert.deepEqual(place({ name: 'Johan Cruijff Arena', city: 'AMSTERDAM', country: 'NL' }), { venue: 'Johan Cruijff Arena', place: 'Amsterdam, Netherlands' });
  assert.deepEqual(place({ name: 'Utrecht', city: 'Utrecht', country: 'NL' }), { venue: '', place: 'Utrecht, Netherlands' });
  assert.deepEqual(place({ name: 'The Blue Room', city: 'New York' }), { venue: 'The Blue Room', place: 'New York' });
  assert.deepEqual(place({ name: 'Teams', city: 'Paris', country: 'FR' }, 'Online'), { venue: 'Teams' });
  assert.deepEqual(place(undefined), { venue: 'Venue TBC' });
});
