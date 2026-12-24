import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function load(path, stubs = {}) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const exports = {};
  vm.runInNewContext(outputText, { exports, require: (name) => stubs[name] ?? {} });
  return exports;
}
const currency = load('../src/lib/currency.ts', { '@eventmind/types': load('../../../packages/types/src/index.ts') });
const P = load('../src/lib/source-price.ts', { '@/lib/currency': currency });

const NOTICE = 'This listing shows the next published session. Check the original listing for further dates.';
const event = (conditions, country = 'FR') => ({
  price: 0, currency: 'EUR', location: { country }, description: ['Un concert à 99 €.', conditions, NOTICE, 'Source: OpenAgenda'].join('\n\n'),
});
const label = (conditions, country) => P.sourcePriceLabel(event(conditions, country));

// Wordings taken from live listings.
for (const [conditions, expected, country] of [
  ['Gratuit', 'Free'],
  ['Entrée libre - chapeau à la sortie', 'Free', 'CH'],
  ['Gratuité totale\nPas de réservation.', 'Free'],
  ['CHF 0.-', 'Free', 'CH'],
  ['10€', '€10'],
  ['Tarif enfant — 18.0000 €', '€18'],
  ['Place Standard 7 € · Place PMR 7 €', '€7'],
  ['De 13.35 € à 26.97 €', '€13,35 – €26,97'],
  ['De 0 € à 7.29 €', '€0 – €7,29'],
  ['14 / 10€ - sur réservation', '€10 – €14'],
  ['de 6 à 22€', '€6 – €22'],
  ['Tarifs : Adultes 15 € 13-17 ans 10 € 5-12 ans 5 €', '€5 – €15'],
  ['Tarifs : 10 € / 7 € (tarif réduit), Billet annuel : 25 €.', '€7 – €10'],
  ['À partir de 16,50 €', 'From €16,50'],
  ['4 € pour la visite + droit d’entrée au musée.', 'From €4'],
  ['Tarif plein : CHF 10.- ; Tarif réduit : CHF 5.-', 'CHF 5 – 10', 'CH'],
  ['CHF 30.– - CHF 120.–\nT +41 22 418 36 18', 'CHF 30 – 120', 'CH'],
  ['Dès 25.-', 'From CHF 25', 'CH'],
  ['15.- à 40.-', 'CHF 15 – 40', 'CH'],
]) test(`reads "${conditions.replace(/\n/g, ' ')}" as ${expected}`, () => assert.equal(label(conditions, country), expected));

test('says nothing when the source gives no usable price', () => {
  for (const conditions of [
    'Sur réservation', 'Prix libre', 'Divers tarifs', 'Guide offert, entrée du musée payante',
    'Gratuit pour les porteurs de projets, sur inscription',
    'Ticketcorner, T 0900 800 800 (CHF 1.19/min, réseau fixe)',
    'Don du sang ouvert de 18 à 70 ans', 'tarif adult 3000 HUF; tarif réduit 1500 HUF',
    'Groupes : 01 40 05 12 12 de 9h30 à 17h30', '10 € ou CHF 12',
  ]) assert.equal(label(conditions), 'Price not listed', conditions);
  assert.equal(label('25.-', 'FR'), 'Price not listed');
});

test('a price in the event text is not taken for the admission price', () => {
  const noConditions = { ...event(''), description: ['Un concert à 99 €.', NOTICE].join('\n\n') };
  assert.equal(P.sourcePriceLabel(noConditions), 'Price not listed');
  assert.equal(P.sourcePriceLabel({ price: 0, location: {} }), 'Price not listed');
});

test('a figure sent by the provider wins over its text', () => {
  assert.equal(P.sourcePriceLabel({ ...event('Gratuit'), price: 45 }), '€45');
});

test('stored admission evidence wins over stale text and explicit unknown stays unknown', () => {
  assert.equal(P.sourcePriceLabel({ ...event('Gratuit'), source_price: { min: 5, max: 10, currency: 'EUR', from: false } }), '€5 – €10');
  assert.equal(P.sourcePriceLabel({ ...event('10€'), source_price: null }), 'Price not listed');
  assert.equal(label('Gratuit enfants de moins de 12 ans'), 'Price not listed');
});

test('price filters keep only listings whose own price fits', () => {
  const fits = (conditions, min, max, code = 'EUR') => P.sourcePriceWithin(event(conditions), min, max, code);
  assert.equal(fits('Gratuit', 0, 0), true);
  assert.equal(fits('Sur réservation', 0, 0), false);
  assert.equal(fits('De 0 € à 7.29 €', 0, 0), false);
  assert.equal(fits('10€', null, 20), true);
  assert.equal(fits('10€', 0, 5), false);
  assert.equal(fits('10€', null, 20, 'GBP'), false);
});
