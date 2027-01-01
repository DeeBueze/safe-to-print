// Looks for pages about a claim. It asks the best search it has a key for, and if
// that one is out of credit or down, the next. The last resort needs no key: it
// finds the Wikipedia article and follows its references, and asks GDELT for
// recent news. Only addresses come back. Reading them is a separate, free step.
const env = k => (process.env[k] || '').trim().replace(/^(["'])(.*)\1$/, '$2');
const post = (url, key, body, ms) => fetch(url, { method: 'POST', signal: AbortSignal.timeout(ms), headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify(body) });
const NO_PROOF = ['youtube.com', 'facebook.com', 'instagram.com', 'tiktok.com', 'x.com', 'pinterest.com', 'reddit.com', 'quora.com'];
const ENGINES = [
  { name: 'Firecrawl', key: 'FIRECRAWL_API_KEY', ask: (k, q, n) => post('https://api.firecrawl.dev/v2/search', k, { query: q, limit: n, sources: [{ type: 'web' }], excludeDomains: NO_PROOF, timeout: 9000 }, 10000), list: d => d?.data?.web },
  { name: 'Tavily', key: 'TAVILY_API_KEY', ask: (k, q, n) => post('https://api.tavily.com/search', k, { query: q, max_results: n, search_depth: 'basic', exclude_domains: NO_PROOF }, 10000), list: d => d?.results },
].map(e => ({ ...e, tired: 0, problem: '' }));
const ready = () => ENGINES.filter(e => env(e.key) && Date.now() > e.tired);
export const searchState = () => `${ready()[0]?.name || 'Wikipedia and recent news only'}${ENGINES.filter(e => e.problem).map(e => `. ${e.name} ${e.problem}`).join('')}`;

// A page that refuses our own reader can be opened through Firecrawl, if it has credit.
const plain = s => String(s || '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`#>|\\]+/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
export const canReadHard = () => ready()[0]?.name === 'Firecrawl';
export async function readHard(url) {
  const r = await post('https://api.firecrawl.dev/v2/scrape', env('FIRECRAWL_API_KEY'), { url, formats: [{ type: 'markdown' }], onlyMainContent: true, timeout: 10000 }, 12000); if (!r.ok) throw new Error(`answered ${r.status}`);
  const d = (await r.json()).data, text = plain(d?.markdown); if (text.length < 200) throw new Error('empty'); return { url, title: String(d.metadata?.title || '').slice(0, 300), site: '', text: text.slice(0, 6e4) };
}

const STOP = new Set('the a an of to in is are was were and or for on at by with from that this it as has have had be been will your you our we they their than now not says said new after into over can could just about more most'.split(' '));
export const searchWords = claim => (claim.match(/[\p{L}\d][\p{L}\d.%'-]*/gu) || []).filter(w => !STOP.has(w.toLowerCase()) && w.length > 2 && !/^\d/.test(w)).slice(0, 6);
const json = async (url, ms) => { const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: { 'user-agent': 'HeadlineChecker/1.0 (fact checking demo)' } }); if (!r.ok) throw new Error(`answered ${r.status}`); return r.json(); };
// References whose address talks about the claim, one for each site.
export function pickLinks(links, words, n) {
  const want = words.map(w => w.toLowerCase().replace(/[^a-z]/g, '').slice(0, 6)).filter(w => w.length > 2), seen = new Set();
  return links.map(u => { try { const x = new URL(u.startsWith('//') ? `https:${u}` : u), p = decodeURIComponent(x.pathname).toLowerCase(); return { url: x.href, host: x.hostname.replace(/^www\./, ''), score: want.filter(w => p.includes(w)).length }; } catch { return null; } })
    .filter(x => x && x.score >= Math.min(2, want.length) && !/archive\.|wiki|worldcat|doi\.org|imdb\.|google\./.test(x.host) && !NO_PROOF.some(d => x.host.endsWith(d))).sort((a, b) => b.score - a.score).filter(x => !seen.has(x.host) && seen.add(x.host)).slice(0, n).map(({ url }) => ({ url }));
}
async function wikipedia(words, n) {
  const api = 'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2', hits = (await json(`${api}&list=search&srlimit=2&srsearch=${encodeURIComponent(words.join(' '))}`, 6000)).query?.search || []; if (!hits.length) return [];
  const title = hits[0].title, page = (await json(`${api}&prop=extlinks&ellimit=500&titles=${encodeURIComponent(title)}`, 6000).catch(() => ({}))).query?.pages?.[0];
  return [{ url: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}` }, ...pickLinks((page?.extlinks || []).map(x => x.url), words, n - 1)];
}
async function recentNews(words, n) {
  const d = await json(`https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(`${words.slice(0, 4).join(' ')} sourcelang:english`)}&mode=artlist&maxrecords=20&format=json&sort=hybridrel`, 8000), seen = new Set();
  return (d.articles || []).filter(x => x.url && !seen.has(x.domain) && seen.add(x.domain)).slice(0, n).map(x => ({ url: x.url }));
}
// exact: a pointed question, which only a full web search can answer.
export async function find(claim, n, exact = false) {
  for (const e of ready()) {
    try {
      const r = await e.ask(env(e.key), claim.slice(0, 350), n);
      // Out of credit or a bad key: leave it alone for a while. Too busy: a short rest.
      if (!r.ok) { e.problem = `answered ${r.status}`; e.tired = Date.now() + ([401, 402, 403, 432, 433].includes(r.status) ? 600e3 : 20e3); continue; }
      e.problem = ''; const list = (e.list(await r.json()) || []).filter(x => x?.url); if (list.length) return list.slice(0, n).map(x => ({ url: x.url }));
    } catch { e.problem = 'did not respond'; }
  }
  const words = searchWords(claim); if (exact || words.length < 2) return [];
  const [a, b] = await Promise.all([wikipedia(words, 6).catch(() => []), recentNews(words, 5).catch(() => [])]); return [...a, ...b].slice(0, n);
}
