import { useEffect, useRef, useState } from "react";
import { App as CapApp } from "@capacitor/app";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { Network } from "@capacitor/network";
import { isNative } from "./platform";

/**
 * Android hardware/gesture back. The handler returns true when it consumed the
 * event (closed a modal, went back a page); otherwise the app is sent to the
 * background, matching platform convention.
 */
export function useBackButton(handler: () => boolean): void {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!isNative) return;
    const sub = CapApp.addListener("backButton", () => { if (!ref.current()) void CapApp.minimizeApp(); });
    return () => { void sub.then(s => s.remove()); };
  }, []);
}

/** Reliable online/offline state (native network APIs in the app, navigator.onLine on the web). */
export function useOnline(onReconnect?: () => void): boolean {
  const [online, setOnline] = useState(() => typeof navigator === "undefined" ? true : navigator.onLine);
  const reconnect = useRef(onReconnect);
  reconnect.current = onReconnect;
  useEffect(() => {
    let previous = online;
    const update = (next: boolean) => {
      setOnline(next);
      if (next && !previous) reconnect.current?.();
      previous = next;
    };
    void Network.getStatus().then(s => update(s.connected)).catch(() => undefined);
    const sub = Network.addListener("networkStatusChange", s => update(s.connected));
    return () => { void sub.then(s => s.remove()); };
  }, []);
  return online;
}

export const haptics = {
  tap: () => { if (isNative) void Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined); },
  success: () => { if (isNative) void Haptics.notification({ type: NotificationType.Success }).catch(() => undefined); },
  warning: () => { if (isNative) void Haptics.notification({ type: NotificationType.Warning }).catch(() => undefined); },
};
