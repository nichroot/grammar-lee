# grammar·lee

A calm, phone-first grammar checker and **Malayalam ↔ English meaning double-checker** built as an installable PWA — no ads, no upsells, no app-switching.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fnichroot%2Fgrammar-lee&env=GEMINI_API_KEY,APP_PIN&envDescription=GEMINI_API_KEY%20from%20Google%20AI%20Studio%20(free%20tier)%20and%20an%20optional%20family%20APP_PIN%20to%20keep%20your%20instance%20private.&envLink=https%3A%2F%2Faistudio.google.com%2Fapikey&project-name=grammar-lee&repository-name=grammar-lee)

<p align="center">
  <img src="public/screenshots/light-mode.png" alt="grammar·lee in Light Mode" width="280" />
  &nbsp;&nbsp;&nbsp;
  <img src="public/screenshots/dark-mode.png" alt="grammar·lee in Dark Mode" width="280" />
</p>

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
- **Never loses drafts:** Active typing auto-saves in real time on the phone (`localStorage`), snapshots unchecked drafts into History on app switch/refresh/clear, and shows an **Undo** banner after clearing.
- **Malayalam script safety guard:** Enforces pure Malayalam Unicode script (`മലയാളം ലിപി`) and automatically retries if the model slips into romanized Manglish.
- **Accessible & clean:** Light/Dark mode toggle, `A+`/`A-` text size toggle, auto-growing text box, generous tap targets, and `Inter` + `Noto Sans Malayalam` typography.
- **Installable Android PWA:** Supports "Add to Home screen" and Android **Web Share Target** so text shared from another app opens straight inside the draft box.
- **Optional family PIN (`APP_PIN`):** Keeps your deployed instance private to your family with a one-time PIN prompt on the phone.

## Deploy it for your own parent (2 minutes)
1. Get a free Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey) *(note: consumer plans like Gemini Pro or ChatGPT Go don't include API keys directly)*.
2. Click the **Deploy with Vercel** button above and enter:
   - `GEMINI_API_KEY` — your key from Google AI Studio
   - `APP_PIN` — *(recommended)* a short passcode so only your family can use your link
3. Open your new `https://...vercel.app` link in **Chrome** on Android → menu (`⋮`) → **Add to Home screen** / **Install app**.
4. Enter `APP_PIN` once on their phone — it remembers it permanently.

### Adapt it for another language pair
Edit [src/lib/config.ts](src/lib/config.ts) to customize the language labels, placeholder, and writing context for Hindi, Tamil, Telugu, Spanish, etc. (and update the script check in `src/app/api/check/route.ts` if using a non-Latin script).

## Run locally
```bash
git clone https://github.com/nichroot/grammar-lee.git
cd grammar-lee
cp .env.example .env.local
# Add your GEMINI_API_KEY (and optional APP_PIN) to .env.local
npm install
npm run dev
```
Open `http://localhost:3000`.

## Privacy
- All drafts and history are stored **strictly on the user's device** (`localStorage`). There is no database or analytics tracking.
- Text is only sent to the host's configured **Google Gemini API** key when tapping **Check & Double-Check**.
- Your `GEMINI_API_KEY` stays server-side in environment variables and is never exposed to the browser.

## Tech stack
- Next.js 15 (App Router, TypeScript)
- Tailwind CSS v4
- Gemini REST API (`gemini-2.5-flash` by default, configurable via `GEMINI_MODEL`)
- Vercel (`bom1` / Mumbai preferred region)

## License
[MIT](LICENSE) — made by **nichroot**
