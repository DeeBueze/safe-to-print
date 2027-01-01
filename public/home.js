import { EXAMPLES } from './core/examples.js';
import { judge, sayInstead, setKind } from './core/real.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, x => `&#${x.charCodeAt(0)};`);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, wait = ms => new Promise(r => setTimeout(r, calm ? 0 : ms));
const plural = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const OK = 'm5 13 4 4L19 7', NO = 'm6 6 12 12M18 6 6 18', HM = 'M12 5v9m0 5v.1', ASK = 'M8 9a4 4 0 1 1 5 4q-1 .5-1 2m0 4v.1';
// For each verdict: the stamp, a sentence for the whole claim, and a short line for one part.
const SAY = {
  against: ['Not what the original says', NO, 'At least one part goes against the original source.', 'The original source disagrees'],
  split: ['The originals disagree', HM, 'Two original sources say different things, so neither settles it.', 'Original sources disagree'],
  narrow: ['Leaves out something important', HM, 'There is something real behind this, but the claim stretches it.', 'Holds only with the missing part'],
  doubt: ['Disputed, and not shown', ASK, 'Reports disagree, and nobody gave us the original.', 'Another report disputes this'],
  repeated: ['Repeated, source not found', ASK, 'It may still be right. We could not find who first showed it.', 'Repeated, but no original seen'],
  none: ['Not enough to tell', ASK, 'It may still be right. These pages do not settle it.', 'Nothing here settles this'],
  denied: ['Looks false', NO, 'People who checked it, or who would know, say it is not so.', 'Those who would know say no'],
  credited: ['Reported from a good source', OK, 'Several sites credit the body that keeps this figure. We have not seen its own page.', 'Credited to someone who would know'],
  confirmed: ['Confirmed', OK, 'Separate sites report it, and people or records in a position to know back it.', 'Confirmed by those who would know'],
  backed: ['The original backs this', OK, 'The original source says what the claim says.', 'The original source backs this'],
};
const KINDS = { original: 'The original', story: 'Retells someone else', check: 'A fact check' };
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : null;
const link = (s, cls, inner) => safeUrl(s.url) ? `<a${cls ? ` class="${cls}"` : ''} href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${inner}</a>` : `<span${cls ? ` class="${cls}"` : ''}>${inner}</span>`;

let file = null, token = null, health = null, run = 0;

