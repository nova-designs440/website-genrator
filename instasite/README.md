# ⚡ InstaSite

Turn **one prompt** into a **live, shareable website link**. A visitor types a
description, clicks one button, and gets a real URL they can send to anyone —
plus a live preview and a download button.

- **Frontend:** static HTML/CSS/JS in [`public/`](public/index.html) — no framework.
- **Backend:** one serverless function at [`api/generate.js`](api/generate.js).
- **AI:** Anthropic API (`claude-haiku-4-5-20251001`) writes the website.
- **Hosting of generated sites:** Vercel Blob gives each site a public URL.

---

## How it works

1. The visitor describes the website they want and clicks **Create my website**.
2. The browser POSTs `{ prompt }` to `/api/generate`.
3. The serverless function asks Claude to write a complete HTML document.
4. The HTML is uploaded to Vercel Blob, which returns a public link.
5. The page shows the **shareable link** (with a copy button), an **Open site**
   button, a **live preview**, and a **Download HTML** option.

---

## Deploy to Vercel

You need a [Vercel](https://vercel.com) account and an
[Anthropic API key](https://console.anthropic.com/).

1. **Push this folder to GitHub**, then import the repo into Vercel
   (no build command or framework preset is needed — Vercel serves `public/`
   statically and runs `api/generate.js` automatically).
2. **Add the API key:** in your Vercel project go to
   **Settings → Environment Variables** and add
   `ANTHROPIC_API_KEY` = your Anthropic key (apply to Production + Preview).
3. **Create a public Blob store:** **Storage → Create → Blob**, make it
   **public**, and connect it to this project. This automatically adds the
   `BLOB_READ_WRITE_TOKEN` env var — you do **not** set it by hand.
4. **Redeploy** so the new settings take effect, then open your URL. 🎉

### Environment variables

| Variable                | Where it comes from                                        | Required |
| ----------------------- | ---------------------------------------------------------- | -------- |
| `ANTHROPIC_API_KEY`     | You add it manually (step 2)                               | ✅       |
| `BLOB_READ_WRITE_TOKEN` | Added automatically when you connect a Blob store (step 3) | ✅       |

> Secrets live only in environment variables — never in the code.

---

## Run locally (optional)

```bash
npm install -g vercel
vercel dev
```

Create a `.env.local` file with your keys:

```
ANTHROPIC_API_KEY=sk-ant-...
BLOB_READ_WRITE_TOKEN=vercel_blob_rw_...
```

(You can pull a real Blob token with `vercel env pull` after connecting a store.)

---

## Notes

- Completely **free** — no payment, Stripe, or checkout code anywhere.
- The model is told to return raw HTML; the function defensively extracts
  everything from `<!DOCTYPE html>` through `</html>`.
- If a site generates but the Blob upload fails, the app still returns the HTML
  so you can preview and download it (only the live link is missing).
