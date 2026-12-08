import { Selectors } from "./selectors";

/** Whether `target` is a player's main video, not a muted thumbnail preview. */
export function isPlayerVideo(target: EventTarget | null): target is HTMLVideoElement {
  return (
    target instanceof HTMLVideoElement &&
    target.closest(Selectors.PlayerWrapper) !== null &&
    target.closest(Selectors.InlinePreview) === null
  );
}
