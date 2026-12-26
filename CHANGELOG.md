# Changelog

All notable changes to Video Playback Autoresume. Versions follow [Semantic Versioning](https://semver.org);
each one is tagged `vX.Y.Z` and published as a GitHub Release.

## [1.2.0](https://github.com/g-t-georgiev/video-playback-autoresume/compare/v1.1.2...v1.2.0) - 2026-12-26

### Features

- **autoresume:** toolbar button with each tab's resume count, and a click to turn it on or off ([7b3711d](https://github.com/g-t-georgiev/video-playback-autoresume/commit/7b3711d0e40bcfad73584235c183304933d26903))

## [1.1.2](https://github.com/g-t-georgiev/video-playback-autoresume/compare/v1.1.1...v1.1.2) - 2026-12-13

### Fixes

- **extension-kit:** require Firefox 140 and Firefox for Android 142 ([#48](https://github.com/g-t-georgiev/video-playback-autoresume/pull/48))

## [1.1.1](https://github.com/g-t-georgiev/video-playback-autoresume/compare/v1.1.0...v1.1.1) - 2026-12-12

### Fixes

- **autoresume:** time the Media Session input window from the handler's end ([#42](https://github.com/g-t-georgiev/video-playback-autoresume/pull/42))

## [1.1.0](https://github.com/g-t-georgiev/video-playback-autoresume/compare/v1.0.1...v1.1.0) - 2026-12-12

### Features

- **media-intent:** switch between track and trace while installed ([46fc59c](https://github.com/g-t-georgiev/video-playback-autoresume/commit/46fc59c6fc0f6952474439a87c787375b71e5cc1))

## [1.0.1](https://github.com/g-t-georgiev/video-playback-autoresume/compare/v1.0.0...v1.0.1) - 2026-12-08

### Fixes

- resume the new video when the page replaces it during the resume delay ([#34](https://github.com/g-t-georgiev/video-playback-autoresume/pull/34))

## 1.0.0 - 2026-12-08

### Features

- **media-intent:** let the tracker ignore input on its own UI ([6d7e875](https://github.com/g-t-georgiev/video-playback-autoresume/commit/6d7e8758dcfada1e2ffb3839ad82d67ac9a1f5f4))
- **extension-kit:** pack each extension as a zip ([964e91c](https://github.com/g-t-georgiev/video-playback-autoresume/commit/964e91cb7b95420bff4bba16bc6874220ca57be9))
- **extension-kit:** bundle extra scripts and copy static files ([d1bf6ff](https://github.com/g-t-georgiev/video-playback-autoresume/commit/d1bf6fff9cb87f561962d80fd6704f9caa7c724e))
- **widget:** collapse, options menu, resume toast, player button; core and CI fixes ([f9bfd92](https://github.com/g-t-georgiev/video-playback-autoresume/commit/f9bfd92bbac4a94360fb2db17e558f625ecae222))
- **widget:** add collapse, options menu, resume toast and player button ([4d2886d](https://github.com/g-t-georgiev/video-playback-autoresume/commit/4d2886d97ee422bbfaf96bb87da24a89de676282))
- **widget:** persist toggle and position, restyle the pane ([4457fb2](https://github.com/g-t-georgiev/video-playback-autoresume/commit/4457fb23d0daaf4f541fbe07da791048e8d407ab))
- **storage:** add storage backends and typed settings ([84a5665](https://github.com/g-t-georgiev/video-playback-autoresume/commit/84a5665f9e5309099c3ca5d96dc5531dbb837549))
- rework into TypeScript with Vite+, Bun, Brave scriptlet and MV3 extension builds ([44dbef3](https://github.com/g-t-georgiev/video-playback-autoresume/commit/44dbef3212521e5589736f0b21860d3a69ffe12b))
- **extension:** add brand icon and render extension icons ([2da6b65](https://github.com/g-t-georgiev/video-playback-autoresume/commit/2da6b6512c85d357b172d1bc860737081d271e57))

### Fixes

- **autoresume:** ended videos, user-opened dialogs; real-OS e2e and a probe panel ([8618246](https://github.com/g-t-georgiev/video-playback-autoresume/commit/861824686e752df50d300733cc604af2d8b9f859))
- **media-intent:** tell console and evaluate() calls apart in WebKit ([1bdf72d](https://github.com/g-t-georgiev/video-playback-autoresume/commit/1bdf72d1544a53d29d2611b203235a95cfaa837e))
- **autoresume:** never confirm a dialog the user opened ([d110848](https://github.com/g-t-georgiev/video-playback-autoresume/commit/d1108483b6cde900c9b694aa9a1f111270b0d632))
- **autoresume:** don't replay a video that reached its end ([40c5ac0](https://github.com/g-t-georgiev/video-playback-autoresume/commit/40c5ac08f9d6bbaf5917bce93776dc837a52f39a))
- **autoresume:** leave headset button pauses alone in a focused window ([621f2a6](https://github.com/g-t-georgiev/video-playback-autoresume/commit/621f2a62c176fcb4bf13f3f6be7985c79a138ccc))
- **autoresume:** confirm the prompt in hidden pages and leave media key pauses alone ([42b14df](https://github.com/g-t-georgiev/video-playback-autoresume/commit/42b14df9680d03defde36ef5ed0b8675fff85376))
- **autoresume:** leave media key pauses alone in a focused window ([4a3be2b](https://github.com/g-t-georgiev/video-playback-autoresume/commit/4a3be2b381bc444f34ddadfb2542ac4d3d094bc3))
- **autoresume:** confirm the prompt while the page is hidden ([1774d43](https://github.com/g-t-georgiev/video-playback-autoresume/commit/1774d4352ca03aae26406d03c48d2f6eb51e207f))
- **media-intent:** drop the tracker's private-method frame from stacks ([3c9b1d7](https://github.com/g-t-georgiev/video-playback-autoresume/commit/3c9b1d7abcffdb26e1ae363d45edf08920caaf5b))
- **core:** only resume on the prompt while the page is in the background ([375d8c8](https://github.com/g-t-georgiev/video-playback-autoresume/commit/375d8c807ebab1efcc10ad5fef5e333c0298f1d7))
- steady widget dragging, back-to-back prompt resumes, faster e2e ([57b4d5e](https://github.com/g-t-georgiev/video-playback-autoresume/commit/57b4d5e661380feee72d352336b1f5db63715562))
- **resumer:** don't take the widget's own confirm click for user input ([877fb85](https://github.com/g-t-georgiev/video-playback-autoresume/commit/877fb854045a55b7cdf540d8e5777f81dd72338d))
- **widget:** stop the pane jumping when a drag starts or ends ([cbdeecd](https://github.com/g-t-georgiev/video-playback-autoresume/commit/cbdeecd7a8b55b520b4a9c8f0f57e1af118bdbb3))
- **bootstrap:** only run in the top-level page ([6ea8d3a](https://github.com/g-t-georgiev/video-playback-autoresume/commit/6ea8d3af41efb0a021a4b085825438d04a488e3c))
- **core:** confirm the prompt in any language and stop watching the DOM ([c3452e5](https://github.com/g-t-georgiev/video-playback-autoresume/commit/c3452e50b6702beb81f80d21f52aa51f2bf51796))
- **core:** treat clicks inside the player as user pauses ([00f806f](https://github.com/g-t-georgiev/video-playback-autoresume/commit/00f806f4c4f46e8dba1f63dc8bb99afc0b4330a7))
- **core:** harden auto-resume timing around start, space and stop ([1ce97d9](https://github.com/g-t-georgiev/video-playback-autoresume/commit/1ce97d901bb63cdff70c749002ebc19030b1167c))
- add format settings ([07eac78](https://github.com/g-t-georgiev/video-playback-autoresume/commit/07eac7825e7766c9be3db825c78788ab672afd46))
