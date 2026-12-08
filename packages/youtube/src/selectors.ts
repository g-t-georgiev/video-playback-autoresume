/** DOM selectors for the YouTube player elements the scripts interact with. */
export const Selectors = {
  /**
   * The confirm button of the "Video paused. Continue watching?" dialog. Matched
   * by structure rather than by its label, which YouTube translates; the
   * English label stays as a fallback in case the structure changes.
   */
  ConfirmButton: [
    "yt-confirm-dialog-renderer #confirm-button button",
    'ytd-popup-container button[aria-label="Yes"]',
  ].join(", "),
  /** The Polymer dialog around the prompt; YouTube keeps it in the DOM once closed. */
  PromptDialog: "tp-yt-paper-dialog",
  PlayButton: "button.ytp-play-button",
  PlayerWrapper: ".html5-video-player",
  /** Muted previews that play while hovering thumbnails; never resume those. */
  InlinePreview: "#inline-preview-player, ytd-video-preview",
  /** Where the in-player toggle button goes, next to captions and settings. */
  PlayerRightControls: ".ytp-right-controls",
} as const;
