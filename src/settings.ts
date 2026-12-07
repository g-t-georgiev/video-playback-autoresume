import type { KeyValueStore } from "./storage";

export interface Position {
  left: number;
  top: number;
}

export interface SettingsValues {
  /** Whether auto-resume is switched on. */
  enabled: boolean;
  /** Where the user dragged the widget, or `null` for the default corner. */
  position: Position | null;
}

export type SettingKey = keyof SettingsValues;

export const defaultSettings: Readonly<SettingsValues> = {
  enabled: true,
  position: null,
};

/** Rejects values of the wrong shape, e.g. written by an older version or another script. */
const validators: { [K in SettingKey]: (value: unknown) => value is SettingsValues[K] } = {
  enabled: (value): value is boolean => typeof value === "boolean",
  position: (value): value is Position | null =>
    value === null ||
    (typeof value === "object" &&
      Number.isFinite((value as Position).left) &&
      Number.isFinite((value as Position).top)),
};

type SettingListener<K extends SettingKey> = (value: SettingsValues[K]) => void;

/** Typed, validated settings on top of any `KeyValueStore`. */
export class Settings {
  constructor(private readonly store: KeyValueStore) {}

  async get<K extends SettingKey>(key: K): Promise<SettingsValues[K]> {
    const value = await this.store.get(key);
    return validators[key](value) ? value : defaultSettings[key];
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
