import test from 'node:test'; import assert from 'node:assert/strict';
import { cleanTrace, judge, matches, numbersIn, origins, sayInstead, setKind } from '../public/core/real.js';
import { EXAMPLES } from '../public/core/examples.js';

const S = (id, text, more) => ({ id, name: id, url: `https://${id}.example/`, from: 'link', text, ...more });
const study = S('lab', 'We measured 200 people. Coffee drinkers slept 12% less. In 2020 they slept 400 minutes and in 2021 they slept 300 minutes.'), a = S('a', 'Coffee drinkers sleep 12% less, the Lab said on Monday.'), b = S('b', 'Coffee ruins sleep by 40%, according to A.'), claim = 'Coffee makes you sleep 12% less';
const E = (part, source, stance, quote, more) => ({ part, source, stance, quote, ...more });
const run = (headline, sources, out) => { const f = cleanTrace(headline, sources, out); return { f, j: judge(f) }; };
const base = { parts: [{ quote: claim, number: 12 }], sources: [{ id: 'lab', kind: 'original' }, { id: 'a', kind: 'story', based_on: { id: 'lab', quote: 'the Lab said' } }, { id: 'b', kind: 'story', based_on: { id: 'a', quote: 'according to A' } }] };

test('numbers are found in digits and in words', () => {
  for (const [t, n] of [['fell 1,200 litres', 1200], ['eight seconds', 8], ['twenty-five', 25], ['3.5 million', 3.5e6], ['halved', 50], ['18%', 18]]) assert.ok(numbersIn(t).includes(n), t);
  assert.ok(matches(18, 'exact', 18.2)); assert.ok(!matches(18, 'exact', 18.6)); assert.ok(matches(18.5, 'exact', 18.5)); assert.ok(matches(20, 'about', 18.5)); assert.ok(!matches(20, 'over', 20)); assert.ok(matches(20, 'min', 20)); assert.ok(matches(20, 'under', 19));
});
test('only an original makes a claim backed', () => {
  const back = [E(0, 'lab', 'supports', 'Coffee drinkers slept 12% less', { number: 12 })], tell = [E(0, 'a', 'supports', 'Coffee drinkers sleep 12% less', { number: 12 })];
  assert.equal(run(claim, [study, a], { ...base, evidence: back }).j.overall, 'backed'); assert.equal(run(claim, [study, a], { ...base, evidence: tell }).j.overall, 'repeated'); assert.equal(run(claim, [study, a], base).j.overall, 'none');
  assert.equal(run(claim, [study], { ...base, evidence: [...back, E(0, 'lab', 'contradicts', 'We measured 200 people.')] }).j.overall, 'split');
});
test('code does the comparing, whatever the AI calls it', () => {
  const r = run('Coffee ruins sleep by 40%', [study], { parts: [{ quote: 'Coffee ruins sleep by 40%', number: 40 }], sources: base.sources, evidence: [E(0, 'lab', 'supports', 'Coffee drinkers slept 12% less', { number: 12 })] });
  assert.equal(r.j.overall, 'against'); assert.match(r.j.parts[0].proof[0].note, /40\. This says 12/);
  const sum = { before: 400, after: 300 }, q = 'In 2020 they slept 400 minutes and in 2021 they slept 300 minutes.', go = n => run(`Sleep fell ${n}%`, [study], { parts: [{ quote: `Sleep fell ${n}%`, number: n }], sources: base.sources, evidence: [E(0, 'lab', 'supports', q, sum)] }).j.overall;
  assert.equal(go(25), 'backed'); assert.equal(go(33), 'against');
  assert.equal(run(claim, [study], { ...base, evidence: [E(0, 'lab', 'supports', 'We measured 200 people.')] }).j.overall, 'none'); // backs the words, gives no figure
});
test('invented quotes, numbers and sources are thrown out', () => {
  const { f, j } = run(claim, [study, a], { ...base, evidence: [E(0, 'lab', 'supports', 'Coffee drinkers slept 12% less than everyone'), E(0, 'zzz', 'supports', 'Coffee drinkers slept 12% less'), E(7, 'lab', 'supports', 'Coffee drinkers slept 12% less'), E(0, 'lab', 'proves', 'Coffee drinkers slept 12% less')], trail: [{ from: 'Lab', to: 'Nobody', source: 'a', quote: 'not there' }] });
  assert.equal(j.overall, 'none'); assert.equal(f.dropped, 4); assert.equal(f.trail.length, 0);
  for (const junk of [null, 7, {}, { parts: 'x', evidence: [null, 3], sources: [null] }]) assert.equal(run(claim, [study], junk).j.overall, 'none');
});
test('a story that names its source cannot pass as the original', () => {
  const { f } = run(claim, [a], { ...base, sources: [{ id: 'a', kind: 'original', based_on: { name: 'Lab', quote: 'the Lab said' } }], evidence: [E(0, 'a', 'supports', 'Coffee drinkers sleep 12% less')] }); assert.equal(f.sources[0].kind, 'story'); assert.equal(judge(f).overall, 'repeated'); assert.equal(judge(f).missing[0].name, 'Lab');
});
test('copies lead back to one starting point, and loops end', () => {
  assert.equal(run(claim, [study, a, b], base).j.roots.length, 1);
  const loop = { sources: [S('a', 'says b'), S('b', 'says a')].map(s => ({ ...s, kind: 'story', link: { to: s.id === 'a' ? 'b' : 'a', quote: 'says' } })), trail: [] }; assert.ok(origins(loop).roots.length >= 1);
  const far = { sources: [{ id: 'a', name: 'a', kind: 'story', link: { to: 'X', quote: '' } }], trail: [{ from: 'X', to: 'Y' }, { from: 'Y', to: 'X' }] }; assert.equal(origins(far).roots[0].name, 'Y');
});
test('a withdrawn original no longer counts', () => {
  const fix = S('fix', 'Correction: our sleep figure of 12% was wrong and is withdrawn.'), r = run(claim, [study, fix], { ...base, sources: [{ id: 'lab', kind: 'original', replaced_by: { id: 'fix', quote: 'our sleep figure of 12% was wrong' } }, { id: 'fix', kind: 'original' }], evidence: [E(0, 'lab', 'supports', 'Coffee drinkers slept 12% less')] }); assert.equal(r.j.overall, 'none');
});
test('figures the AI skipped are shown as unchecked', () => { const r = run('Sleep fell 12% for 3 million people', [study], { ...base, parts: [{ quote: 'Sleep fell 12%', number: 12 }], evidence: [E(0, 'lab', 'supports', 'Coffee drinkers slept 12% less')] }); assert.ok(r.j.parts.some(p => p.skipped && p.quote === '3 million')); assert.notEqual(r.j.overall, 'backed'); });
test('suggested lines keep to the original words and numbers', () => {
  const lines = ['Coffee drinkers slept 12% less, says the lab.', 'Coffee drinkers slept 13% less, says the lab.', 'Coffee drinkers slept 12% less because caffeine poisons brains.'], { f } = run(claim, [study], { ...base, evidence: [E(0, 'lab', 'supports', 'Coffee drinkers slept 12% less')], lines });
  assert.deepEqual(f.lines, [lines[0]]); assert.equal(run(claim, [a], { ...base, evidence: [E(0, 'a', 'supports', 'Coffee drinkers sleep 12% less')], lines }).f.lines.length, 0);
});
test('pasted text is never presented as a checked page', () => { const r = run(claim, [{ ...study, url: null, from: 'paste' }], { ...base, evidence: [E(0, 'lab', 'supports', 'Coffee drinkers slept 12% less')] }); assert.equal(r.j.parts[0].pasted, true); });
test('a reader can correct a source, and it shows', () => { const { f } = run(claim, [study], { ...base, evidence: [E(0, 'lab', 'supports', 'Coffee drinkers slept 12% less')] }), g = setKind(f, 'lab', 'story'); assert.equal(judge(g).overall, 'repeated'); assert.equal(g.sources[0].byReader, true); assert.equal(setKind(f, 'lab', 'king'), f); });
test('the two real examples', () => {
  const [x, y] = [EXAMPLES.bacon.file, EXAMPLES.goldfish.file]; assert.equal(x.dropped + y.dropped, 0); assert.deepEqual(judge(x).parts.map(p => p.verdict), ['narrow', 'against']); assert.equal(sayInstead(x).ai, true);
  assert.deepEqual(judge(y).parts.map(p => p.verdict), ['doubt', 'repeated']); assert.equal(judge(y).roots.length, 1); assert.match(sayInstead(y).text, /^4 stories take this from Microsoft, which took it from Statistic Brain/);
});
test('a second reader must agree, and a contradiction needs both', () => {
  const q = 'Coffee drinkers slept 12% less', go = (stance, relation) => run(claim, [study], { ...base, evidence: [E(0, 'lab', stance, q, { number: 12 })], answers: [{ n: 0, relation }] }).j.overall;
  assert.equal(go('supports', 'same'), 'backed'); assert.equal(go('supports', 'narrower'), 'narrow'); assert.equal(go('narrower', 'same'), 'narrow'); assert.equal(go('contradicts', 'other'), 'none'); assert.equal(go('contradicts', 'narrower'), 'none'); assert.equal(go('contradicts', 'opposite'), 'against'); assert.equal(go('supports', 'opposite'), 'none'); assert.equal(go('supports', 'rubbish'), 'none');
});
test('a page is named after its publisher only if that shows', () => { const name = (p, s = {}) => run(claim, [{ ...study, url: 'https://www.time.com/x', name: 'time.com', ...s }], { ...base, sources: [{ id: 'lab', publisher: p }] }).f.sources[0].name; assert.equal(name('TIME'), 'TIME'); assert.equal(name('BBC'), 'time.com'); assert.equal(name('BBC', { url: null, name: 'Me' }), 'Me'); });
// Everyday facts: reports from several sites, with or without someone who would know.
const news = (n, text, url) => S(`n${n}`, text, { url: url || `https://paper${n}.com/x` }), died = 'Sam Star has died, his manager told us.';
const event = (sources, kinds, stances, type = 'event') => run('Sam Star is dead', sources, { parts: [{ quote: 'Sam Star is dead', type }], sources: sources.map((s, i) => ({ id: s.id, kind: 'story', ...kinds[i] })), evidence: sources.map((s, i) => E(0, s.id, stances[i] || 'supports', s.text.slice(0, 18))) });
const boss = { based_on: { name: 'his manager', knows: true, quote: 'his manager told us' } };
test('a true, well-known event is confirmed by people who would know', () => {
  const three = [1, 2, 3].map(n => news(n, died)); assert.equal(event(three, [boss, {}, {}], []).j.overall, 'confirmed'); assert.equal(event(three, [boss, {}, {}], [], 'fact').j.overall, 'confirmed');
  assert.equal(event([...three.slice(1), news(4, died, 'https://en.wikipedia.org/wiki/Sam_Star')], [], []).j.overall, 'confirmed'); assert.match(sayInstead(event(three, [boss, {}, {}], []).f).text, /^n1, crediting his manager: “Sam Star has died/);
  assert.equal(event(three, [boss, {}, {}], [], 'measure').j.overall, 'credited'); // a figure still needs its original
});
test('copies, one site and pasted text do not confirm a rumour', () => {
  const r = 'Sam Star has died, a viral post says.', post = { based_on: { name: 'a viral post', knows: false, quote: 'a viral post says' } };
  assert.equal(event([1, 2, 3, 4, 5].map(n => news(n, r)), Array(5).fill(post), []).j.overall, 'repeated'); assert.equal(event([1, 2, 3].map(n => news(n, died, 'https://one.com/' + n)), [boss, boss, boss], []).j.overall, 'repeated');
  assert.equal(event([1, 2, 3].map(n => ({ ...news(n, died), url: null, from: 'paste' })), [boss, boss, boss], []).j.overall, 'repeated');
});
test('a rumour that was checked looks false, and a real dispute stays open', () => {
  const no = n => news(n, 'Sam Star is alive, his manager told us.'), yes = n => news(n, 'Sam Star has died, a viral post says.'), check = { kind: 'check' };
  assert.equal(event([no(1)], [check], ['contradicts']).j.overall, 'denied'); assert.equal(event([yes(1), yes(2), no(3), no(4)], [{}, {}, check, boss], ['supports', 'supports', 'contradicts', 'contradicts']).j.overall, 'denied'); assert.match(sayInstead(event([no(1)], [check], ['contradicts']).f).text, /^This looks false/);
  assert.equal(event([1, 2, 3].map(n => news(n, died)).concat(no(4)), [boss, {}, {}, check], ['supports', 'supports', 'supports', 'contradicts']).j.overall, 'doubt');
});
test('rounding is not a missing limit', () => { const s = S('a', 'We collected the data. Prices rose to 15.15% in May.'), go = missing => run('Prices rose to 15% in May', [s], { parts: [{ quote: 'Prices rose to 15% in May', number: 15 }], sources: [{ id: 'a', kind: 'original' }], evidence: [E(0, 'a', 'narrower', 'Prices rose to 15.15% in May', { number: 15.15, missing })] }).j.overall; assert.equal(go('The claim rounds 15.15% to 15%.'), 'backed'); assert.equal(go('Only for food.'), 'narrow'); });
test('a near miss by one report is a slip, and a real difference is not', () => {
  const by = { based_on: { name: 'the Office', knows: true, quote: 'the Office said' } }, go = (odd, n = 3, who = by) => { const s = Array.from({ length: n }, (_, i) => news(i, 'Prices rose to 15.15% in May, the Office said.')).concat(news(9, `Prices rose to ${odd}% in May, the Office said.`)); return run('Prices rose to 15% in May', s, { parts: [{ quote: 'Prices rose to 15% in May', number: 15, type: 'measure' }], sources: s.map((x, i) => ({ id: x.id, kind: 'story', ...(i === n ? who : by) })), evidence: s.map((x, i) => E(0, x.id, i ? 'supports' : 'narrower', `Prices rose to ${i === n ? odd : 15.15}% in May`, { number: i === n ? odd : 15.15, missing: 'The rate was 15.15% instead of 15%.' })) }).j.overall; };
  assert.equal(go(15.5), 'credited'); assert.equal(go(12), 'doubt'); assert.equal(go(15.5, 2), 'doubt'); assert.equal(go(15.5, 3, {}), 'doubt');
});
test('one weak line does not make an event disputed', () => { assert.equal(event([news(1, 'Sam Star was not seen dead or alive.')], [{}], ['contradicts']).j.overall, 'none'); });
test('a page about something else is not a limit on the claim', () => {
  const go = missing => event([news(1, 'Sam Star joins a new show, his manager told us.')], [boss], ['narrower']).f && run('Sam Star is dead', [news(1, 'Sam Star joins a new show, his manager told us.')], { parts: [{ quote: 'Sam Star is dead', type: 'event' }], sources: [{ id: 'n1', kind: 'story' }], evidence: [E(0, 'n1', 'narrower', 'Sam Star joins a new show', { missing })] }).j.overall;
  assert.equal(go('It does not say Sam Star is dead.'), 'none'); assert.equal(go('It only discusses a new show.'), 'none'); assert.equal(go('Only in the first season.'), 'narrow');
});
test('a news page is not the original just because its headline matches', () => {
  const h = 'Humans have a shorter attention span than a goldfish', go = (text, more = {}, others = [], name) => run(h, [S('time', text, more), ...others.map(o => o.s)], { parts: [{ quote: h, type: 'measure' }], sources: [{ id: 'time', kind: 'original', ...(name && { publisher: name }) }, ...others.map(o => o.a)], evidence: [E(0, 'time', 'supports', 'a shorter attention span than a goldfish')] }).f.sources[0].kind, t = 'People have a shorter attention span than a goldfish';
  assert.equal(go(`${t}, a new study from Microsoft says. “We surveyed 2,000 people,” it reads.`), 'story');
  assert.equal(go(`We surveyed 2,000 people. ${t}.`), 'original'); assert.equal(go(`${t}.`, { url: 'https://stats.gov.uk/x' }), 'original'); assert.equal(go(`Acme researchers measured it. ${t}.`, { name: 'Acme' }, [], 'Acme'), 'original');
  const credit = { s: S('b', 'Goldfish win, according to time.'), a: { id: 'b', kind: 'story', based_on: { id: 'time', quote: 'according to time' } } }; assert.equal(go(`${t}.`, {}, [credit]), 'original');
});
test('an amount that fell is not read as a percentage, and a body that copied is not the source', () => {
  const h = 'Attention is now 8 seconds', text = 'Attention fell from 12 seconds to 8 seconds, a study by Big Firm found. Big Firm took it from Small Site.', s = [1, 2].map(n => news(n, text)), go = trail => run(h, s, { parts: [{ quote: h, number: 8, type: 'measure' }], sources: s.map(x => ({ id: x.id, kind: 'story', based_on: { name: 'Big Firm', knows: true, quote: 'a study by Big Firm' } })), trail, evidence: s.map(x => E(0, x.id, 'supports', 'Attention fell from 12 seconds to 8 seconds', { before: 12, after: 8 })) }).j;
  assert.equal(go([]).overall, 'credited'); assert.equal(go([]).parts[0].proof[0].number, 8); assert.equal(go([{ from: 'Big Firm', to: 'Small Site', source: 'n1', quote: 'Big Firm took it from Small Site' }]).overall, 'repeated');
});
