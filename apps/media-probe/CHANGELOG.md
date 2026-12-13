# Changelog

All notable changes to the Media Intent Probe. Versions follow [Semantic Versioning](https://semver.org);
each one is tagged `media-probe-vX.Y.Z` and published as a GitHub Release.

## [0.1.1](https://github.com/g-t-georgiev/video-playback-autoresume/compare/media-probe-v0.1.0...media-probe-v0.1.1) - 2026-12-13

### Fixes

- **extension-kit:** require Firefox 140 and Firefox for Android 142 ([#48](https://github.com/g-t-georgiev/video-playback-autoresume/pull/48))

## 0.1.0 - 2026-12-12

### Features

- **media-probe:** show expected verdicts per preset tag ([60a99e5](https://github.com/g-t-georgiev/video-playback-autoresume/commit/60a99e52d127b108ceab0632111d80b99b374a4f))
- **media-probe:** stop a recording after a chosen idle time ([bd93dbe](https://github.com/g-t-georgiev/video-playback-autoresume/commit/bd93dbeb3da4d0ff8b419f74ac763d98df0e20b0))
- **media-probe:** tag chips and start/stop in the panel and popup ([715f913](https://github.com/g-t-georgiev/video-playback-autoresume/commit/715f91388d994ea44017ef1e2103a4757b17fe7d))
- **media-probe:** record only between start and stop, with tags ([a15da95](https://github.com/g-t-georgiev/video-playback-autoresume/commit/a15da95dd0124f7ef1cb10c92f44de80e84014f0))
- **media-intent:** switch between track and trace while installed ([46fc59c](https://github.com/g-t-georgiev/video-playback-autoresume/commit/46fc59c6fc0f6952474439a87c787375b71e5cc1))
- **media-probe:** add an in-page panel for every build ([dc35f45](https://github.com/g-t-georgiev/video-playback-autoresume/commit/dc35f4579459a05fc53357b65e33366c395fb3f6))
- **media-intent:** let the tracker ignore input on its own UI ([6d7e875](https://github.com/g-t-georgiev/video-playback-autoresume/commit/6d7e8758dcfada1e2ffb3839ad82d67ac9a1f5f4))
- **extension-kit:** pack each extension as a zip ([af7ad6b](https://github.com/g-t-georgiev/video-playback-autoresume/commit/af7ad6bbed3206ea64ef5f35c25c988f22e35646))
- **media-probe:** build the extension for Safari 18+ ([3014633](https://github.com/g-t-georgiev/video-playback-autoresume/commit/301463397b0a93788f4d362917935243d93cf325))
- **media-probe:** add the media intent probe app ([dce355b](https://github.com/g-t-georgiev/video-playback-autoresume/commit/dce355b781cbfae10db2da1f95687441e489a80a))
- **extension-kit:** bundle extra scripts and copy static files ([d1bf6ff](https://github.com/g-t-georgiev/video-playback-autoresume/commit/d1bf6fff9cb87f561962d80fd6704f9caa7c724e))

### Fixes

- **media-intent:** tell console and evaluate() calls apart in WebKit ([1bdf72d](https://github.com/g-t-georgiev/video-playback-autoresume/commit/1bdf72d1544a53d29d2611b203235a95cfaa837e))
- **media-probe:** mock playback in every WebKit build, not only without WebAudio ([9bfd676](https://github.com/g-t-georgiev/video-playback-autoresume/commit/9bfd676af6d0cbba3ddb9580b65851b1d70ad622))
- **media-intent:** drop the tracker's private-method frame from stacks ([3c9b1d7](https://github.com/g-t-georgiev/video-playback-autoresume/commit/3c9b1d7abcffdb26e1ae363d45edf08920caaf5b))
