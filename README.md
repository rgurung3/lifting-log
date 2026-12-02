# Lift Log

Mobile-first workout tracker (installable PWA, works offline). The app itself is static HTML/CSS/JS;
one small serverless function (`api/ask.js`) powers the optional AI coach.
Workout data is stored on the device (localStorage) — use **More → Export backup** now and then.

## Deploy (Vercel + GitHub)

Import this repo at vercel.com/new (Framework: **Other**, no build command). Every push to `main` redeploys.

## AI coach setup (optional, needs an Anthropic API key)

The chat ("Ask a follow-up…", "✨ Explain" on quotes, Coach tab) calls `/api/ask`, which holds your key server-side.

1. Create an API key at <https://console.anthropic.com> (API access is billed separately from a claude.ai subscription; add credits and set a monthly spend limit).
2. In Vercel → your project → **Settings → Environment Variables**, add:

| Name | Value | Notes |
|---|---|---|
| `ANTHROPIC_API_KEY` | your key | required |
| `ASK_PASSCODE` | any secret you invent | **strongly recommended** — without it anyone with your URL can spend your credits. Enter the same passcode once in the app (More → AI coach). |
| `ANTHROPIC_MODEL` | `claude-opus-5-5` (default) | set `claude-haiku-5-5` for much cheaper, faster answers |
| `ANTHROPIC_EFFORT` | `medium` (default) | `low` is faster/cheaper, `high` thinks harder |

3. **Redeploy** (Deployments → ⋯ → Redeploy) so the variables take effect.

Safeguards in the function: same-origin check, passcode, per-IP rate limit (20 per 10 min, best effort),
message/length caps, `max_tokens` cap. Conversations are not stored.

## Run the static app locally

```bash
python3 -m http.server 8123   # then open http://localhost:8123  (the AI coach needs the deployed site)
```
