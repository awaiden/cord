import { useTheme } from "@/components/theme-provider";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt: () => Promise<void>;
}

export type SwStatus = "unsupported" | "insecure" | "registering" | "registered" | "error";
export type InstallResult = "accepted" | "dismissed" | "ios-guide" | "unavailable";

interface PwaContextValue {
  isOnline: boolean;
  isInstalled: boolean;
  canInstall: boolean;
  isIosInstallable: boolean;
  iosGuideOpen: boolean;
  setIosGuideOpen: (open: boolean) => void;
  swStatus: SwStatus;
  updateAvailable: boolean;
  installApp: () => Promise<InstallResult>;
  applyUpdate: () => void;
  checkForUpdates: () => Promise<void>;
}

const PwaContext = createContext<PwaContextValue>({
  isOnline: true,
  isInstalled: false,
  canInstall: false,
  isIosInstallable: false,
  iosGuideOpen: false,
  setIosGuideOpen: () => {},
  swStatus: "unsupported",
  updateAvailable: false,
  installApp: async () => "unavailable",
  applyUpdate: () => {},
  checkForUpdates: async () => {},
});

function detectStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;
}

function detectIos(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const isIDevice = /iPad|iPhone|iPod/.test(ua);
  const isIpadOs = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return isIDevice || isIpadOs;
}

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const { resolvedTheme } = useTheme();
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const [isInstalled, setIsInstalled] = useState(detectStandalone);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const [swStatus, setSwStatus] = useState<SwStatus>("unsupported");
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const reloadingRef = useRef(false);

  const isIos = detectIos();
  const isIosInstallable = isIos && !isInstalled;

  // Online / offline tracking
  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  // Install prompt + installed detection
  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      toast.success("Cord was installed");
    };
    const mql = window.matchMedia("(display-mode: standalone)");
    const onDisplayChange = () => setIsInstalled(detectStandalone());

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    mql.addEventListener("change", onDisplayChange);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
      mql.removeEventListener("change", onDisplayChange);
    };
  }, []);

  const applyUpdate = useCallback(() => {
    const worker = waitingWorker ?? registrationRef.current?.waiting ?? null;
    if (!worker) {
      window.location.reload();
      return;
    }
    worker.postMessage({ type: "SKIP_WAITING" });
  }, [waitingWorker]);

  const applyUpdateRef = useRef(applyUpdate);
  applyUpdateRef.current = applyUpdate;

  // Service worker registration
  useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      setSwStatus("unsupported");
      return;
    }
    if (!window.isSecureContext) {
      setSwStatus("insecure");
      return;
    }

    let cancelled = false;

    const announceUpdate = (worker: ServiceWorker) => {
      if (cancelled) return;
      setWaitingWorker(worker);
      toast("A new version of Cord is ready", {
        id: "cord-pwa-update",
        duration: Infinity,
        action: { label: "Reload", onClick: () => applyUpdateRef.current() },
      });
    };

    const onControllerChange = () => {
      if (reloadingRef.current) return;
      reloadingRef.current = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    setSwStatus("registering");
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then((registration) => {
        if (cancelled) return;
        registrationRef.current = registration;
        setSwStatus("registered");

        if (registration.waiting && navigator.serviceWorker.controller) {
          announceUpdate(registration.waiting);
        }

        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) {
              announceUpdate(installing);
            }
          });
        });
      })
      .catch(() => {
        if (!cancelled) setSwStatus("error");
      });

    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };
  }, []);

  // Keep browser chrome color in sync with the active theme
  useEffect(() => {
    const color = resolvedTheme === "light" ? "#f3f4f6" : "#1e1f22";
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "theme-color";
      document.head.appendChild(meta);
    }
    meta.content = color;
  }, [resolvedTheme]);

  const installApp = useCallback(async (): Promise<InstallResult> => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      return choice.outcome;
    }
    if (isIosInstallable) {
      setIosGuideOpen(true);
      return "ios-guide";
    }
    return "unavailable";
  }, [deferredPrompt, isIosInstallable]);

  const checkForUpdates = useCallback(async () => {
    const registration = registrationRef.current;
    if (!registration) return;
    try {
      await registration.update();
      if (!registration.waiting && !registration.installing) {
        toast.success("Cord is up to date");
      }
    } catch {
      toast.error("Could not check for updates");
    }
  }, []);

  return (
    <PwaContext.Provider
      value={{
        isOnline,
        isInstalled,
        canInstall: deferredPrompt !== null && !isInstalled,
        isIosInstallable,
        iosGuideOpen,
        setIosGuideOpen,
        swStatus,
        updateAvailable: waitingWorker !== null,
        installApp,
        applyUpdate,
        checkForUpdates,
      }}
    >
      {children}
    </PwaContext.Provider>
  );
}

export function usePwa() {
  return useContext(PwaContext);
}
