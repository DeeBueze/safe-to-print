// One real claim, from start to finish: read the pages, find more if few were
// given, ask the AI once, then let public/core/real.js check its work.
import { cleanTrace, judge, toRead } from '../public/core/real.js';
import { find, canReadHard, readHard } from './find.js';
import { goodUrl, passages, readPage } from './read.js';

const MOST = 7;
const host = u => { try { const h = new URL(u).hostname.replace(/^www\./, ''); return /(^|\.)wikipedia\.org$/.test(h) ? 'Wikipedia' : h; } catch { return 'Page'; } };
const same = u => { const x = new URL(u); const h = x.hostname.replace(/^(www|m|amp)\./, ''), path = x.pathname.replace(/(\.amp|\/amp|\/)$/, ''); return `${path.length > 12 ? h.split('.')[0] : h}${path}${x.search}`; };
// The body most pages credit, if nobody has its own page here.
function missingIn(headline, list, from) { const top = judge(cleanTrace(headline, list, { sources: from?.sources, trail: from?.trail })).missing.sort((a, b) => b.stories - a.stories)[0]; return top?.name; }
const isLink = s => /^https?:\/\/\S+$/i.test(s);

// deps lets the tests stand in for the web and the AI.
export async function check({ claim, sources }, tell, { ask, label, maySearch = () => true, page = readPage, search = find, hard = canReadHard() ? readHard : null }) {
  const read = async url => { try { return await page(url); } catch (e) { if (!hard) throw e; goodUrl(url); try { return await hard(url); } catch { throw e; } } };
  const got = [], skipped = [], seen = new Set(), why = e => e.plain ? e.message : 'the page could not be read';
  const add = (p, from) => { const k = p.url && same(p.url); if (k && seen.has(k)) return false; if (k) seen.add(k); got.push({ ...p, from, name: p.name || p.site || host(p.url) }); tell({ name: got.at(-1).name }); return true; };
  // Open what a search found, a few at once, in the order the search ranked it. Pages
  // that will not open are no loss, but two of them get a second try.
  const gather = async (list, room) => {
    const per = {}, fresh = list.filter(m => { try { goodUrl(m.url); if (seen.has(same(m.url))) return false; const h = host(m.url); per[h] = (per[h] || 0) + 1; return per[h] <= 2; } catch { return false; } }).slice(0, room + 3); let spare = 2;
    const pages = await Promise.all(fresh.map(async m => { try { return m.text?.length > 200 ? m : await page(m.url); } catch { if (!hard || spare-- <= 0) return null; return hard(m.url).catch(() => null); } }));
    let n = 0; for (const p of pages) if (p && n < room && add(p, 'search')) n++;
  };
  let headline = claim;
  if (isLink(claim)) {
    tell({ doing: 'Reading the page' });
    try { const p = await read(claim); headline = (p.title || '').replace(/\s+[|–—-]\s+[^|–—]{2,40}$/, '').slice(0, 240); if (headline.length < 8) throw Object.assign(new Error('it has no headline'), { plain: true }); add({ ...p, asked: true }, 'link'); tell({ headline }); }
    catch (e) { throw Object.assign(new Error(`I could not use that link: ${why(e)}. Type the headline instead.`), { code: 422 }); }
  }
  const links = sources.filter(s => s.url);
  if (links.length) tell({ doing: 'Reading the pages you gave' });
  await Promise.all(links.map(async s => { try { add(await read(s.url), 'link'); } catch (e) { const name = host(s.url); skipped.push(`${name}, because ${why(e)}`); tell({ name, failed: true }); } }));
  for (const [i, s] of sources.filter(s => s.text).entries()) add({ name: s.name || `Pasted text ${i + 1}`, text: s.text, url: null }, 'paste');
  if (got.length < 4 && maySearch()) {
    tell({ doing: 'Looking for more reports, and the original' });
    await gather(await search(headline, 10).catch(() => []), MOST - got.length);
  }
  if (!got.length) throw Object.assign(new Error(skipped.length ? `I could not read any page. ${skipped.join('. ')}. Try pasting the text.` : 'I found no pages about this. Add a link or paste some text.'), { code: 422 });
  const listed = () => got.slice(0, MOST + 2).map((g, i) => ({ id: `s${i + 1}`, name: g.name.slice(0, 70), url: g.url || null, from: g.from, ...(g.asked && { asked: true }), ...(g.when && { date: g.when }), text: passages(g.text, headline) }));
  const pages = l => l.map(({ id, name, url, date, text }) => ({ id, name, site: url ? host(url) : 'pasted', ...(date && { date }), text })), trace = l => ask('origin', { headline, sources: pages(l) }).catch(() => null);
  tell({ doing: 'Following it back to where it started' });
  let list = listed(), from = await trace(list), again2 = null;
  // Most pages about a figure credit someone. If the AI saw no credit at all, it is
  // asked once more with the pages in another order.
  const credits = f => (f?.sources || []).filter(s => s?.based_on?.quote).length;
  if (list.length > 3 && from?.claim_type === 'measure' && !credits(from)) { const second = await trace([...list].reverse()); if (credits(second)) from = second; }
  // Everyone credits someone whose own page is not here? Go and look for that page.
  const gone = from?.claim_type === 'measure' ? missingIn(headline, list, from) : null;
  if (gone && maySearch()) {
    tell({ doing: `They credit ${gone}. Looking for its own page` }); const before = got.length;
    const more = await search(`${gone} ${headline}`, 4, true).catch(() => []);
    await gather(more, 2);
    if (got.length > before) { list = listed(); again2 = trace(list); }
  }
  tell({ doing: 'Finding the words that matter' });
  // A few pages at a time: with too many at once the AI skips some.
  const parts = (Array.isArray(from?.parts) && from.parts.length ? from.parts : [{ quote: headline }]).slice(0, 4), groups = []; for (let i = 0; i < list.length; i += 4) groups.push(list.slice(i, i + 4));
  const numbered = parts.map((p, part) => ({ part, text: p?.quote })), [later, ...bits] = await Promise.all([again2, ...groups.map(g => ask('trace', { headline, parts: numbered, sources: pages(g) }).catch(() => null))]);
  if (!bits.some(Boolean)) throw Object.assign(new Error('The AI did not answer. Please try again in a minute.'), { code: 503 });
  const all = k => bits.flatMap(b => Array.isArray(b?.[k]) ? b[k] : []), found = { parts, evidence: all('evidence'), lines: all('lines') }, pairs = toRead(list, found); from = later || from;
  if (pairs.length) tell({ doing: 'Reading every quote a second time' });
  const again = pairs.length ? await ask('second', { headline, pairs }).catch(() => null) : null;
  const file = { ...cleanTrace(headline, list, { ...found, sources: from?.sources, trail: from?.trail, answers: again?.answers }), date: new Date().toISOString().slice(0, 10), by: label() };
  // Two pages from one site need names that tell them apart.
  const names = new Map(); for (const g of file.sources) { const k = g.name.toLowerCase(); names.set(k, (names.get(k) || 0) + 1); if (names.get(k) > 1) g.name = `${g.name} (${names.get(k)})`; }
  return { file, skipped };
}
