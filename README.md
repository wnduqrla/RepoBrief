<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="design/logo/final/repobrief-horizontal-reversed.svg">
    <img src="design/logo/final/repobrief-horizontal.svg" alt="RepoBrief" height="56">
  </picture>
</h1>

**English** · [한국어](README.ko.md)

A Chrome extension that tells you what a GitHub repository is about in **three lines**—right on GitHub Trending and your feed, with one click.

<p align="center">
  <img src="docs/screenshot-en.png" alt="Clicking Summarize next to Star shows a three-line summary: problem, solution, audience" width="760">
</p>

| | |
|---|---|
| **Problem** | What pain point the project starts from |
| **Solution** | How it solves it |
| **Audience** | Who needs it |

Decide in seconds whether a repo is worth your time—without reading a long, AI-written README.

## Who it's for

- Developers who browse GitHub Trending and their feed every day
- Anyone who finds long READMEs slow to skim, especially in a second language
- People who want to pick out the interesting repos quickly

## Install

1. Install from the Chrome Web Store. *(link coming after review)*
2. The settings page opens after install. Get a free Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey).
3. Paste the key and click **Test connection & save**.

Now click **✦ Summarize** next to the Star button on [Trending](https://github.com/trending) or your [feed](https://github.com/).

## What gets sent, and where

- Your **API key** stays in this browser (`chrome.storage.local`) and is never synced.
- Only the description, topics, and README of the **public repo** you click are sent. When you briefly hover the button, the README is prefetched so the summary is faster. There are only two destinations:
  - `api.github.com` — to fetch the README
  - `generativelanguage.googleapis.com` — Google Gemini writes the summary
- Nothing is sent for private repositories.
- No server, no analytics, no logging.
- On the Gemini free tier, what you send may be used to improve Google products.
- Details: [Privacy policy](docs/privacy/index.html)

## Good to know

- Summaries are cached for 7 days and reopen instantly.
- The default model is `Gemini 3.1 Flash-Lite`; you can switch to `Gemini 3.8 Flash` in settings.
- English and Korean are supported. The language setting applies to the settings page, the button, and the summaries; it defaults to your browser language.
- If Gemini is busy, RepoBrief retries automatically; if you hit your quota, it tells you when to try again.

## Development

```bash
pnpm install
pnpm dev      # opens a dev Chrome with the extension loaded
pnpm test     # unit tests
pnpm build    # .output/chrome-mv3
pnpm zip      # zip for the Chrome Web Store
```

If GitHub changes its markup, update [`lib/selectors.ts`](lib/selectors.ts).
