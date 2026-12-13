<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="design/logo/final/repobrief-horizontal-reversed.svg">
    <img src="design/logo/final/repobrief-horizontal.svg" alt="RepoBrief" height="56">
  </picture>
</p>

<p align="center"><b>English</b> · <a href="README.ko.md">한국어</a></p>

<p align="center">Know what a GitHub repo is about in three lines—right on Trending and your feed.</p>

<img src="docs/screenshot-en.png" alt="Click Summarize next to Star to see the repo's problem, solution, and audience in three lines" width="100%">

## Install

1. Install RepoBrief from the [Chrome Web Store](https://chromewebstore.google.com/detail/ocifgdhheoflooohcgokjlafnjnglanc).
2. Get a free Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey).
3. Paste it into the settings page that opens, then click **Test connection & save**.

Then click **✦ Summarize** next to Star on [Trending](https://github.com/trending) or your [feed](https://github.com/).

Optional: turn on auto summary in settings (off by default) to summarize the repos visible on screen automatically. It uses more of your Gemini free limit.

## Privacy

- Your API key stays in this browser and is only sent to Google Gemini.
- The optional GitHub token is stored only in this browser (`chrome.storage.local`) and sent only to api.github.com. It is checked once on save via `api.github.com/rate_limit`.
- READMEs come from `raw.githubusercontent.com`; `api.github.com` is used only when a README can't be found or the card shows no description or language. The description and language shown on the page plus the README are sent to Gemini when you click Summarize or, if you turn on auto summary, for repos visible on screen; several repos may share one request. No server, no analytics.
- On the Gemini free tier, requests may be used to improve Google products. [Privacy policy](https://wnduqrla.github.io/RepoBrief/privacy/?lang=en)

## License

[MIT](LICENSE)
