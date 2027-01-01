import test from 'node:test'; import assert from 'node:assert/strict';
import { CASES } from '../public/core/cases.js'; import { answer, cleanAsk, ruleAsk } from '../public/core/desk.js'; import { readStories } from '../public/core/reader.js';
const c = CASES.riverloom, s = CASES.swiftlane, L = readStories(c).links, fig = (x, more = {}) => ({ kind: 'figures', figures: [].concat(x).map(y => ({ measure: 'use', place: 'all', want: 'change', period: null, way: null, percent: null, says: null, ...y })), ...more });
const say = (step, q, out, k = c, links = L) => { const a = answer(k, step, cleanAsk(k, step, q, out), links); return { ...a, all: [a.lead, ...a.text, ...a.sums].join(' ') }; };
const rule = (step, q, k = c) => { const a = answer(k, step, ruleAsk(k, q), readStories(k).links); return [a.lead, ...a.text].join(' '); };

test('the same question gets a new answer as records arrive', () => {
  const q = 'Did total water go down?', p = fig({ way: 'down' });
  assert.match(say(0, q, p).all, /^Not known yet\..*West mill/); assert.match(say(1, q, p).all, /^Yes\..*20%.*20,000 to 16,000/); assert.match(say(2, q, p).all, /^Yes\..*5%.*20,000 to 19,000/);
  assert.match(say(2, q, p).all, /5,000 \+ 15,000 = 20,000 litres/);
  const lines = say(2, q, p).lines; assert.deepEqual(lines.find(l => l.doc === 'westfix').marks, ['13,000']); assert.deepEqual(lines.find(l => l.doc === 'westlog').marks, ['15,000']); assert.match(lines.find(l => l.doc === 'westlog').note, /replaced/);
});
test('a yes that misleads says the other half', () => {
  const a = say(0, 'Did East use less water per metre?', fig({ measure: 'rate', place: 'east', way: 'down' })); assert.match(a.all, /^Yes, but.*40%.*went up 20%/);
  assert.match(say(2, 'Is the 40% true?', fig({ way: 'down', percent: 40 })).all, /^No\..*5%/);
});
test('amounts, comparisons and stated amounts', () => {
  assert.match(say(2, 'How much did West use in period 2?', fig({ place: 'west', want: 'amount', period: 2 })).all, /The West mill used 13,000 litres of water in period 2/i);
  assert.match(say(0, 'How much did West use in period 2?', fig({ place: 'west', want: 'amount', period: 2 })).all, /^Not known yet.*still need/);
  assert.match(say(2, 'Which mill used more in period 2?', fig({ place: 'each', want: 'amount', period: 2 }, { rank: 'highest' })).all, /^The West mill, by 7,000 litres/);
  assert.match(say(2, 'Which mill cut the most?', fig({ place: 'each' }, { rank: 'lowest' })).all, /^The West mill\./);
  assert.match(say(0, 'Which mill used more?', fig({ place: 'each', want: 'amount' }, { rank: 'highest' })).all, /^Not known|^Not every|still need/);
  assert.match(say(2, 'Did West use 10,000 litres in period 2?', fig({ place: 'west', want: 'amount', period: 2, says: 10000 })).all, /^No\..*13,000/);
  assert.match(say(1, 'parcels?', fig({ place: 'each', measure: 'output', want: 'amount', period: 2 }, { rank: 'highest' }), s).all, /North route, by 100 parcels.*delivered 400 parcels/);
});
test('sources come from the links, with the exact line', () => {
  const a = say(0, 'Who started it?', { kind: 'sources' }); assert.match(a.all, /one place: East mill pilot.*“Press release” took.*other 4/); assert.equal(a.lines.length, 5); assert.match(a.lines[2].marks[0], /The Daily Weft reports/);
  const b = say(0, 'Where did the newsletter get it?', { kind: 'sources', story: 'letter' }); assert.match(b.all, /Industry bulletin.*Press release.*East mill pilot/);
  assert.match(answer(c, 0, { kind: 'sources', story: null }, { ...L, press: null }).lead, /Press release/); // no crash when a link is missing
});
test('words need real lines from reports that have arrived', () => {
  const w = (answer, quotes) => ({ kind: 'words', answer, quotes }), uni = [{ doc: 'uni', quote: 'verified the number of metres of cloth' }];
  assert.match(say(3, 'q', w('No. The university team checked the cloth, not the water.', uni)).lead, /checked the cloth/);
  assert.match(say(0, 'q', w('The university checked it.', uni)).lead, /do not say/); // not here yet
  assert.match(say(3, 'q', w('They proved it.', [{ doc: 'uni', quote: 'we proved the 40% figure' }])).lead, /do not say/);
  assert.match(say(3, 'q', w('The university found 37% more cloth.', uni)).lead, /closest/); // a number nobody wrote
  assert.match(say(2, 'q', w('Riverloom cut water use by 40%.', [{ doc: 'press', quote: 'Riverloom cuts water use by 40%.' }])).all, /What the records show:.*5%/);
});
test('made-up numbers, places and kinds are refused', () => {
  assert.equal(cleanAsk(c, 2, 'Did water fall?', fig({ way: 'down', percent: 12 })), null); assert.equal(cleanAsk(c, 2, 'q', fig({ place: 'mars' })), null);
  for (const bad of [null, {}, { kind: 'figures' }, { kind: 'true' }, { kind: 'figures', figures: [null] }]) assert.equal(cleanAsk(c, 2, 'q', bad), null);
  assert.match(answer(c, 2, null, L).lead, /could not/);
});
test('without AI, word rules answer the suggested questions', () => {
  assert.match(rule(2, 'Did total water go down?'), /^Yes\..*5%/); assert.match(rule(2, 'Who started the 40% claim?'), /East mill pilot/); assert.match(rule(2, 'Which mill used more water?'), /^The West mill/);
  assert.match(rule(0, 'What are we still missing?'), /West/); assert.match(rule(2, 'Is the 40% true?'), /^No\./); assert.match(rule(2, 'How much water did West use in period 2?'), /13,000/); assert.match(rule(0, 'What can we safely print?'), /40% less/);
  assert.match(rule(1, 'Did total emissions go down?', s), /^No\./); assert.match(rule(1, 'Which route delivered more parcels?', s), /North route/); assert.equal(ruleAsk(c, 'Who is the chief executive?'), null); assert.equal(ruleAsk(c, 'What is the weather?'), null);
});
test('an open question gets no yes or no', () => { assert.equal(say(2, 'How many litres did both mills save?', fig({ way: 'down' })).lead, ''); });
