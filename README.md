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

## Privacy

- Your API key stays in this browser and is only sent to Google Gemini.
- Only public repos are summarized: README text comes from `raw.githubusercontent.com` (repository info is read from the page, and `api.github.com` is used only when no README is found), and it is sent to Gemini. No server, no analytics.
- On the Gemini free tier, requests may be used to improve Google products. [Privacy policy](https://wnduqrla.github.io/RepoBrief/privacy/?lang=en)

## License

[MIT](LICENSE)
