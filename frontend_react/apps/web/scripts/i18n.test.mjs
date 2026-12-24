// Every sentence the website passes to tr() or <T> has a French and a Dutch
// translation, and no translation loses or invents a {placeholder}.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const src = new URL('../src/', import.meta.url);
const read = (path) => readFileSync(new URL(path, src), 'utf8');
const dictionary = (language) => {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(read(`lib/i18n/${language}.ts`), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports });
  return exports[language];
};
const dictionaries = { fr: dictionary('fr'), nl: dictionary('nl') };

/** The literal sentences an expression can evaluate to; a computed one has none. */
const literals = (node) => {
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isConditionalExpression(node)) return [...literals(node.whenTrue), ...literals(node.whenFalse)];
  if (ts.isParenthesizedExpression(node)) return literals(node.expression);
  return [];
};

const sentences = new Map();
for (const file of readdirSync(src, { recursive: true }).filter((f) => f.endsWith('.tsx') && !f.startsWith('app/admin'))) {
  const visit = (node) => {
    let found = [];
    if (ts.isCallExpression(node) && node.expression.getText() === 'tr' && node.arguments[0]) found = literals(node.arguments[0]);
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText() === 'T') {
      found = node.children.flatMap((c) => ts.isJsxText(c) ? [c.text.replace(/\s*\n\s*/g, ' ').trim()] : c.expression ? literals(c.expression) : []);
    }
    for (const text of found) if (text) sentences.set(text, file);
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
}

const placeholders = (text) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort().join();

for (const [language, words] of Object.entries(dictionaries)) {
  test(`${language}: every sentence in the code is translated`, () => {
    assert.ok(sentences.size > 500);
    assert.deepEqual([...sentences].filter(([text]) => !Object.hasOwn(words, text)), []);
  });
  test(`${language}: placeholders match the English`, () => {
    assert.deepEqual(Object.entries(words).filter(([en, other]) => placeholders(en) !== placeholders(other)), []);
  });
  // A label can pass through tr() twice (parent, then child), so a translation
  // must not itself be a key that means something else.
  test(`${language}: translating twice changes nothing`, () => {
    assert.deepEqual(Object.values(words).filter((other) => Object.hasOwn(words, other) && words[other] !== other), []);
  });
}
