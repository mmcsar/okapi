"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { subscribeNoop } from "@/lib/browser-store";

export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function isStandaloneDisplay() {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(display-mode: standalone)").matches) return true;
  return Boolean(
    "standalone" in navigator &&
      (navigator as Navigator & { standalone?: boolean }).standalone,
  );
}

function isIosSafari() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const iOS = /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const webkit = /WebKit/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return iOS && webkit;
}

const pwaListeners = new Set<() => void>();
let installedOverride = false;

function subscribePwa(onStoreChange: () => void) {
  pwaListeners.add(onStoreChange);
  return () => {
    pwaListeners.delete(onStoreChange);
  };
}

function getInstalled() {
  return installedOverride || isStandaloneDisplay();
}

function markInstalled() {
  installedOverride = true;
  pwaListeners.forEach((listener) => listener());
}

/** État PWA partagé : installée, prompt Chrome, ou aide iOS. */
export function usePwaInstall() {
  const installed = useSyncExternalStore(
    subscribePwa,
    getInstalled,
    () => false,
  );
  const iosHint = useSyncExternalStore(subscribeNoop, isIosSafari, () => false);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(
    null,
  );

  useEffect(() => {
    if (isStandaloneDisplay()) {
      return;
    }

    function onBip(e: Event) {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    }
    function onInstalled() {
      markInstalled();
      setDeferred(null);
    }

    window.addEventListener("beforeinstallprompt", onBip);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBip);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    if (!deferred) return false;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    setDeferred(null);
    return choice.outcome === "accepted";
  }

  return { installed, deferred, iosHint, canPrompt: Boolean(deferred), install };
}
