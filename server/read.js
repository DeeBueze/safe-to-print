// Reads a web page that a stranger asked for. Everything here assumes the link is
// hostile: it must be a public web address, at every redirect, and the page is
// limited in size and time. Only plain text comes out.
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import zlib from 'node:zlib';

const closed = new net.BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]]) closed.addSubnet(a, n, 'ipv4');
// Only ordinary public IPv6 is allowed, without the ranges that wrap an IPv4 address.
const open6 = new net.BlockList(); open6.addSubnet('2000::', 3, 'ipv6');
for (const [a, n] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) closed.addSubnet(a, n, 'ipv6');
export const isPublic = ip => net.isIPv4(ip) ? !closed.check(ip, 'ipv4') : net.isIPv6(ip) ? open6.check(ip, 'ipv6') && !closed.check(ip, 'ipv6') : false;

const no = m => Object.assign(new Error(m), { plain: true });
export function goodUrl(text, allow = isPublic) {
  let u; try { u = new URL(String(text).trim()); } catch { throw no('that is not a web link'); }
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) throw no('that is not a web link');
  if (allow === isPublic && (u.port || (!net.isIP(host) && !/\.[a-z][a-z0-9-]*$/i.test(host)) || /\.(local|internal|localhost|lan|home|arpa)$/i.test(host))) throw no('that is not a public page');
  if (net.isIP(host) && !allow(host)) throw no('that is not a public page');
  u.hash = ''; return u;
}

const SIZE = 2e6, TIME = 7000;
// The address is checked at the moment of connecting, so a name that changes its
// answer between the check and the visit gains nothing.
const lookup = allow => (host, o, done) => dns.lookup(host, { all: true }, (e, all) => {
  if (e) return done(e); if (!all.length || all.some(a => !allow(a.address))) return done(no('that is not a public page'));
  return o.all ? done(null, all) : done(null, all[0].address, all[0].family);
});
function visit(u, allow, until) {
  return new Promise((yes, fail) => {
    const req = (u.protocol === 'https:' ? https : http).get(u, { agent: false, lookup: lookup(allow), headers: { 'user-agent': 'Mozilla/5.0 (compatible; HeadlineChecker/1.0)', accept: 'text/html,text/plain;q=0.8', 'accept-language': 'en', 'accept-encoding': 'gzip, br' } }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) { res.destroy(); clearTimeout(clock); return yes({ to: res.headers.location }); }
      const type = res.headers['content-type'] || ''; const stop = m => { res.destroy(); clearTimeout(clock); fail(no(m)); };
      if (res.statusCode !== 200) return stop(res.statusCode === 404 ? 'the page does not exist' : 'the site refused to show it');
      if (!/text\/|xhtml/i.test(type)) return stop(/pdf/i.test(type) ? 'it is a PDF, so paste its text instead' : 'it is not a text page');
      const way = res.headers['content-encoding'], flow = way === 'gzip' ? res.pipe(zlib.createGunzip()) : way === 'br' ? res.pipe(zlib.createBrotliDecompress()) : way && way !== 'identity' ? null : res; if (!flow) return stop('the page could not be read');
      const bits = []; let size = 0; const end = () => { clearTimeout(clock); res.destroy(); const all = Buffer.concat(bits), set = /charset=["']?([\w-]+)/i.exec(type)?.[1] || /<meta[^>]{0,80}charset=["']?([\w-]+)/i.exec(all.subarray(0, 2048).toString('latin1'))?.[1] || 'utf-8'; let out; try { out = new TextDecoder(set).decode(all); } catch { out = all.toString('utf8'); } yes({ html: out, type }); };
      flow.on('data', d => { size += d.length; bits.push(d); if (size > SIZE) { flow.removeAllListeners('data'); flow.pause(); end(); } }); flow.on('end', end); flow.on('error', () => stop('the page could not be read')); res.on('error', () => stop('the page could not be read'));
    });
    const clock = setTimeout(() => req.destroy(no('it took too long')), Math.max(1, until - Date.now()));
    req.on('error', e => { clearTimeout(clock); fail(e.plain ? e : no('the site did not answer')); });
  });
}
export async function readPage(link, { allow = isPublic } = {}) {
  const until = Date.now() + TIME; let u = goodUrl(link, allow);
  for (let hop = 0; hop < 5; hop++) {
    const r = await visit(u, allow, until);
    if (r.to) { let next; try { next = new URL(r.to, u); } catch { throw no('the link leads nowhere'); } u = goodUrl(next.href, allow); continue; }
    const page = /html/i.test(r.type) ? pageText(r.html) : { title: '', site: '', text: tidy(r.html) };
    if (page.text.length < 200) throw no('the page shows no text without a browser, so paste its text instead');
    return { url: u.href, ...page };
  }
  throw no('the link keeps redirecting');
}

