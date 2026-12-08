import type { Assessment, CallOrigin } from "@vpa/media-intent";

/** Page state recorded with every event. */
export interface Context {
  session: string;
  /** Wall-clock time, ISO 8601. */
  at: string;
  /** `performance.now()` of this page load. */
  t: number;
  scenario: string | null;
  visibility: DocumentVisibilityState;
  focused: boolean;
  /** `navigator.userActivation` (`null` where unsupported). */
  activation: { active: boolean; hasBeenActive: boolean } | null;
}

export type MediaEventData = {
  kind: "media";
  type: "play" | "pause";
  media: number;
  player: boolean;
  prompt: boolean;
  activeElement: string;
  playbackState: MediaSessionPlaybackState | null;
} & Omit<Assessment, "activation">;

export type EventData =
  | { kind: "install"; url: string; lateInstall: boolean; mediaSession: boolean }
  | { kind: "scenario" }
  | { kind: "page"; type: string }
  | { kind: "lifecycle"; type: string; media: number }
  | { kind: "input"; type: string; key: string | null; target: string }
  | {
      kind: "handler";
      action: string;
      registered: boolean;
      origin: CallOrigin | null;
      scripts: string[];
    }
  | { kind: "action"; action: string }
  | {
      kind: "call";
      method: "play" | "pause";
      media: number;
      origin: CallOrigin | null;
      scripts: string[];
      frames: string[];
    }
  | MediaEventData;

export type ProbeEvent = Context & EventData;
export type MediaEvent = Context & MediaEventData;

export const isMediaEvent = (event: ProbeEvent): event is MediaEvent => event.kind === "media";
