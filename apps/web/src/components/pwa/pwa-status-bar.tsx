import { PlusSquare, Share, WifiOff, X } from "lucide-react";
import { usePwa } from "./pwa-context";

export function PwaStatusBar() {
  const { isOnline, iosGuideOpen, setIosGuideOpen } = usePwa();

  return (
    <>
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed top-[max(0.5rem,env(safe-area-inset-top))] left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-300 shadow-lg backdrop-blur-md"
        >
          <WifiOff className="size-3.5" />
          Offline — cached mode
        </div>
      )}

      {iosGuideOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 p-4 backdrop-blur-xs sm:items-center"
          onClick={() => setIosGuideOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="w-full max-w-sm rounded-xl border border-border bg-card p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 id="ios-install-title" className="text-base font-semibold">
                Install Cord on iOS
              </h2>
              <button
                type="button"
                onClick={() => setIosGuideOpen(false)}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Close install guide"
              >
                <X className="size-4" />
              </button>
            </div>
            <ol className="mt-4 space-y-3 text-sm text-muted-foreground">
              <li className="flex items-center gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                  <Share className="size-4" />
                </span>
                Tap the <strong className="text-foreground">Share</strong> button in Safari.
              </li>
              <li className="flex items-center gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                  <PlusSquare className="size-4" />
                </span>
                Choose <strong className="text-foreground">Add to Home Screen</strong>.
              </li>
            </ol>
          </div>
        </div>
      )}
    </>
  );
}
