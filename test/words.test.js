import test from 'node:test'; import assert from 'node:assert/strict';
import { CASES } from '../public/core/cases.js';
import { check, strongest } from '../public/core/engine.js';
import { readHeadline } from '../public/core/reader.js';
import { buildCase, cleanReading, cleanStories, keepSafe } from '../public/core/guard.js';
import { AWKWARD, LETTER } from '../bench/awkward.js';
const r = CASES.riverloom, v = (t, step = 2) => check(r, step, readHeadline(r, t)).verdict;

test('every number is accounted for, or the headline is not called safe', () => {
  for (const t of ['Riverloom used 5% less water, a 3 million litre win', 'Riverloom used 5% less water and hired 40 people', 'Riverloom used 5% less water thanks to new dye machines', 'Riverloom used 5% less water this year', 'Riverloom will use 5% less water', '12 rivers saved as Riverloom uses 5% less water'])
    assert.notEqual(v(t), 'true', t);
  assert.equal(v('Riverloom used 5% less water, down from 20,000 to 19,000 litres.'), 'true'); assert.equal(v('Riverloom used 1,000 litres less water'), 'true'); assert.equal(v('Riverloom used 2,000 litres less water'), 'wrong');
});
test('near, at least and not', () => { assert.equal(v('West mill used about 13% less water'), 'true'); assert.equal(v('West mill used more than 20% less water'), 'wrong'); assert.equal(v('Riverloom did not cut water use by 40%'), 'true'); });
test('a line with no claim is not safe', () => assert.equal(v('Riverloom opens its doors to visitors'), 'unread'));

test('headlines written to trick it', () => {
  const off = AWKWARD.map(([h, ok]) => [h, ok, LETTER[v(h)]]).filter(([, ok, got]) => !ok.includes(got)); assert.deepEqual(off, []);
});
test('a headline with an unknown word is never called safe', () => { for (const w of ['allegedly', 'heroic', 'electricity', 'zorb']) assert.notEqual(v(`Riverloom used 5% less water ${w}`), 'true', w); });

const good = { claims: [{ quote: 'x', measure: 'use', place: 'all', way: 'down', percent: 5, how: 'exact' }], other: [] };
test('an AI reading is refused when it invents, drops or misplaces', () => {
  assert.ok(cleanReading(r, 'Riverloom used 5% less water', good));
  assert.equal(cleanReading(r, 'Riverloom used 40% less water', good), null); // wrong number
  assert.equal(cleanReading(r, 'Riverloom used 15% less water', good), null); // 5 is not 15
  assert.equal(cleanReading(r, 'Riverloom used 5% less water, East 20% more', good), null); // dropped a number
  assert.equal(cleanReading(r, 'Riverloom used 5% less water', { claims: [{ ...good.claims[0], place: 'north' }] }), null);
  assert.ok(cleanReading(r, 'Riverloom trims water by a twentieth', good)); assert.equal(cleanReading(r, 'Riverloom trims water by a tenth', good), null);
  const each = cleanReading(r, 'Each mill used 5% less water', { claims: [{ ...good.claims[0], place: 'each' }] }); assert.deepEqual(each.claims.map(x => x.place), ['east', 'west']); assert.equal(check(r, 2, each).verdict, 'wrong');
  assert.equal(cleanReading(r, 'x', null), null); assert.equal(cleanReading(r, 'x', { claims: 'no' }), null);
  const extra = cleanReading(r, 'Riverloom used 5% less water because of a 2 day strike', good); assert.ok(extra.other.length); assert.equal(check(r, 2, extra).verdict, 'extra');
});
test('headlines written by AI are shown only if the records back them', () => assert.deepEqual(keepSafe(r, 2, ['Riverloom used 5% less water in total across both mills', 'Riverloom cuts water 40%', 'Riverloom used 5% less water, saving the river', 'East mill used 40% less water per metre', 'Riverloom makes history', 7]), ['Riverloom used 5% less water in total across both mills']));
test('a story link needs a real quote and a real target', () => {
  const t = cleanStories(r, { stories: [{ id: 'press', based_on: 'pilot', quote: 'comes from the East mill pilot', fine_print: { measure: 'rate', place: 'east' } }, { id: 'weft', based_on: 'press', quote: 'made up words' }, { id: 'valley', based_on: 'nowhere', quote: 'The Daily Weft reports' }, { id: 'letter', based_on: 'letter', quote: 'says' }] });
  assert.deepEqual(t.links, { press: 'pilot', weft: null, valley: null, bulletin: null, letter: null }); assert.deepEqual(t.small, { press: { measure: 'rate', place: 'east' } });
  assert.equal(cleanStories(r, { stories: 'x' }), null);
});

const sources = [{ name: 'Blog', kind: 'story', text: 'Lumo cut waste by 30%, its spring trial shows.' }, { name: 'Harbour log', kind: 'record', text: 'Harbour waste: March 200 kg, April 210 kg.' }, { name: 'Fix', kind: 'record', text: 'Correction: Harbour waste in April was 220 kg, not 210.' }];
const out = (readings, more) => ({ company: 'Lumo', place_word: 'café', places_word: 'cafés', places: ['Harbour'], places_complete: true, use: { noun: 'waste', unit: 'kg' }, output: null, readings, origins: ['spring trial'], stories: [{ id: 's1', based_on: 'spring trial', quote: 'its spring trial shows' }], ...more });
const march = { place: 'Harbour', what: 'use', period: 1, value: 200, source: 's2', quote: 'March 200 kg' }, april = { ...march, period: 2, value: 210, quote: 'April 210 kg' }, fix = { ...april, value: 220, source: 's3', quote: 'April was 220 kg', is_correction: true };
test('a pasted story is built only from quoted figures in original records', () => {
  const c = buildCase('Lumo cut waste by 30%', sources, out([march, april, fix]));
  assert.equal(check(c, 0, readHeadline(c, 'Lumo cut waste by 30%')).verdict, 'wrong'); assert.equal(check(c, 0, readHeadline(c, 'Lumo waste rose 10%')).verdict, 'true'); assert.equal(c.trace.links.s1, 'o1');
  const clash = buildCase('x', sources, out([march, april, { ...fix, is_correction: false }])); assert.match(clash.warnings[0], /disagree/); assert.equal(check(clash, 0, readHeadline(clash, 'Lumo waste rose 10%')).verdict, 'unknown');
  const food = buildCase('x', sources, out([march, april], { use: { noun: 'food waste', unit: 'kg' } })), line = strongest(food, 0).text; assert.match(line, /food waste/); assert.equal(check(food, 0, readHeadline(food, line)).verdict, 'true', line);
  const skipped = buildCase('x', sources, out([march, april])); assert.match(skipped.warnings.join(), /any figure from “Fix”/);
  const bad = buildCase('x', sources, out([march, { ...april, value: 999 }])); assert.equal(bad.readings.length, 1); assert.match(bad.warnings.join(), /999/);
  assert.throws(() => buildCase('x', sources, out([{ ...march, source: 's1', quote: 'cut waste by 30%', value: 30 }])), /no figures/); assert.throws(() => buildCase('x', sources, {}), /places/);
});
