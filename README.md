# TrendPulse (Seller Trend coPilot)

A starter app that generates AI trend briefs for e-commerce sellers by category or SSCAT.

This is a real, runnable project: a small Node/Express server that calls the Claude API,
plus a static frontend. Follow the steps below on your laptop — they only need to be done once.

## 1. Install prerequisites (skip anything you already have)

**Node.js (version 18 or newer)**
- Check if you already have it: open a terminal and run `node -v`
- If you don't have it, download the LTS installer from https://nodejs.org and run it
- macOS alternative: `brew install node`

**A code editor** (optional but recommended)
- VS Code: https://code.visualstudio.com

## 2. Get an Anthropic API key

1. Go to https://console.anthropic.com and sign in (or create an account)
2. Go to **Settings → API Keys**
3. Create a new key and copy it — you won't be able to see it again after this
4. Note: API usage is billed separately from any Claude.ai subscription. Check current pricing at https://docs.claude.com before heavy use

## 3. Unpack the project

Unzip `trendpulse.zip` anywhere on your laptop, then open a terminal in that folder:

```bash
cd trendpulse
```

## 4. Configure your API key

```bash
cp .env.example .env
```

Open `.env` in your editor and paste your key in:

```
ANTHROPIC_API_KEY=sk-ant-your-real-key-here
```

Never commit `.env` to git or share it — it's already listed in `.gitignore`.

## 5. Install dependencies and run

```bash
npm install
npm run dev
```

You should see:

```
TrendPulse running at http://localhost:3000
```

Open http://localhost:3000 in your browser. Type a category (or click one of the example
chips) and click **Generate trend brief**.

## Project structure

```
trendpulse/
├── server.js          Express server + /api/trend-brief endpoint (calls Claude)
├── public/
│   └── index.html     Frontend UI (vanilla HTML/CSS/JS, no build step)
├── .env.example        Template for your API key — copy to .env
├── .gitignore
└── package.json
```

## How it works

1. You type a category in the browser.
2. The frontend calls `POST /api/trend-brief` on your own local server.
3. The server calls the Claude API with a system prompt tuned for seller trend analysis,
   and asks for a structured JSON response.
4. The server parses that JSON and sends it back to the frontend, which renders it as
   swatch-style cards (emerging trends, product types, attributes, seller pitch, priority
   gaps, keywords, creative direction, use cases).

Your API key never reaches the browser — it stays on the server, which is the right way
to build this for anything beyond a personal prototype.

## Customizing

- **Change the model or prompt**: edit `SYSTEM_PROMPT` and the `model` field in `server.js`
- **Change the example categories**: edit the `.chip` buttons in `public/index.html`
- **Change the look**: colors and fonts are defined as CSS variables at the top of the
  `<style>` block in `public/index.html`

## Deploying to Vercel

This repo includes a `vercel.json` that runs `server.js` as a serverless function and
serves `public/` alongside it.

1. Push this repo to GitHub (already done if you're reading this on GitHub).
2. Go to https://vercel.com/new and import the repo.
3. Before the first deploy, add these under **Environment Variables**:
   - `ANTHROPIC_API_KEY` — your key
   - `LLM_API_BASE` — only if you're using a gateway instead of Anthropic directly
   - `LLM_MODEL` — only if your gateway needs a specific model id
   - `LLM_ALLOW_INSECURE_TLS` — only set to `true` if your gateway uses a self-signed cert
4. Deploy. Vercel will give you a `*.vercel.app` URL.

Note: if `LLM_API_BASE` points at a private/internal gateway (e.g. a hackathon LAN
tunnel), it needs to be reachable from the public internet for Vercel's servers to
reach it — a `localhost`-only or VPN-only endpoint won't work once deployed.

## Troubleshooting

- **"ANTHROPIC_API_KEY is not set" warning on startup** — you skipped step 4, or the key
  didn't save. Check `.env` exists and has your real key.
- **"Upstream API error" in the browser** — usually an invalid or expired API key, or no
  billing set up on your Anthropic Console account.
- **Port 3000 already in use** — set `PORT=3001` (or any free port) in `.env` and restart.
