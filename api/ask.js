// Lift Log AI coach — Vercel serverless function (Node, CommonJS).
// POST /api/ask  { messages: [{role, content}], topic?: string, context?: string }
// Streams the answer back as plain text.
//
// Environment variables (Vercel → Project → Settings → Environment Variables):
//   ANTHROPIC_API_KEY  (required)  your Anthropic API key — never sent to the browser
//   ASK_PASSCODE       (strongly recommended) shared secret the app sends in `x-app-key`;
//                      without it anyone who finds your URL could spend your API credits
//   ANTHROPIC_MODEL    (optional)  default claude-opus-5-5; use claude-haiku-5-5 for much cheaper answers
//   ANTHROPIC_EFFORT   (optional)  low | medium | high   (default medium)
const crypto = require('crypto');
const Anthropic = require('@anthropic-ai/sdk');

const MODEL = process.env.ANTHROPIC_MODEL || 'claude-opus-5-5';
const EFFORT = ['low', 'medium', 'high'].includes(process.env.ANTHROPIC_EFFORT) ? process.env.ANTHROPIC_EFFORT : 'medium';
// Server-side refusal fallback is supported on these models (not Haiku).
const USE_FALLBACK = /^claude-(opus-5|fable-5|sonnet-5-5)/.test(MODEL);

const LIMITS = { messages: 12, msgChars: 1200, topic: 700, context: 1500, perWindow: 20, windowMs: 10 * 60 * 1000 };

const SYSTEM = `You are the coach inside "Lift Log", a mobile workout-tracking app. You answer questions about strength training, muscle building, recovery, basic nutrition, and the facts and quotes shown in the app.

Style
- Friendly, plain language, written for a phone screen. Lead with the direct answer, then the "why".
- Usually 80-160 words; never more than about 220. Short paragraphs. You may use **bold** and short "- " bullet lists. No headings, tables or code blocks.

Accuracy
- Never invent studies, numbers, statistics or quotations. When you cite research, say what kind of evidence it is (e.g. meta-analysis vs a single small study) and how strong or contested the finding is.
- The app's "topic" text is a short, simplified blurb. If it is oversimplified, ambiguous or out of date, say so plainly and give the more precise picture - that is the most useful thing you can do.
- For quotes and proverbs: explain meaning, language, wording and context. If the attribution is uncertain or commonly misattributed, say so.
- If you do not know, say so rather than guessing.

Safety
- You are not a doctor. For pain, injury, medical conditions, pregnancy or eating disorders, give general guidance and recommend a qualified professional. Do not recommend drugs, supplement doses or extreme dieting.

Use the user context to tailor advice, but do not recite it back.`;

// ── best-effort per-IP rate limit (in-memory; resets when the function instance recycles) ──
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < LIMITS.windowMs);
  if (arr.length >= LIMITS.perWindow) { hits.set(ip, arr); return true; }
  arr.push(now); hits.set(ip, arr);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > LIMITS.windowMs) hits.delete(k);
  return false;
}
function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}
const fail = (res, status, error, message) => {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({ error, message }));
};

function readBody(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  if (typeof req.body === 'string') { try { return Promise.resolve(JSON.parse(req.body)); } catch (e) { return Promise.resolve(null); } }
  return new Promise(resolve => {
    let data = '';
    req.on('data', c => { data += c; if (data.length > 40000) { resolve(null); req.destroy(); } });
    req.on('end', () => { try { resolve(JSON.parse(data)); } catch (e) { resolve(null); } });
    req.on('error', () => resolve(null));
  });
}

