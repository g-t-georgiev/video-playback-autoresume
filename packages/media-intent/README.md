# @vpa/media-intent

Tells **who plays and pauses media**: the user (media keys, OS media controls, headset buttons,
clicks, key presses), YouTube's own code, the console or an extension.

```ts
const tracker = new MediaIntentTracker({ calls: "track" }).install();

document.addEventListener(
  "pause",
  (event) => {
    const { verdict, userIntent } = tracker.assess(event.target as HTMLVideoElement, "pause");
  },
  { capture: true },
);
```

| Signal                                    | How                                                                              |
| ----------------------------------------- | -------------------------------------------------------------------------------- |
| Media Session (`navigator.mediaSession`)  | Wraps `setActionHandler`, so the page's handlers report each action              |
| Trusted input                             | `pointerdown`/`keydown` with `isTrusted`; keys typed into fields aren't recorded |
| User Activation                           | `navigator.userActivation.isActive`, reported next to the verdict                |
| `play()`/`pause()` calls (`calls` option) | `track`: that a call happened; `trace`: who made it, from the stack              |

The verdict is the first that applies: `media-session` → `user-input` → the caller (`console`,
`extension`, `page-script`, `unknown`) → `native` (no JS call: the browser itself).

## Requirements and limits

- Install it **in the page's JS world, before the page's scripts** (`document-start`; for an
  extension, a `"world": "MAIN"` content script). Handlers registered earlier aren't wrapped.
- Only one tracker can be installed at a time; `uninstall()` restores what it patched.
- `userActivation.isActive` stays true for about 5 s after any input, so `true` proves little;
  `false` rules user input out.
- `calls` can switch between `track` and `trace` while installed (e.g. `trace` only while
  diagnosing), but not to or from `off`, which leaves the prototype unpatched. With `track` or
  `trace`, Media Session handler registrations always carry their stack.
- `trace` relies on the wrappers' names (`mediaIntent*`) to drop its own stack frames: don't
  minify it. Console detection is per engine (Chromium `<anonymous>`, Firefox
  `debugger eval code`; Safari is unverified), and async hops cut stacks.
