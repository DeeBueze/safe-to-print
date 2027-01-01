// One real claim, from start to finish: read the pages, find more if few were
// given, ask the AI once, then let public/core/real.js check its work.
import { cleanTrace } from '../public/core/real.js';
import { find, canSearchWeb, readHard } from './find.js';
import { goodUrl, passages, readPage } from './read.js';

const MOST = 7;
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return 'Page'; } };
const same = u => { const x = new URL(u); return `${x.hostname.replace(/^www\.|^m\.|^amp\./, '')}${x.pathname.replace(/\/(amp)?$/, '')}${x.search}`; };
const isLink = s => /^https?:\/\/\S+$/i.test(s);

// deps lets the tests stand in for the web and the AI.
export async function check({ claim, sources }, tell, { ask, label, maySearch = () => true, page = readPage, search = find, hard = canSearchWeb() ? readHard : null }) {
  const read = async url => { try { return await page(url); } catch (e) { if (!hard) throw e; goodUrl(url); try { return await hard(url); } catch { throw e; } } };
  const got = [], skipped = [], seen = new Set(), why = e => e.plain ? e.message : 'the page could not be read';
  const add = (p, from) => { const k = p.url && same(p.url); if (k && seen.has(k)) return false; if (k) seen.add(k); got.push({ ...p, from, name: p.name || p.site || host(p.url) }); tell({ name: got.at(-1).name }); return true; };
  let headline = claim;
  if (isLink(claim)) {
    tell({ doing: 'Reading the page' });
    try { const p = await read(claim); headline = (p.title || '').replace(/\s+[|–—-]\s+[^|–—]{2,40}$/, '').slice(0, 240); if (headline.length < 8) throw Object.assign(new Error('it has no headline'), { plain: true }); add(p, 'link'); tell({ headline }); }
    catch (e) { throw Object.assign(new Error(`I could not use that link: ${why(e)}. Type the headline instead.`), { code: 422 }); }
  }
  const links = sources.filter(s => s.url);
  if (links.length) tell({ doing: 'Reading the pages you gave' });
  await Promise.all(links.map(async s => { try { add(await read(s.url), 'link'); } catch (e) { const name = host(s.url); skipped.push(`${name}, because ${why(e)}`); tell({ name, failed: true }); } }));
  for (const [i, s] of sources.filter(s => s.text).entries()) add({ name: s.name || `Pasted text ${i + 1}`, text: s.text, url: null }, 'paste');
  if (got.length < 4 && maySearch()) {
    tell({ doing: 'Looking for more reports, and the original' });
    const more = await search(headline, MOST - got.length).catch(() => []);
    await Promise.all(more.slice(0, MOST - got.length).map(async m => { try { goodUrl(m.url); if (seen.has(same(m.url))) return; add(m.text?.length > 200 ? m : await read(m.url), 'search'); } catch { /* a page we found ourselves and cannot open is no loss */ } }));
  }
  if (!got.length) throw Object.assign(new Error(skipped.length ? `I could not read any page. ${skipped.join('. ')}. Try pasting the text.` : 'I found no pages about this. Add a link or paste some text.'), { code: 422 });
  // Two pages from one site need names that tell them apart.
  const names = new Map(); for (const g of got) { const k = g.name.toLowerCase(); names.set(k, (names.get(k) || 0) + 1); if (names.get(k) > 1) g.name = `${g.name} (${names.get(k)})`; }
  const list = got.slice(0, MOST).map((g, i) => ({ id: `s${i + 1}`, name: g.name.slice(0, 70), url: g.url || null, from: g.from, ...(g.when && { date: g.when }), text: passages(g.text, headline) }));
  tell({ doing: 'Following it back to where it started' });
  const out = await ask('trace', { headline, sources: list.map(({ id, name, url, date, text }) => ({ id, name, site: url ? host(url) : 'pasted', ...(date && { date }), text })) });
  const file = { ...cleanTrace(headline, list, out), date: new Date().toISOString().slice(0, 10), by: label() };
  return { file, skipped };
}