function validate(body) {
  if (!body || !Array.isArray(body.messages) || !body.messages.length) return 'Missing messages.';
  if (body.messages.length > LIMITS.messages) return 'Conversation too long — start a new one.';
  for (const m of body.messages) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant') || typeof m.content !== 'string' || !m.content.trim()) return 'Bad message.';
    if (m.content.length > LIMITS.msgChars * (m.role === 'assistant' ? 4 : 1)) return 'Message too long.';
  }
  if (body.messages[0].role !== 'user' || body.messages[body.messages.length - 1].role !== 'user') return 'Conversation must start and end with a user message.';
  for (let i = 1; i < body.messages.length; i++) if (body.messages[i].role === body.messages[i - 1].role) return 'Messages must alternate.';
  if (body.topic != null && (typeof body.topic !== 'string' || body.topic.length > LIMITS.topic)) return 'Topic too long.';
  if (body.context != null && (typeof body.context !== 'string' || body.context.length > LIMITS.context)) return 'Context too long.';
  return null;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return fail(res, 405, 'method_not_allowed', 'Use POST.'); }

  // Browsers only: reject cross-site calls (curl can still spoof this, which is why ASK_PASSCODE exists).
  const origin = req.headers.origin;
  if (origin) { try { if (new URL(origin).host !== req.headers.host) return fail(res, 403, 'forbidden', 'Cross-origin requests are not allowed.'); } catch (e) { return fail(res, 403, 'forbidden', 'Bad origin.'); } }

  if (!process.env.ANTHROPIC_API_KEY) return fail(res, 503, 'not_configured', 'The AI coach isn’t set up yet: add ANTHROPIC_API_KEY in your Vercel project settings and redeploy.');

  const passcode = process.env.ASK_PASSCODE;
  if (passcode && !safeEqual(req.headers['x-app-key'] || '', passcode)) return fail(res, 401, 'passcode_required', 'Enter your coach passcode to use the AI coach.');

  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
  if (limited(ip)) return fail(res, 429, 'rate_limited', 'That’s a lot of questions — give it a few minutes.');

  const body = await readBody(req);
  const bad = validate(body);
  if (bad) return fail(res, 400, 'bad_request', bad);

  const system = SYSTEM
    + (body.topic ? `\n\nThe user is asking about this item shown in the app:\n"""${body.topic}"""` : '')
    + (body.context ? `\n\nUser context (for tailoring only):\n${body.context}` : '');

  const client = new Anthropic(); // reads ANTHROPIC_API_KEY
  const params = {
    model: MODEL,
    max_tokens: 3000, // adaptive thinking tokens count toward this, so leave headroom
    system,
    output_config: { effort: EFFORT },
    messages: body.messages.map(m => ({ role: m.role, content: m.content })),
  };
  if (USE_FALLBACK) { params.betas = ['server-side-fallback-2026-07-01']; params.fallbacks = 'default'; }

  let started = false;
  try {
    const stream = client.beta.messages.stream(params);
    stream.on('text', delta => {
      if (!started) {
        started = true;
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, no-transform');
        res.setHeader('X-Accel-Buffering', 'no');
      }
      res.write(delta);
    });
    const final = await stream.finalMessage();
    if (final.stop_reason === 'refusal') {
      const note = 'I can’t help with that one. Try rephrasing, or ask me something about training, recovery or nutrition.';
      if (!started) return fail(res, 200, 'refusal', note);
      res.write('\n\n' + note);
    } else if (final.stop_reason === 'max_tokens' && started) {
      res.write('\n\n(…cut off — ask me to continue.)');
    }
    if (!started) return fail(res, 502, 'empty', 'The coach had nothing to say. Try again.');
    res.end();
  } catch (err) {
    const status = err instanceof Anthropic.APIError && err.status ? err.status : 500;
    console.error('ask error', status, err && err.message);
    if (started) { res.write('\n\n⚠️ Something interrupted the answer. Try again.'); return res.end(); }
    if (status === 401 || status === 403) return fail(res, 502, 'upstream_auth', 'The server’s Anthropic API key was rejected. Check ANTHROPIC_API_KEY in Vercel.');
    if (status === 402 || (err && /credit balance/i.test(err.message || ''))) return fail(res, 502, 'no_credits', 'The Anthropic account is out of credits. Add credits in the Anthropic Console.');
    if (status === 429) return fail(res, 429, 'upstream_rate', 'The AI is busy right now. Try again in a moment.');
    return fail(res, 502, 'upstream', 'The AI coach had a hiccup. Try again.');
  }
};
