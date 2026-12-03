// Unit test: help levels, term hints and the plain/technical vocabulary.

import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFINITIONS, VOCAB, applyHelp, helpPreset, parseHelp, settleHelp, termHtml, word } from '../../src/core/help.ts';

test('parseHelp accepts the three levels only', () => {
  for (const v of ['new', 'algo', 'skip']) assert.equal(parseHelp(v), v);
  for (const v of ['', 'x', '__proto__', null]) assert.equal(parseHelp(v), null);
});

test('helpPreset maps each door to settings', () => {
  assert.deepEqual(helpPreset('new'), { explain: 'plain', hints: true });
  assert.deepEqual(helpPreset('algo'), { explain: 'tech', hints: false });
  assert.equal(helpPreset('skip'), null);
});

test('settleHelp keeps returning visitors out of the doors', () => {
  assert.equal(settleHelp(null, true), 'skip');
  assert.equal(settleHelp(null, false), null);
  assert.equal(settleHelp('algo', true), 'algo');
});

test('termHtml escapes text and wraps each term once when hints are on', () => {
  assert.equal(termHtml('<b>miss</b>', false), '&lt;b&gt;miss&lt;/b&gt;');
  const html = termHtml('That is a miss and a hit. Another miss.', true);
  assert.equal(html.match(/class="term"/g)?.length, 2);
  assert.match(html, />miss<\/span> and a <span[^>]*>hit<\/span>\. Another miss\./);
  assert.equal(termHtml('missed', true), 'missed');
  assert.match(termHtml('a page fault', true), /<span[^>]*>page fault<\/span>/);
});

test('termHtml marks OPT only in capitals, so the word "opt" stays plain', () => {
  assert.equal(termHtml('you may opt out', true), 'you may opt out');
  assert.match(termHtml('OPT knows the future', true), /<span[^>]*>OPT<\/span>/);
});

test('termHtml puts the definition in data-tip, escaped', () => {
  assert.match(termHtml('hit', true), new RegExp(`data-tip="${DEFINITIONS.hit}"`));
  assert.match(termHtml('hit', true), /tabindex="0"/);
});

test('every definition is one short sentence', () => {
  for (const [term, text] of Object.entries(DEFINITIONS)) {
    assert.ok(text.split(/\s+/).length < 20, term);
    assert.ok(!/["<>&]/.test(text), `${term} has a character that needs escaping`);
  }
});

test('every vocabulary pair differs between the two styles', () => {
  for (const [key, pair] of Object.entries(VOCAB)) assert.notEqual(pair.plain, pair.tech, key);
  assert.equal(word('slots', 'plain'), 'memory slots');
  assert.equal(word('slots', 'tech'), 'frames');
});

test('applyHelp returns only its three fields, so skip cannot keep an old level', () => {
  const state = { help: 'new', explain: 'plain', hints: false, cursor: 4 } as const;
  assert.deepEqual(applyHelp('skip', state), { help: 'skip', explain: 'plain', hints: false });
  assert.deepEqual(applyHelp('algo', state), { help: 'algo', explain: 'tech', hints: false });
});
