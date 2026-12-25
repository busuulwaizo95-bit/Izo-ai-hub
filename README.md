# Izo AI Hub

A responsive search portal for opening Web, Images, and News results on Google, with an optional AI Answers mode backed by OpenAI through a Cloudflare Worker.

## What it does

- Opens Google search results in a new tab, with dedicated Images and News searches
- Offers suggested topics and keeps up to eight recent searches in this browser
- Sends AI questions to a Cloudflare Worker, which calls OpenAI without exposing the API key in the browser
- Adapts to mobile and desktop screens and supports keyboard navigation

Web, Images, and News search need no API key. Real AI answers require an OpenAI API key and a deployed Worker. Search terms are sent to Google only when you follow a search link; AI questions are sent to OpenAI through the Worker. Recent searches stay in this browser's local storage; use **History → Clear** to remove them.

## Run locally

```sh
python3 -m http.server 4173 --directory .
```

Then open `http://localhost:4173`. The AI feature will show an unconfigured message until the Worker is deployed and its URL is added to the `izo-ai-endpoint` meta tag in `index.html`.

## Enable AI answers

1. Create an OpenAI API key in your OpenAI account. Do not put the key in `index.html` or commit it to GitHub.
2. Install Node.js, then from the repository root authenticate Wrangler:

   ```sh
   npx wrangler@latest login
   ```

3. Deploy the Worker:

   ```sh
   npx wrangler@latest deploy
   ```

4. Add the API key as a Cloudflare Worker secret:

   ```sh
   npx wrangler@latest secret put OPENAI_API_KEY
   ```

5. In `index.html`, set the `izo-ai-endpoint` meta tag's `content` to your Worker URL followed by `/api/answer` (for example, `https://izo-ai-hub-api.<your-account>.workers.dev/api/answer`). Commit and push that change so GitHub Pages publishes it.

The Worker only accepts requests from this GitHub Pages origin, rejects questions over 250 characters, and limits each IP to five requests per minute. Change `ALLOWED_ORIGIN` in `wrangler.jsonc` if the site uses a different domain. The rate limit helps control API usage but does not guarantee a spending cap; set an OpenAI usage limit in your account as well.

## Test the Worker

With Node.js installed, run:

```sh
node --test worker/index.test.mjs
```
