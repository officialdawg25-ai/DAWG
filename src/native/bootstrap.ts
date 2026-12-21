import { App as CapApp, type URLOpenListenerEvent } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { SystemBars, SystemBarsStyle } from "@capacitor/core";
import { Keyboard } from "@capacitor/keyboard";
import { SplashScreen } from "@capacitor/splash-screen";
import { supabase } from "../lib/supabase";
import { APP_SCHEME, isNative, platform } from "./platform";

let started = false;

/** One-time native setup. Safe to call on the web (it does nothing there). */
export function initNative(): void {
  if (!isNative || started) return;
  started = true;
  document.documentElement.classList.add("is-native", `platform-${platform}`);
  // Stop iOS zooming the page when a small form field gains focus (app-only; the website keeps pinch-zoom).
  document.querySelector('meta[name="viewport"]')?.setAttribute("content", "width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover");

  // Pause Supabase token refresh while backgrounded; resume (and refresh if stale) on return.
  void CapApp.addListener("appStateChange", ({ isActive }) => {
    if (!supabase) return;
    if (isActive) void supabase.auth.startAutoRefresh();
    else void supabase.auth.stopAutoRefresh();
  });

  // Email confirmation / password-reset links: com.dawgclothing.app://auth/callback?code=…
  void CapApp.addListener("appUrlOpen", (event: URLOpenListenerEvent) => { void handleDeepLink(event.url); });
  void CapApp.getLaunchUrl().then(launch => { if (launch?.url) void handleDeepLink(launch.url); });

  // Open links to other sites in the system in-app browser instead of replacing the store.
  document.addEventListener("click", event => {
    const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!anchor) return;
    const href = anchor.href;
    if (!/^https?:/i.test(href) || new URL(href).origin === window.location.origin) return;
    event.preventDefault();
    void Browser.open({ url: href, presentationStyle: "popover" });
  }, true);

  void Keyboard.setAccessoryBarVisible({ isVisible: true }).catch(() => undefined);
}

/** Hide the native launch screen once the first frame has rendered. */
export function hideSplash(): void {
  if (!isNative) return;
  requestAnimationFrame(() => { void SplashScreen.hide({ fadeOutDuration: 250 }).catch(() => undefined); });
}

let lastBarStyle: SystemBarsStyle | null = null;
/** `onDark`: the content under the status bar is dark (e.g. the homepage hero), so use light icons. */
export function setStatusBarForSurface(onDark: boolean): void {
  if (!isNative) return;
  const style = onDark ? SystemBarsStyle.Dark : SystemBarsStyle.Light;
  if (style === lastBarStyle) return;
  lastBarStyle = style;
  void SystemBars.setStyle({ style }).catch(() => undefined);
}

async function handleDeepLink(raw: string): Promise<void> {
  let url: URL;
  try { url = new URL(raw); } catch { return; }
  const isOurs = url.protocol === `${APP_SCHEME}:` || url.protocol === "https:";
  if (!isOurs) return;

  // Supabase PKCE (?code=) or implicit (#access_token=) auth callbacks.
  const code = url.searchParams.get("code");
  const fragment = new URLSearchParams(url.hash.replace(/^#/, ""));
  const errorDescription = url.searchParams.get("error_description") || fragment.get("error_description");
  if (errorDescription) {
    window.dispatchEvent(new CustomEvent("dawg:notice", { detail: errorDescription.replace(/\+/g, " ") }));
    window.location.hash = "#/account";
    return;
  }
  if (supabase && code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) window.dispatchEvent(new CustomEvent("dawg:notice", { detail: "This link has expired or was already used. Please request a new one." }));
    window.location.hash = "#/account";
    void Browser.close().catch(() => undefined);
    return;
  }
  const access_token = fragment.get("access_token");
  const refresh_token = fragment.get("refresh_token");
  if (supabase && access_token && refresh_token) {
    await supabase.auth.setSession({ access_token, refresh_token });
    window.location.hash = "#/account";
    return;
  }

  // Plain deep link into the store, e.g. com.dawgclothing.app://product/kenn-hoodie
  const path = url.protocol === "https:" ? url.hash.replace(/^#\/?/, "") : `${url.host}${url.pathname}`.replace(/^\/+|\/+$/g, "");
  if (path) window.location.hash = `#/${path}`;
}
