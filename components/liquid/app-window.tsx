"use client";

import { createContext, useContext, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

type AppWindow = {
  /** The app's frame. Panels and overlays are drawn inside it, never over the whole page. */
  host: HTMLElement | null;
  /** Whether the frame itself fills the browser window. */
  full: boolean;
  setFull: (full: boolean) => void;
};

export const AppWindowContext = createContext<AppWindow>({
  host: null,
  full: false,
  setFull: () => undefined,
});

export function useAppWindow(): AppWindow {
  return useContext(AppWindowContext);
}

/** Side editors and wide comparisons both scroll within the app frame. */
export function AppSheet({
  open,
  onClose,
  children,
  wide = false,
}: {
  open: boolean;
  wide?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { host } = useAppWindow();
  const opener = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!host || !open) return;
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }, [host, open]);

  if (!host) return null;
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal container={host}>
        <div className="absolute inset-0 z-40 overflow-clip rounded-[inherit]">
          <Dialog.Overlay className="absolute inset-0 bg-story-ink/25 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
          <div className={cn(
            "pointer-events-none absolute inset-0 flex",
            wide ? "items-center justify-center sm:p-4" : "justify-end",
          )}>
            <Dialog.Content
              data-training-panel
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                opener.current?.focus({ preventScroll: true });
              }}
              className={cn(
                "liquid-shell pointer-events-auto relative w-full overflow-y-auto overscroll-contain p-4 shadow-xl shadow-story-ink/15 outline-none [overflow-wrap:anywhere] sm:p-6",
                wide
                  ? "h-full max-h-[var(--sheet-max-height,100%)] max-w-3xl sm:h-auto sm:rounded-xl sm:border"
                  : "h-full max-w-md border-l motion-safe:data-[state=open]:animate-in motion-safe:data-[state=open]:slide-in-from-right motion-safe:data-[state=open]:duration-300",
                // Keep search and sorting from moving the headers or changing the available width.
                "has-[[data-compare-delegates]]:max-w-4xl sm:has-[[data-compare-delegates]]:h-[min(56rem,100%)] sm:has-[[data-compare-delegates]]:[scrollbar-gutter:stable]",
              )}
            >
              {children}
              <Dialog.Close data-training-close className="absolute right-2 top-2 z-20 rounded-md p-3 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
                <X className="h-4 w-4" aria-hidden="true" />
                <span className="sr-only">Close</span>
              </Dialog.Close>
            </Dialog.Content>
          </div>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Something that takes over the whole app window, and only the app window. */
export function WindowOverlay({ children }: { children: React.ReactNode }) {
  const { host } = useAppWindow();
  if (!host) return null;
  return createPortal(
    <div className="liquid-shell absolute inset-0 z-30 overflow-y-auto overscroll-contain rounded-[inherit]">
      {children}
    </div>,
    host
  );
}
