import test from 'node:test'; import assert from 'node:assert/strict';
import { CASES } from '../public/core/cases.js';
import * as E from '../public/core/engine.js';
import { readHeadline, readStories } from '../public/core/reader.js';
import { run } from '../bench/compare.js';
const r = CASES.riverloom, s = CASES.swiftlane, at = (c, step, t) => E.check(c, step, readHeadline(c, t)), life = (c, t) => E.history(c, readHeadline(c, t)).map(x => x.verdict).join(' ');

test('the sums in the brief', () => {
  const m = (step, measure, place) => E.measure(r, step, { measure, place });
  assert.deepEqual(m(0, 'rate', 'east').levels, [50, 30]); assert.equal(m(0, 'rate', 'east').change, -40); assert.equal(m(0, 'use', 'east').change, 20);
  assert.equal(m(0, 'use', 'all').ok, false); assert.equal(m(1, 'use', 'all').change, -20); assert.equal(m(2, 'use', 'all').change, -5); assert.equal(m(3, 'rate', 'all').ok, false);
});
test('the 40% headline is never safe', () => assert.equal(life(r, r.headline), 'unknown wrong wrong wrong'));
test('a correction overturns a headline, and says why', () => {
  assert.equal(life(r, 'Riverloom used 20% less water.'), 'unknown true wrong wrong'); assert.equal(life(r, 'Riverloom used 5% less water.'), 'unknown wrong true true');
  assert.match(E.history(r, readHeadline(r, 'Riverloom used 20% less water.'))[2].fix, /10,000 to 13,000/);
});
test('the same 40% is wrong as a total and only half the story per metre', () => {
  assert.equal(at(r, 2, 'East mill used 40% less water.').verdict, 'wrong');
  const x = at(r, 0, 'East mill used 40% less water per metre of cloth.'); assert.equal(x.verdict, 'partial'); assert.match(x.notes[0].text, /up 20%/);
  assert.equal(at(r, 0, 'East mill used 40% less water per metre, but 20% more in total').verdict, 'true');
});
test('the strongest line always passes its own check', () => {
  for (const c of [r, s]) for (const st of c.steps) { const b = E.strongest(c, st.at); assert.ok(b.text); assert.equal(at(c, st.at, b.text).verdict, 'true', b.text); assert.equal(E.check(c, st.at, { claims: b.claims }).verdict, 'true'); }
  assert.match(E.strongest(r, 0).text, /East mill used 40% less water per metre of cloth, but 20% more water in total/); assert.match(E.strongest(r, 1).text, /20% less/); assert.match(E.strongest(r, 2).text, /5% less/);
});
test('five stories have one origin, and a loop or silence has none', () => {
  const o = E.origins(r, readStories(r).links); assert.deepEqual([o.total, o.traced, o.unclear], [5, ['pilot'], []]);
  const loop = E.origins(r, { press: 'weft', weft: 'press', valley: null, bulletin: 'press', letter: 'pilot' }); assert.deepEqual(loop.traced, ['pilot']); assert.equal(loop.unclear.length, 4);
});
test('the expert covers cloth at East and nothing about water', () => {
  const uni = r.docs.find(d => d.id === 'uni'), k = E.covers(r, uni, readHeadline(r, r.headline).claims);
  assert.deepEqual(k.ids, ['eo1', 'eo2']); assert.equal(k.touches, 0);
  assert.equal(E.covers(r, uni, readHeadline(r, 'East mill used 40% less water per metre').claims).touches, 1);
});
test('the other case, with other words', () => { assert.equal(life(s, s.headline), 'unknown wrong'); assert.equal(at(s, 1, 'Swiftlane emissions per parcel fell 21%').verdict, 'partial'); assert.match(E.strongest(s, 1).text, /21.4% less CO2 per parcel, but 10% more CO2 in total/); });
test('agrees with a separate brute-force judge on 3,000 random cases', () => { const x = run(3000); assert.deepEqual(x.differ.slice(0, 2), []); assert.equal(x.badPrints.ours, 0); });
test('an open list of places never supports a claim about the whole company', () => { const c = { ...r, open: true }; assert.equal(at(c, 2, 'Riverloom used 5% less water').verdict, 'unknown'); assert.match(E.strongest(c, 2).text, /East mill/); });
test('a first reading of zero gives no percentage', () => { const c = { ...r, readings: r.readings.map(x => x.id === 'eu1' ? { ...x, value: 0 } : x) }; assert.equal(at(c, 0, 'East mill used 20% more water').verdict, 'unknown'); });
