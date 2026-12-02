# Lift Log

Mobile-first workout tracker (installable PWA, works offline). No build step, no backend, no dependencies.
Data is stored on the device (localStorage) — use **More → Export backup** now and then.

## Deploy to Vercel (new, separate project)

```bash
cd lift-tracker
npx vercel login        # once
npx vercel --prod       # accept defaults; framework = "Other", no build command, output dir = .
```

Or push this folder to a GitHub repo and "Import Project" on vercel.com (Framework: Other).

## Run locally

```bash
python3 -m http.server 8123   # then open http://localhost:8123
```
