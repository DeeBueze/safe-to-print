// Looks for pages about a claim. With a FIRECRAWL_API_KEY it searches the web.
// Without one it asks GDELT, a free index of news from the last three months.
import { passages } from './read.js';
const key = () => (process.env.FIRECRAWL_API_KEY || '').trim().replace(/^(["'])(.*)\1$/, '$2');
let tired = 0;
export const canSearchWeb = () => !!key() && Date.now() > tired;

async function crawl(path, body, ms) {
  const r = await fetch(`https://api.firecrawl.dev/v2/${path}`, { method: 'POST', signal: AbortSignal.timeout(ms), headers: { 'content-type': 'application/json', authorization: `Bearer ${key()}` }, body: JSON.stringify(body) });
  if ([401, 402, 403].includes(r.status)) tired = Date.now() + 600e3; if (!r.ok) throw new Error(`search answered ${r.status}`); return (await r.json()).data;
}
// Turn Firecrawl's Markdown into plain text, so quotes match what a reader sees.
const plain = s => String(s || '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`#>|\\]+/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
export async function readHard(url) { const d = await crawl('scrape', { url, formats: [{ type: 'markdown' }], onlyMainContent: true, timeout: 14000 }, 16000), text = plain(d?.markdown); if (text.length < 200) throw new Error('empty'); return { url, title: String(d.metadata?.title || '').slice(0, 300), site: '', text: text.slice(0, 6e4) }; }

const STOP = new Set('the a an of to in is are was were and or for on at by with from that this it as has have had be been will your you our we they their than now not says said new after into over can could just about more most'.split(' '));
export const searchWords = claim => (claim.match(/[\p{L}\d][\p{L}\d.%'-]*/gu) || []).filter(w => !STOP.has(w.toLowerCase()) && w.length > 2 && !/^\d/.test(w)).slice(0, 6);
// exact: a pointed question that only a full web search can answer.
// Returns pages with text where the search gives it, and only links where it does not.
export async function find(claim, n, exact = false) {
  if (canSearchWeb()) {
    const d = await crawl('search', { query: claim.slice(0, 350), limit: n, sources: [{ type: 'web' }], excludeDomains: ['youtube.com', 'facebook.com', 'instagram.com', 'tiktok.com', 'x.com', 'pinterest.com'], scrapeOptions: { formats: [{ type: 'markdown' }], onlyMainContent: true }, timeout: 20000 }, 23000);
    return (d?.web || []).slice(0, n).map(x => ({ url: x.url, title: String(x.title || '').slice(0, 300), site: '', text: plain(x.markdown).slice(0, 6e4) }));
  }
  if (exact) return []; // the free news index has no official pages
  const words = searchWords(claim); if (words.length < 2) return [];
  const r = await fetch(`https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(`${words.slice(0, 4).join(' ')} sourcelang:english`)}&mode=artlist&maxrecords=20&format=json&sort=hybridrel`, { signal: AbortSignal.timeout(9000) });
  const list = r.ok ? (await r.json().catch(() => ({}))).articles || [] : [], seen = new Set();
  return list.filter(x => x.url && !seen.has(x.domain) && seen.add(x.domain)).slice(0, n).map(x => ({ url: x.url, title: String(x.title || '') }));
}
export { passages };
