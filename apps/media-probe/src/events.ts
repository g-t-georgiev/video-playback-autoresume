import type { Assessment, CallOrigin } from "@vpa/media-intent";

/** Page state recorded with every event. */
export interface Context {
  session: string;
  /** Wall-clock time, ISO 8601. */
  at: string;
  /** `performance.now()` of this page load. */
  t: number;
  /** The recording's tags when this happened. */
  tags: string[];
  /** Which recording: goes up with each start (0 for events from before recordings existed). */
  recording: number;
  visibility: DocumentVisibilityState;
  focused: boolean;
  /** `navigator.userActivation` (`null` where unsupported). */
  activation: { active: boolean; hasBeenActive: boolean } | null;
}

/** A Media Session handler the page has registered, and who registered it. */
export interface HandlerInfo {
  action: string;
  origin: CallOrigin | null;
  scripts: string[];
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
  | {
      kind: "recording";
      /** `resume`: a page (re)loaded during a recording. */
      state: "start" | "resume";
      url: string;
      lateInstall: boolean;
      mediaSession: boolean;
      /** The handlers registered at that moment, even ones registered before the start. */
      handlers: HandlerInfo[];
    }
  | {
      kind: "recording";
      state: "stop";
      /** `auto`: no activity for `idleMinutes` (see `autoStopMinutes`). */
      reason: "user" | "auto";
      idleMinutes?: number;
    }
  /** The tags changed during a recording: the new ones are in `tags`. */
  | { kind: "tags" }
  | { kind: "page"; type: string }
  | { kind: "lifecycle"; type: string; media: number }
  | { kind: "input"; type: string; key: string | null; target: string }
  | ({ kind: "handler"; registered: boolean } & HandlerInfo)
  | { kind: "action"; action: string }
  | {
      kind: "call";
      method: "play" | "pause";
      media: number;
      origin: CallOrigin | null;
      scripts: string[];
      frames: string[];
    }
  | MediaEventData
  /** Only in events stored before recordings and tags existed. */
  | { kind: "install"; url: string; lateInstall: boolean; mediaSession: boolean }
  | { kind: "scenario" };

export type ProbeEvent = Context & EventData;
export type MediaEvent = Context & MediaEventData;

export const isMediaEvent = (event: ProbeEvent): event is MediaEvent => event.kind === "media";

/**
 * Brings an event stored before tags existed up to date, in place: its
 * `scenario` becomes its only tag, and it belongs to recording 0.
 */
export function upgradeEvent(event: ProbeEvent): ProbeEvent {
  const old = event as Partial<ProbeEvent> & { scenario?: string | null };
  if (!Array.isArray(old.tags)) {
    old.tags = old.scenario ? [old.scenario] : [];
    old.recording ??= 0;
    delete old.scenario;
  }
  return event;
}
