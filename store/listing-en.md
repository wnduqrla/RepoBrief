# Chrome Web Store listing (English)

## Name
RepoBrief – 3-line summaries for GitHub repos *(same as `public/_locales/en/messages.json`; short name: RepoBrief)*

## Summary (≤132 characters)
Summarize GitHub repos on Trending and your feed in three lines—problem, solution, audience—with your own Gemini API key.

## Description
GitHub Trending and your feed are full of interesting repositories, but you often have to read a long README before you know whether one is for you.

RepoBrief adds a "Summarize" button next to each repository's Star button. One click gives you three lines:
- Problem: what pain point the project starts from
- Solution: how it solves it
- Audience: who needs it

Features
- Looks and feels like a native GitHub feature (light and dark themes)
- Summarize only the repos you care about, so your free API quota lasts
- Optional auto summary (off by default) summarizes the repos visible on screen, using more of your Gemini free limit
- Results stream in as they're generated
- Summaries are cached for 7 days and reopen instantly
- English and Korean (switch in settings; summaries follow the language you choose)
- No server: your key stays in your browser

How to use
1. Paste a free Gemini API key from Google AI Studio into the settings page that opens after install.
2. On github.com/trending or your feed, click "Summarize" next to Star.

## Category
Developer Tools

## Permission justifications
- `storage`: saves your Gemini API key, the optional GitHub token, model, language and auto summary settings, summaries (7 days), and public repository context (24 hours) in your browser.
- `https://raw.githubusercontent.com/*`: fetches the README of the public repository you summarize or that auto summary summarizes, without using the REST API quota.
- `https://api.github.com/*`: fetches the repository's metadata only when its README cannot be found or the card shows no description or language. If you add a GitHub token, it is stored only in this browser (`chrome.storage.local`), sent only to api.github.com, and checked once on save via `api.github.com/rate_limit`.
- `https://generativelanguage.googleapis.com/*`: sends the summary request to the Google Gemini API with your key.
- Content script on `https://github.com/*`: shows the Summarize button and summary box on Trending and the feed, and reads the description and language from the card.

## Single purpose
Summarizes GitHub repositories in three lines (problem, solution, audience) inside GitHub pages.

## Privacy policy URL
Same page as the Korean listing (it includes an English section).
