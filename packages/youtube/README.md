# @vpa/youtube

What the scripts know about YouTube's pages. Keeping it in one place means a YouTube markup change
is fixed once for every app.

- `Selectors`: the player, its play button and controls, thumbnail previews, and the
  "Continue watching?" confirm button (matched by structure, so in any language).
- `isPlayerVideo(target)`: a player's main `<video>`, not a thumbnail preview.
- `isYouTubeHost(hostname)`: `youtube.com` and its subdomains.

`@vpa/youtube/testing` builds the same DOM for unit tests: `createFakeVideo`, `createPlayerDom`,
`showConfirmDialog`.
