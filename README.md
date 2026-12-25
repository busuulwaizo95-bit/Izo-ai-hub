# Izo AI Hub

A responsive, browser-only search portal for opening Web, Images, and News results on Google. The AI Answers option is a preview only; it does not generate answers or connect to an AI service.

## What it does

- Opens Google search results in a new tab, with dedicated Images and News searches
- Offers suggested topics and keeps up to eight recent searches in this browser
- Adapts to mobile and desktop screens and supports keyboard navigation

No account, API key, server, or build step is required. Search terms are sent to Google only when you follow a search link. Recent searches stay in this browser's local storage; use **History → Clear** to remove them.

## Run locally

```sh
python3 -m http.server 4173 --directory .
```

Then open `http://localhost:4173`.

To publish, serve the repository's static files with any static hosting provider (for example, GitHub Pages).
