import type { KeyValueStore } from "./storage";

/**
 * Where the pane sits: `x` px from the `anchor` edge and `y` px from the top.
 * Anchoring to the nearer side keeps the pane against that edge when it
 * collapses, expands or the window is resized.
 */
export interface Position {
  anchor: "left" | "right";
  x: number;
  y: number;
}

export interface SettingsValues {
  /** Whether auto-resume is switched on. */
  enabled: boolean;
  /** Whether the pane is shrunk to its icon. */
  collapsed: boolean;
  /** Whether to show a notification each time playback is resumed. */
  notify: boolean;
  /** Whether to add an on/off button to the player's control bar. */
  playerButton: boolean;
  /** Where the user dragged the pane, or `null` for the default corner. */
  position: Position | null;
}

export type SettingKey = keyof SettingsValues;

/** Settings that are plain on/off switches. */
export type FlagKey = {
  [K in SettingKey]: SettingsValues[K] extends boolean ? K : never;
}[SettingKey];

export const defaultSettings: Readonly<SettingsValues> = {
  enabled: true,
  collapsed: false,
  notify: true,
  playerButton: true,
  position: null,
};

const isBoolean = (value: unknown): value is boolean => typeof value === "boolean";

/** Rejects values of the wrong shape, e.g. written by an older version or another script. */
const validators: { [K in SettingKey]: (value: unknown) => value is SettingsValues[K] } = {
  enabled: isBoolean,
  collapsed: isBoolean,
  notify: isBoolean,
  playerButton: isBoolean,
  position: (value): value is Position | null => {
    if (value === null) return true;
    if (typeof value !== "object") return false;

    const { anchor, x, y } = value as Partial<Position>;
    return (anchor === "left" || anchor === "right") && Number.isFinite(x) && Number.isFinite(y);
  },
};

type SettingListener<K extends SettingKey> = (value: SettingsValues[K]) => void;

/** Typed, validated settings on top of any `KeyValueStore`. */
export class Settings {
  constructor(private readonly store: KeyValueStore) {}

  async get<K extends SettingKey>(key: K): Promise<SettingsValues[K]> {
    const value = await this.store.get(key);
    return validators[key](value) ? value : defaultSettings[key];
  }

  async getAll(): Promise<SettingsValues> {
    const keys = Object.keys(defaultSettings) as SettingKey[];
    const values = await Promise.all(keys.map((key) => this.get(key)));

    return Object.fromEntries(keys.map((key, i) => [key, values[i]])) as unknown as SettingsValues;
  }

  set<K extends SettingKey>(key: K, value: SettingsValues[K]): Promise<void> {
    return this.store.set(key, value);
  }

  /** Follows changes to `key` made in other tabs. Returns an unsubscribe function. */
  watch<K extends SettingKey>(key: K, listener: SettingListener<K>): () => void {
    return this.store.subscribe((changedKey, value) => {
      if (changedKey !== key) return;
      listener(validators[key](value) ? value : defaultSettings[key]);
    });
  }
}
