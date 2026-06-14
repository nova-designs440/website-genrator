// api/generate.js
//
// Serverless function (runs on Vercel's servers, never in the browser).
// Because it runs on the server, it is safe to use the secret API key here.
//
// Flow:
//   1. Accept a POST request with { prompt } in the JSON body.
//   2. Ask the Anthropic API to write a complete website as raw HTML.
//   3. Clean the response down to just the HTML document.
//   4. Upload that HTML to Vercel Blob -> we get a public, shareable URL.
//   5. Respond with { liveUrl, html }.

import { put } from "@vercel/blob";

// Give the function up to 60 seconds. Generating a full site can take longer
// than Vercel's default 10s timeout, which would otherwise cut us off.
export const maxDuration = 60;

export default async function handler(req, res) {
  // -- 1. Only POST is allowed ----------------------------------------------
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed. Use POST." });
  }

  // -- 2. Read the prompt from the body -------------------------------------
  // Vercel usually parses JSON for us; guard the case where it's a raw string.
  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: "Request body must be valid JSON." });
    }
  }

  const prompt = body?.prompt?.trim();
  if (!prompt) {
    return res
      .status(400)
      .json({ error: "Please describe the website you want before generating." });
  }

  // -- 3. Make sure the secret key is configured ----------------------------
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error:
        "Server is missing ANTHROPIC_API_KEY. Add it in your Vercel project settings.",
    });
  }

  // -- 4. The instructions we send to the AI --------------------------------
  const instructions = `You are an expert web designer and front-end developer. Build a complete, professional, single-page website based on this request:

"${prompt}"

Requirements:
- Return ONE complete HTML document (a full <!DOCTYPE html> page).
- Put all CSS in a <style> tag in the <head>, and any JavaScript in a <script> tag.
- Choose a tasteful color palette and a nice Google Font (via a <link> tag) that fit the request.
- Include, in order: a sticky nav bar with smooth-scroll links; a hero section with a headline, subheadline and a clear call-to-action button; an "About" section; a "Services"/"Features"/"Menu" section with a few cards; a "Testimonials" section with 2-3 quotes; a "Contact" section with a simple contact form (name, email, message); and a footer.
- Be fully mobile responsive (CSS flexbox/grid and media queries).
- Add smooth scrolling for in-page nav links.
- Use realistic, on-topic placeholder copy (no lorem ipsum). Use CSS gradients, emoji, or inline SVG for visuals — do not hotlink external images that need an account.

VERY IMPORTANT: Reply with ONLY the raw HTML document. No markdown, no backticks, no explanation. Your entire reply must start with <!DOCTYPE html> and end with </html>.`;

  // -- 5. Call the Anthropic Messages API -----------------------------------
  let rawText;
  try {
    const anthropicResponse = await fetch(
      "https://api.anthropic.com/v1/messages",
      {
        method: "POST",
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: "claude-haiku-4-5-20251001",
          max_tokens: 8000,
          messages: [{ role: "user", content: instructions }],
        }),
      }
    );

    if (!anthropicResponse.ok) {
      const errText = await anthropicResponse.text();
      return res.status(anthropicResponse.status).json({
        error: `Anthropic API error (${anthropicResponse.status}): ${errText}`,
      });
    }

    const data = await anthropicResponse.json();
    // The text lives in data.content[], an array of blocks.
    rawText = (data.content || [])
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("");
  } catch (err) {
    return res
      .status(502)
      .json({ error: `Could not reach the Anthropic API: ${err.message}` });
  }

  // -- 6. Extract just the HTML document ------------------------------------
  const html = extractHtml(rawText);
  if (!html) {
    return res.status(502).json({
      error: "The AI did not return a valid HTML document. Please try again.",
    });
  }

  // -- 7. Upload to Vercel Blob to get a public, shareable link -------------
  // If only the upload fails, we still return the html so nothing is lost.
  try {
    const slug =
      prompt
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40) || "site";
    const filename = `sites/${slug}.html`;

    const blob = await put(filename, html, {
      access: "public",
      contentType: "text/html",
      addRandomSuffix: true, // keeps each generated site at a unique URL
      // @vercel/blob reads process.env.BLOB_READ_WRITE_TOKEN automatically.
    });

    return res.status(200).json({ liveUrl: blob.url, html });
  } catch (err) {
    // Site generated, only the live-link save failed.
    return res.status(200).json({
      liveUrl: null,
      html,
      error: `Site generated, but saving the live link failed: ${err.message}`,
    });
  }
}

// Pull the HTML document out of an arbitrary string. Returns it, or null.
function extractHtml(text) {
  if (!text) return null;
  const match = text.match(/<!DOCTYPE html[\s\S]*<\/html>/i);
  if (match) return match[0];
  const htmlOnly = text.match(/<html[\s\S]*<\/html>/i);
  return htmlOnly ? htmlOnly[0] : null;
}
