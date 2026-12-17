# Changelog

## [1.2.0](https://github.com/wnduqrla/RepoBrief/compare/v1.1.1...v1.2.0) (2026-12-17)


### Features

* add an auto summary setting ([c3b3930](https://github.com/wnduqrla/RepoBrief/commit/c3b393079d2c96c5b393f0de595a749711f2275a))
* auto-summarize repositories as they scroll into view ([78500cf](https://github.com/wnduqrla/RepoBrief/commit/78500cfa452fdcf8e877d63c9d183b9f89fef46a))
* batch summary requests in the background ([70b1569](https://github.com/wnduqrla/RepoBrief/commit/70b15693d88945bec7e84d99b608f0b0b7598e31))
* pause auto summaries while rate limited ([3da4f3d](https://github.com/wnduqrla/RepoBrief/commit/3da4f3dfbe773029ee684a265ba47682121392fa))
* prompt for several repositories in one request ([ab6818b](https://github.com/wnduqrla/RepoBrief/commit/ab6818b5434ae9417ca7f4464ef2df25047869dd))


### Bug Fixes

* accept a single summary without a separator line ([ab61fef](https://github.com/wnduqrla/RepoBrief/commit/ab61fef1b8f267456a4e0a22d983a578ba5d2833))
* auto-open every card of a repo, not just the first ([89adec6](https://github.com/wnduqrla/RepoBrief/commit/89adec6db04773e97f6214ede72b2eac9bcce4f0))
* fetch READMEs from the default branch with case variants ([20dc42f](https://github.com/wnduqrla/RepoBrief/commit/20dc42fef3d981c1d75f41259104ad0b956f7e0a))
* harden batch abort and failure edges ([2e405d5](https://github.com/wnduqrla/RepoBrief/commit/2e405d52c243539add45744c9d8a2c9bbba7e9c9))
* keep auto boxes closed until the summary starts ([cd5e95a](https://github.com/wnduqrla/RepoBrief/commit/cd5e95aab27f6b0c8318b1874c09180e50bea601))
* match the options checkbox to the radios ([4ed8d5e](https://github.com/wnduqrla/RepoBrief/commit/4ed8d5e987b05a972788fc684d2275e10fb3514c))
* quiet auto boxes on dropped connections and bad keys ([16d8095](https://github.com/wnduqrla/RepoBrief/commit/16d8095b72d48192e3cc7ed6c5026c9e23894019))
* read card descriptions outside the star list menu ([efc9479](https://github.com/wnduqrla/RepoBrief/commit/efc94791d8633ae715161d01b362ffa478c67b21))
* read feed descriptions only from text-only elements ([b24f4f6](https://github.com/wnduqrla/RepoBrief/commit/b24f4f647a25fdf83fbcbb7ba0fc5e31703fb386))
* read repository description and language from the page ([35eba98](https://github.com/wnduqrla/RepoBrief/commit/35eba987aafe7a1ed8657da92f462bbf5458a4bb))
* send page-read repository info to the background ([44fdde8](https://github.com/wnduqrla/RepoBrief/commit/44fdde8afacd20d27af69f9816259c621236e48e))
* show the limit error on auto-opened boxes ([87346d6](https://github.com/wnduqrla/RepoBrief/commit/87346d61f40d341e91900992b4c972d66383354a))
* stop auto requests when their card leaves the page ([0de2d05](https://github.com/wnduqrla/RepoBrief/commit/0de2d059ba92fc2c88abd18e5f4e8685fddb3258))

## [1.1.1](https://github.com/wnduqrla/RepoBrief/compare/v1.1.0...v1.1.1) (2026-12-11)


### Bug Fixes

* cache GitHub repository context ([303dfe7](https://github.com/wnduqrla/RepoBrief/commit/303dfe70e7fb8dc98c54e285cc2bc63becd1dc24))
* reduce GitHub API calls per repository ([fff37e6](https://github.com/wnduqrla/RepoBrief/commit/fff37e63855662524bd8179a79dc5c4a44505975))
* skip empty commits in commit lint ([66a6416](https://github.com/wnduqrla/RepoBrief/commit/66a641683f85895fb22ee670df2dd2e8d5b8e038))

## [1.1.0](https://github.com/wnduqrla/RepoBrief/compare/v1.0.0...v1.1.0) (2026-11-28)


### Features

* restyle the privacy policy and add a language switcher ([514ce99](https://github.com/wnduqrla/RepoBrief/commit/514ce999b624b77de81465edc2708913cc31aab1))