// ---------- HTML to text, in one pass so a strange page cannot make it slow ----------
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…', pound: '£', euro: '€' };
const decode = s => s.replace(/&(#x?[0-9a-f]{1,6}|[a-z]{2,6});/gi, (m, k) => { if (k[0] !== '#') return NAMED[k.toLowerCase()] ?? m; const v = /^#x/i.test(k) ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10); return v > 31 && v < 0x110000 && !(v >= 0xd800 && v < 0xe000) ? String.fromCodePoint(v) : ' '; });
const tidy = s => s.replace(/[ \t\r\f\v\u00a0]+/g, ' ').replace(/ ?\n[ \n]*/g, '\n').trim();
const RAW = new Set(['script', 'style', 'noscript', 'svg', 'template', 'iframe', 'textarea', 'select']), SKIP = new Set(['nav', 'footer', 'aside', 'form', 'button', 'figure']), BLOCK = new Set('p div li h1 h2 h3 h4 h5 h6 br tr td th blockquote section article main ul ol table header dt dd'.split(' '));
export function pageText(html) {
  const low = html.toLowerCase(), all = [], main = []; let i = 0, skip = '', deep = 0, inside = 0, title = '', meta = {}, ld = '';
  const add = s => { if (skip) return; all.push(s); if (inside) main.push(s); };
  while (i < html.length) {
    const a = html.indexOf('<', i); if (a < 0) { add(html.slice(i)); break; } if (a > i) add(html.slice(i, a));
    if (low.startsWith('<!--', a)) { const e = html.indexOf('-->', a); if (e < 0) break; i = e + 3; continue; }
    const b = html.indexOf('>', a); if (b < 0) break;
    const shut = low[a + 1] === '/', name = /^[a-z][a-z0-9]*/.exec(low.slice(a + (shut ? 2 : 1), a + 20))?.[0]; if (!name) { if (/[!?]/.test(low[a + 1])) i = b + 1; else { add('<'); i = a + 1; } continue; }
    i = b + 1;
    if (!shut && (RAW.has(name) || name === 'title')) { const e = low.indexOf(`</${name}`, i); if (e < 0) break; if (name === 'title') title ||= html.slice(i, e).slice(0, 300); if (name === 'script' && /ld\+json/.test(low.slice(a, Math.min(b, a + 300))) && ld.length < 2e5) ld += `${html.slice(i, Math.min(e, i + 2e5))}\n`; const f = html.indexOf('>', e); if (f < 0) break; i = f + 1; continue; }
    if (!shut && name === 'meta') { const t = html.slice(a, Math.min(b, a + 1200)), k = /(?:property|name)\s*=\s*["']?([\w:.-]+)/i.exec(t)?.[1]?.toLowerCase(), v = /content\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(t); if (k && v) meta[k] ??= decode(v[1] ?? v[2]); }
    if (SKIP.has(name)) { if (!skip && !shut) { skip = name; deep = 1; } else if (skip === name) { deep += shut ? -1 : 1; if (!deep) skip = ''; } }
    else if (!skip && (name === 'article' || name === 'main')) inside = Math.max(0, inside + (shut ? -1 : 1));
    if (BLOCK.has(name)) add('\n');
  }
  const pick = a => tidy(decode(a.join(''))), inner = pick(main), outer = pick(all); let text = inner.length > 400 ? inner : outer;
  // Some pages keep the article only in their machine-readable data.
  const body = /"articleBody"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(ld)?.[1]; if (body && body.length > text.length) try { text = tidy(decode(JSON.parse(`"${body}"`))); } catch { /* keep what we have */ }
  return { title: tidy(meta['og:title'] || decode(title)).slice(0, 300), site: /^https?:|\//.test(meta['og:site_name'] || '') ? '' : tidy(meta['og:site_name'] || '').slice(0, 60), when: (meta['article:published_time'] || '').slice(0, 10), text: `${meta['og:title'] || ''}\n${text}`.trim().slice(0, 6e4) };
}

// The AI gets the opening and the paragraphs that talk about the claim, in order.
const STOP = new Set('the a an of to in is are was were and or for on at by with from that this it as has have had be been will your you our we they their than now more'.split(' '));
export function passages(text, claim, max = 7000) {
  if (text.length <= max) return text;
  const want = [...new Set((claim.toLowerCase().match(/[a-z]{3,}|\d[\d.]*/g) || []).filter(w => !STOP.has(w)).map(w => /^\d/.test(w) ? w : w.slice(0, 6)))];
  const paras = text.split('\n').flatMap(p => p.length > 1200 ? p.match(/[^]{1,1200}(?:\s|$)/g) || [p.slice(0, 1200)] : [p]).map((p, i) => { const l = p.toLowerCase(); return { p, i, score: (i < 5 ? 4 : 0) + want.reduce((t, w) => t + (l.includes(w) ? (/^\d/.test(w) ? 3 : 1) : 0), 0) + (/according to|study|report|survey|data|press release|statement|correct|published/.test(l) ? 1 : 0) }; });
  let size = 0; return paras.sort((a, b) => b.score - a.score || a.i - b.i).filter(x => x.score && (size += x.p.length + 1) <= max).sort((a, b) => a.i - b.i).map(x => x.p).join('\n');
}
