# grammar·lee

A calm, phone-first grammar checker and **Malayalam ↔ English meaning double-checker** built as an installable PWA — no ads, no upsells, no app-switching.

## Why I built this
My father writes almost everything on his phone (a Nothing Phone 2a) — mostly Facebook posts and WhatsApp messages. His workflow was endearing and relatable: he would open **Google Translate** as a scratchpad just to brainstorm and double-check his messages. Even when writing in his mother tongue (**Malayalam**), he translated it to **English** to make sure it read right — and vice versa. On top of that, he was juggling **Grammarly** (which I really wanted to get off his phone).

So I built **grammar·lee** to combine both habits into one quiet, readable screen:
- Type (or voice-type) in **English**, **Malayalam**, or **Manglish**.
- It **auto-detects** the language — no confusing mode tabs to fiddle with.
- In one tap, it gives back:
  1. **Ready to send** — polished text in the same language, with big **Copy** and **Share** buttons.
  2. **Meaning check** — a natural translation in the opposite language (strictly in proper Malayalam Unicode script when translating to Malayalam), also with **Copy** and **Share** buttons so he can send whichever version feels right.
  3. **What improved** — short, plain-English notes without heavy grammar jargon.

## Features
- **Auto-detect everything:** Works seamlessly with English, Malayalam, and Manglish.
- **Simple tone presets:** `Natural`, `Polite`, `WhatsApp`, `Facebook`, and `Shorter` (style presets — Copy & Share work for any app).
- **Malayalam script safety guard:** Enforces pure Malayalam Unicode script (`മലയാളം ലിപി`) and automatically retries if the model slips into romanized Manglish.
- **Accessible & clean:** Light/Dark mode toggle, `A+`/`A-` text size toggle, generous tap targets, and `Inter` + `Noto Sans Malayalam` typography.
- **Local drafts:** Recently checked messages are saved automatically on the phone (`localStorage`) so long Facebook posts are never lost.
- **Installable Android PWA:** Supports "Add to Home screen" and Android **Web Share Target** so text shared from another app opens straight inside the draft box.
- **Optional family PIN (`APP_PIN`):** Keeps the API private to your family with a one-time PIN prompt on the phone.

## Tech stack
- Next.js 15 (App Router, TypeScript)
- Tailwind CSS v4
- Gemini REST API (`gemini-2.5-flash` by default, configurable via `GEMINI_MODEL`)
- Deployed on Vercel

## Setup locally

1. Get a free Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey) (note: consumer plans like Gemini Pro / ChatGPT Go don't include API keys directly).
2. Clone and run:
   ```bash
   cd grammar-lee
   cp .env.example .env.local
   # Add your GEMINI_API_KEY to .env.local
   npm install
   npm run dev
   ```
3. Open `http://localhost:3000`.

## Deploy to Vercel & install on Android
1. Import the repo into [Vercel](https://vercel.com).
2. In **Project Settings → Environment Variables**, add:
   - `GEMINI_API_KEY` — your key from Google AI Studio
   - `GEMINI_MODEL` — *(optional)* defaults to `gemini-2.5-flash`
   - `APP_PIN` — *(optional)* a short PIN so only your family can call `/api/check`
3. Open the deployed `https://...vercel.app` link in **Chrome** on Android → menu (`⋮`) → **Add to Home screen** / **Install app**.

---

made by **nichroot**