// ---------- showing a result ----------
function show(next, { proof = null, scroll = false } = {}) {
  file = next; token = proof; $('result').classList.remove('busy');
  const v = judge(file), by = new Map(file.sources.map(s => [s.id, s]));
  const when = file.date ? new Date(`${file.date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  $('tag').textContent = file.saved ? 'A real claim that went round the world. We saved this result, and every link is real.' : `Checked ${when}${file.by ? ` with ${file.by}` : ''}${file.shared ? '. Someone shared this result with you' : ''}.`;
  // Colour each part of the claim in place.
  const at = v.parts.map((p, i) => ({ i, p, start: file.headline.toLowerCase().indexOf(p.quote.toLowerCase()) })).filter(x => x.start >= 0).sort((a, b) => a.start - b.start); let html = '', pos = 0;
  for (const x of at) { if (x.start < pos) continue; const end = x.start + x.p.quote.length; html += `${esc(file.headline.slice(pos, x.start))}<mark class="v-${x.p.verdict}" data-i="${x.i}">${esc(file.headline.slice(x.start, end))}<sup>${x.i + 1}</sup></mark>`; pos = end; }
  $('headline').innerHTML = html + esc(file.headline.slice(pos));
  const [name, icon, line] = SAY[v.overall], pasted = v.parts.some(p => p.pasted && p.verdict !== 'none'), sum = Object.entries(v.parts.reduce((t, p) => ({ ...t, [p.verdict]: (t[p.verdict] || 0) + 1 }), {}));
  $('verdict').innerHTML = `<div class="pill v-${v.overall}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icon}"/></svg>${esc(name)}</div><p>${esc(line)}${sum.length > 1 && v.overall === 'none' ? ' Some parts do have support.' : ''}${pasted ? ' This rests on text someone pasted, which we could not compare with a real page.' : ''}</p>`;
  const say = sayInstead(file); $('instead').textContent = say.text; $('instead-by').textContent = say.ai ? file.saved ? 'We wrote this line by hand. Code checked every number and word against the original.' : 'Worded by AI. Code checked every number and word against the original.' : ''; $('said').textContent = '';
  $('parts').innerHTML = v.parts.map((p, i) => `<article class="card part v-${p.verdict}" id="p${i}"><h4>${i + 1}. “${esc(p.quote)}”</h4><p class="what">${esc(p.skipped ? 'We did not check this number' : SAY[p.verdict][3])}</p>${p.proof.slice(0, 3).map(e => { const s = by.get(e.s); return `<div class="proof"><q>${esc(e.quote)}</q>${link(s, '', esc(s.name))} <span${s.kind === 'original' ? ' class="first"' : ''}>${KINDS[s.kind].toLowerCase()}</span>${e.note ? `<i>${esc(e.note)}</i>` : ''}${e.sum ? `<i>Our sum: from ${e.sum[0].toLocaleString('en-GB')} to ${e.sum[1].toLocaleString('en-GB')} is ${Math.round(Math.abs(e.sum[1] - e.sum[0]) / e.sum[0] * 1000) / 10}%.</i>` : ''}</div>`; }).join('')}</article>`).join('');
  const needs = v.missing.map(m => `<li><span><b>${esc(m.name)}</b>. ${m.via ? `${esc(m.via)} is said to have taken it from here.` : `${plural(m.stories, 'source')} ${m.stories === 1 ? 'points' : 'point'} to it.`}</span><a class="button" target="_blank" rel="noopener noreferrer" href="https://www.google.com/search?q=${encodeURIComponent(`${m.name} ${file.headline}`)}">Look for it</a></li>`);
  $('missing').hidden = !needs.length; $('missing').innerHTML = `<h3>${v.overall === 'credited' ? 'See it for yourself' : 'What nobody has shown us'}</h3><ul>${needs.join('')}</ul>`;
  $('rows').innerHTML = `<p class="small">If we got one wrong, change it. The result updates, and says a reader changed it.</p>${file.sources.map(s => `<div class="item"><div>${link(s, '', `<b>${esc(s.name)}</b>`)}<small>${s.old ? `Replaced by ${esc(by.get(s.old.by).name)}: “${esc(s.old.quote)}”` : s.link ? `Points to ${esc(by.get(s.link.to)?.name || s.link.to)}: “${esc(s.link.quote)}”` : s.kind === 'original' ? 'Speaks for itself' : 'Does not say where it got this'}${s.from === 'paste' ? '. Pasted text, not checked against a page' : s.from === 'search' ? '. We found this one' : ''}${s.byReader ? '. Changed by a reader' : ''}</small></div><select data-id="${esc(s.id)}" aria-label="What ${esc(s.name)} is">${Object.entries(KINDS).map(([k, t]) => `<option value="${k}"${k === s.kind ? ' selected' : ''}>${t}</option>`).join('')}</select></div>`).join('')}${file.dropped ? `<p class="small">Code threw out ${plural(file.dropped, 'thing')} the AI said, because the words were not in the sources.</p>` : ''}${file.unsure ? `<p class="small">We left out ${plural(file.unsure, 'quote')} because a second reading did not agree on what ${file.unsure === 1 ? 'it means' : 'they mean'}.</p>` : ''}`;
  drawMap(v); if (scroll) $('result').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
}

// Originals that no report leads to are proof, but not where the story started.
const startsOf = v => v.roots.filter(r => !r.silent && r.from.some(x => x !== r.id)).length;
// Stories on the left, where they started on the right.
async function drawMap(v = judge(file)) {
  const mine = ++run, by = new Map(file.sources.map(s => [s.id, s])), solo = new Set(v.roots.filter(r => r.given).map(r => r.id)), left = file.sources.filter(s => !solo.has(s.id)), silent = v.roots.filter(r => r.silent), roots = v.roots.filter(r => !r.silent), n = left.length, starts = startsOf(v);
  $('count').innerHTML = !n ? `${plural(roots.length, 'original source')}` : `${plural(n, 'report')}, <em>${starts ? plural(starts, 'starting point') : 'no source shown'}</em>`;
  $('from').innerHTML = left.map(s => link(s, 'node', `${esc(s.name)}<small>${esc(s.from === 'paste' ? 'pasted text' : host(s.url))}</small>`)).join('') || '<p class="small">No retellings. You went straight to the original.</p>';
  $('roots').innerHTML = [...roots.map(r => `<div class="node root${r.given || r.knows ? '' : ' gone'}" data-root="${esc(r.id)}">${(c => c > 1 ? `<b>${c}×</b>` : '')(r.from.filter(x => x !== r.id).length)}${esc(r.name)}<small>${r.given ? 'The original' : r.knows ? 'Would know first-hand' : r.via ? `through ${esc(r.via)}. Not shown` : 'Named, but not shown'}</small></div>`), ...(silent.length ? [`<div class="node root gone" data-root="?">${silent.length > 1 ? `<b>${silent.length}×</b>` : ''}No source given<small>They do not say who told them</small></div>`] : [])].join('');
  const svg = $('wires').querySelector('svg'); svg.innerHTML = '<defs><linearGradient id="flow" gradientUnits="userSpaceOnUse" x1="0" x2="700"><stop stop-color="#ff4d0d"/><stop offset="1" stop-color="#ffb648"/></linearGradient></defs>';
  await Promise.all([wait(350), document.fonts.ready]); if (mine !== run) return;
  const box = $('wires').getBoundingClientRect(), cards = [...$('from').children], gone = new Set(silent.map(r => r.id)), lit = r => $('roots').querySelector(`[data-root="${CSS.escape(r)}"]`);
  // Measure everything first: the page may scroll while the lines are drawn.
  const lines = left.map((s, i) => {
    const r = lit(gone.has(v.route[s.id]) ? '?' : v.route[s.id]), a = cards[i].getBoundingClientRect(), row = $('roots').getBoundingClientRect(), x1 = a.right - box.left + 3, y1 = a.top - box.top + a.height / 2, x2 = row.left - box.left - 4, mid = (x1 + x2) / 2;
    const y2 = row.top - box.top + [...$('roots').children].slice(0, [...$('roots').children].indexOf(r)).reduce((t, k) => t + k.offsetHeight + 10, 0) + r.offsetHeight / 2;
    return { r, card: cards[i], d: `M${x1} ${y1} C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}` };
  });
  for (const { r, card, d } of lines) {
    svg.insertAdjacentHTML('beforeend', `<path pathLength="1" d="${d}"/>${calm ? '' : `<circle r="3.5" opacity="0"><animateMotion dur="2.6s" begin="indefinite" repeatCount="indefinite" path="${d}"/></circle>`}`);
    const p = [...svg.querySelectorAll('path')].at(-1), dot = calm ? null : [...svg.querySelectorAll('circle')].at(-1); void p.getBoundingClientRect(); p.classList.add('on'); card.classList.add('lit');
    await wait(260); if (mine !== run) return; r.classList.add('on'); dot?.setAttribute('opacity', '1'); dot?.firstChild.beginElement?.();
  }
  await wait(200); if (mine !== run) return; $('roots').querySelectorAll('.root').forEach(r => r.classList.add('on'));
}

// ---------- asking ----------
const rows = () => [...$('sources').children];
function addSource(kind, a = '', b = '') {
  if (rows().length >= 6) return; const d = document.createElement('div'); d.className = 'src'; d.dataset.kind = kind;
  d.innerHTML = `${kind === 'link' ? `<input type="url" inputmode="url" aria-label="Link to a page" placeholder="https://" value="${esc(a)}" maxlength="1000">` : `<div class="two"><input aria-label="Who published it" placeholder="Who published it?" maxlength="60" value="${esc(a)}"><textarea aria-label="Its text" placeholder="Paste the text" maxlength="6000">${esc(b)}</textarea></div>`}<button type="button" aria-label="Remove">×</button>`;
  d.querySelector('button').onclick = () => { d.remove(); hint(); }; $('sources').append(d); d.querySelector('input').focus(); hint();
}
const hint = () => { $('hint').textContent = rows().length ? '' : health?.search ? 'No links? We will look for them.' : 'Add the pages you saw it on.'; };
async function check(e) {
  e.preventDefault(); const claim = $('claim').value.trim(), sources = rows().map(d => { const i = d.querySelector('input').value.trim(), t = d.querySelector('textarea')?.value.trim(); return d.dataset.kind === 'link' ? { url: i } : { name: i, text: t }; }).filter(s => s.url || s.text);
  $('note').textContent = ''; if (!claim) { $('note').textContent = 'Paste a headline, a claim or a link first.'; $('claim').focus(); return; }
  if (!health?.live) { $('note').textContent = health ? 'Live AI is resting right now. The real examples below still work.' : 'This preview cannot check new claims yet. Try the real examples below.'; return; }
  const mine = ++run; $('go').disabled = true; $('go').textContent = 'Checking…'; pick(null);
  $('tag').textContent = ''; $('result').classList.add('busy'); $('headline').textContent = /^https?:\S+$/.test(claim) ? 'Reading the page' : claim; $('verdict').innerHTML = '<p id="doing">Starting…</p><div class="scan"></div><div class="load"></div>'; $('result').scrollIntoView();
  try {
    const res = await fetch('api/check', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ claim, sources }) });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'The server did not answer.');
    const read = res.body.pipeThrough(new TextDecoderStream()).getReader(); let rest = '', done = null;
    for (;;) { const { value, done: end } = await read.read(); rest += value || ''; const lines = rest.split('\n'); rest = lines.pop();
      for (const l of lines) { if (!l) continue; const m = JSON.parse(l); if (m.error) throw new Error(m.error); if (m.file) done = m; else if (mine === run) progress(m); } if (end) break; }
    if (!done) throw new Error('The check stopped half way. Please try again.');
    if (mine === run) { show(done.file, { proof: done.token }); $('result').focus({ preventScroll: true }); if (done.skipped?.length) $('note').textContent = `Could not read: ${done.skipped.join('. ')}`; }
  } catch (err) { if (mine === run) { $('note').textContent = err instanceof TypeError ? 'The connection dropped. Please try again.' : err.message; example('bacon'); $('claim').value = claim; scrollTo({ top: 0, behavior: 'smooth' }); } }
  $('go').disabled = false; $('go').textContent = 'Check it';
}
function progress(m) {
  if (m.doing) $('doing').textContent = m.doing; if (m.headline) $('headline').textContent = m.headline;
  if (m.name) document.querySelector('.load').insertAdjacentHTML('beforeend', `<span class="${m.failed ? 'bad' : ''}">${esc(m.name)}${m.failed ? ', could not read' : ''}</span>`);
}
const pick = k => $('chips').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k));
function example(k, scroll) { pick(k); show(EXAMPLES[k].file, { scroll }); }

// ---------- sharing ----------
const shareUrl = () => file.saved ? `${location.origin}${location.pathname}#example=${Object.keys(EXAMPLES).find(k => EXAMPLES[k].file.headline === file.headline)}` : token ? `${location.origin}${location.pathname}#r=${token}` : null;
const words = () => `“${file.headline}”\n\n${SAY[judge(file).overall][0]}.\nSay this instead: ${sayInstead(file).text}`;
async function copy(text, done) { try { await navigator.clipboard.writeText(text); $('said').textContent = done; } catch { $('said').textContent = 'Your browser did not allow copying.'; } }
$('copy').onclick = () => copy(sayInstead(file).text, 'Copied.');
$('share').onclick = async () => {
  const url = shareUrl(); if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: 'Safe to Print', text: words(), ...(url && { url }) }); } catch { /* closed */ } return; }
  copy(`${words()}${url ? `\n\n${url}` : ''}`, 'Copied with its link. Paste it anywhere.');
};
function wrap(g, text, width) { const out = []; let line = ''; for (const w of text.split(' ')) { if (g.measureText(`${line} ${w}`).width > width && line) { out.push(line); line = w; } else line = line ? `${line} ${w}` : w; } return [...out, line]; }
async function picture() {
  await document.fonts.ready; const k = document.createElement('canvas'), g = k.getContext('2d'), v = judge(file), W = k.width = 1080, H = k.height = 1350, P = 80;
  g.fillStyle = '#080706'; g.fillRect(0, 0, W, H); const glow = g.createRadialGradient(W / 2, -60, 40, W / 2, -60, 820); glow.addColorStop(0, '#ff6a1ab0'); glow.addColorStop(1, '#ff4d0d00'); g.fillStyle = glow; g.fillRect(0, 0, W, H);
  const put = (t, size, color, y, { bold = true, width = W - 2 * P, max = 6, x = P } = {}) => { do { g.font = `${bold ? 700 : 400} ${size}px Sansation`; size -= 3; } while (wrap(g, t, width).length > max && size > 22); g.fillStyle = color; for (const l of wrap(g, t, width)) { g.fillText(l, x, y += size * 1.24); } return y; };
  let y = put('The claim', 32, '#d8c8ba', 70, { bold: false }); y = put(`“${file.headline}”`, 66, '#fff6ee', y + 12, { max: 4 });
  const tone = { against: '#ff6f6f', denied: '#ff6f6f', backed: '#4bd6a0', confirmed: '#4bd6a0', credited: '#4bd6a0' }[v.overall] || '#ffc24d'; y = put(SAY[v.overall][0], 50, tone, y + 40, { max: 2 });
  const reports = file.sources.filter(s => !v.roots.some(r => r.given && r.id === s.id)).length, roots = startsOf(v); y = put(`${plural(reports, 'report')}. ${roots ? plural(roots, 'starting point') : 'No source shown'}.`, 36, '#d8c8ba', y + 8, { bold: false });
  const top = Math.max(y + 50, 720), grad = g.createLinearGradient(0, top, W, H); grad.addColorStop(0, '#ff5a12'); grad.addColorStop(1, '#ffb648'); g.fillStyle = grad; g.beginPath(); g.roundRect(P - 30, top, W - 2 * P + 60, H - top - 130, 44); g.fill();
  const yy = put('Say this instead', 30, '#3b1800', top + 34, { x: P + 10 }); put(sayInstead(file).text, 50, '#1c0b00', yy + 10, { x: P + 10, width: W - 2 * P - 20, max: Math.max(3, Math.floor((H - top - 260) / 62)) });
  put(`Safe to Print${location.protocol === 'https:' && !/claude|frame/.test(location.hostname) ? `  ·  ${location.hostname}` : ''}`, 30, '#d8c8ba', H - 88, { bold: false }); return k;
}
$('picture').onclick = async () => {
  const k = await picture(), blob = await new Promise(r => k.toBlob(r, 'image/png')), f = new File([blob], 'safe-to-print.png', { type: 'image/png' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch { /* closed */ } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); $('said').textContent = 'Saved to your downloads.';
};

// ---------- start ----------
$('ask').onsubmit = check; $('claim').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('ask').requestSubmit(); } };
$('add-link').onclick = () => addSource('link'); $('add-text').onclick = () => addSource('text'); $('replay').onclick = () => drawMap();
$('headline').onclick = e => { const m = e.target.closest('mark'); if (m) $(`p${m.dataset.i}`).scrollIntoView({ block: 'center' }); };
$('rows').onchange = async e => {
  const { id } = e.target.dataset, kind = e.target.value, was = token; show(setKind(file, id, kind)); $('list').open = true; if (file.saved) file = { ...file, saved: false, date: file.date };
  if (was) { const r = await fetch('api/amend', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: was, id, kind }) }).then(r => r.ok ? r.json() : null).catch(() => null); token = r?.token || null; }
};
$('look').onclick = () => { const v = document.documentElement.dataset.look === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.look = v; try { localStorage.setItem('look', v); } catch { /* still works */ } };
for (const [k, x] of Object.entries(EXAMPLES)) { const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k; b.textContent = x.chip; b.onclick = () => example(k, true); $('chips').append(b); }
let sizing, wide = innerWidth; addEventListener('resize', () => { if (innerWidth === wide) return; wide = innerWidth; clearTimeout(sizing); sizing = setTimeout(() => file && drawMap(), 250); });
// A shared link carries the whole result. The server checks its own signature first.
async function openHash() {
  const h = location.hash.slice(1); if (h.startsWith('example=') && EXAMPLES[h.slice(8)]) return example(h.slice(8), true);
  if (!h.startsWith('r=')) return example('bacon');
  const r = await fetch('api/open', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: h.slice(2) }) }).then(r => r.ok ? r.json() : null).catch(() => null);
  if (r?.file) { pick(null); show({ ...r.file, shared: true }, { proof: h.slice(2), scroll: true }); } else { example('bacon'); $('note').textContent = 'That shared link is broken or was changed, so we cannot show it.'; }
}
addEventListener('hashchange', openHash); openHash();
fetch('api/health').then(r => r.ok ? r.json() : null).catch(() => null).then(h => { health = h; hint(); });
