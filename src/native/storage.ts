import { Preferences } from "@capacitor/preferences";
import { isNative } from "./platform";

/**
 * Durable key/value storage.
 *
 * In the browser this is plain localStorage. In the native app the WebView's
 * localStorage can be evicted by the OS (notably iOS under storage pressure),
 * so values are mirrored to Capacitor Preferences (UserDefaults /
 * SharedPreferences) and restored into localStorage on launch, before React
 * renders. Reads stay synchronous so existing code paths keep working.
 */
const MIRRORED_KEYS = ["dawg-cart", "dawg-catalogue-cache"] as const;

export async function hydrateDurableStorage(): Promise<void> {
  if (!isNative) return;
  await Promise.all(MIRRORED_KEYS.map(async key => {
    try {
      const { value } = await Preferences.get({ key });
      if (value !== null && localStorage.getItem(key) === null) localStorage.setItem(key, value);
    } catch (err) { console.warn("DAWG storage hydrate:", key, err); }
  }));
}

export function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch { return fallback; }
}

export function writeStored(key: string, value: unknown): void {
  const raw = JSON.stringify(value);
  try { localStorage.setItem(key, raw); } catch (err) { console.warn("DAWG storage write:", key, err); }
  if (isNative) void Preferences.set({ key, value: raw }).catch(err => console.warn("DAWG durable write:", key, err));
}

/** Async storage adapter for the Supabase Auth session in the native app. */
export const nativeAuthStorage = {
  getItem: async (key: string) => (await Preferences.get({ key })).value,
  setItem: async (key: string, value: string) => { await Preferences.set({ key, value }); },
  removeItem: async (key: string) => { await Preferences.remove({ key }); },
};
