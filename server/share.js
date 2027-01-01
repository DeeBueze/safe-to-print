// A shared link carries the whole result, signed, so nothing is stored and nobody
// can edit a verdict and pass it off as ours.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
// Links must survive a restart. Without SHARE_SECRET, a one-way mix of an existing
// key does the job. The key cannot be worked out from a link.
const from = ['SHARE_SECRET', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'MISTRAL_API_KEY'].map(k => process.env[k]?.trim()).find(Boolean);
const secret = from ? createHash('sha256').update(`safe-to-print share links v1|${from}`).digest() : randomBytes(32);
const sign = s => createHmac('sha256', secret).update(s).digest().subarray(0, 16);
export function seal(file) { const s = deflateRawSync(JSON.stringify(file), { level: 9 }).toString('base64url'); return `${s}.${sign(s).toString('base64url')}`; }
export function unseal(token) {
  const [s, mark] = String(token).split('.'), got = Buffer.from(mark || '', 'base64url'); if (!s || got.length !== 16 || !timingSafeEqual(got, sign(s))) return null;
  try { return JSON.parse(inflateRawSync(Buffer.from(s, 'base64url'), { maxOutputLength: 1e5 }).toString()); } catch { return null; }
}
