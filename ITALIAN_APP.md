# Parla! — Italian Speaking Practice App

A browser-based app for practising **spoken Italian** as a beginner (A1–A2). It has
two modes:

1. **🎯 Practice (offline)** — Hear a phrase, say it back, and get a word-by-word
   pronunciation score. Includes a *Translate & Speak* mode (see English, produce
   the Italian yourself) and a phrase library organised by everyday scenarios.
2. **💬 Conversation (AI)** — Talk or type with **Giulia**, an AI tutor powered by
   Claude, who replies in simple spoken Italian, reads it aloud, and gently
   corrects your mistakes.

Speech playback and speech recognition use your browser's built-in Web Speech
API — this works best in **Chrome or Edge on desktop**. Practice mode works fully
offline; conversation mode needs the serverless function below.

## Where it lives

| Part | File | URL when deployed |
| --- | --- | --- |
| The app (self-contained) | `static/italian/index.html` | `/italian/` |
| AI conversation backend | `lambda/chat.js` | `/.netlify/functions/chat` |

Because the app is a static file under `static/`, it is served as-is and does not
depend on the Gatsby build succeeding.

## Setup — the AI conversation partner

The conversation mode calls the Claude API through a Netlify Function so your API
key stays on the server, never in the browser.

1. **Get a Claude API key** from the Anthropic Console (`console.anthropic.com`).
2. **Set it as an environment variable** named `ANTHROPIC_API_KEY`:
   - **On Netlify:** Site settings → Environment variables → add `ANTHROPIC_API_KEY`.
   - **Locally:** create a `.env` file (see `.env.example`) and run with the
     Netlify CLI so functions are available:
     ```bash
     npm install -g netlify-cli   # once
     netlify dev
     ```
     Then open the printed URL and go to `/italian/`.
3. *(Optional)* Set `CLAUDE_MODEL` to change the model. The default is
   `claude-opus-5` (highest quality). For lower cost / faster replies, try
   `claude-sonnet-5` or `claude-haiku-4-5`.

If `ANTHROPIC_API_KEY` isn't set, Practice mode still works — Conversation mode
will show a friendly "not configured yet" message.

## Running just the practice mode

Practice mode is pure client-side. You can open `static/italian/index.html`
directly in Chrome/Edge, or serve the folder with any static server — no key
needed.

## Notes

- Progress (streak + rep count) is stored in your browser's `localStorage`,
  on that device only.
- Scoring normalises case and accents, then aligns your words against the
  target phrase, colour-coding correct / missing / extra words.
