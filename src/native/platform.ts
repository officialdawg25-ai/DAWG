import { Capacitor } from "@capacitor/core";

/** True when running inside the iOS/Android Capacitor shell (not a browser). */
export const isNative = Capacitor.isNativePlatform();
export const platform = Capacitor.getPlatform() as "ios" | "android" | "web";

/** App identifier, also used as the custom URL scheme for auth deep links. */
export const APP_SCHEME = "com.dawgclothing.app";

/** Where Supabase should send users back to after email confirmation / password reset. */
export function authRedirectUrl(flow: "signup" | "recovery"): string {
  if (isNative) return `${APP_SCHEME}://auth/callback?flow=${flow}`;
  // Web: the site root. Supabase appends its own #access_token=… fragment, which a "#/account" route would break.
  return `${window.location.origin}/`;
}
