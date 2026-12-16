"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import { MessageSquarePlus } from "lucide-react";
import { FeedbackDrawer } from "@/features/qa-feedback/FeedbackDrawer";
import type { ProjectBundle, QaFeedbackStage, SlideDraft } from "@/lib/types";

export interface StudioFeedbackContext {
  bundle: ProjectBundle;
  stage: QaFeedbackStage;
  selectedSlide?: SlideDraft;
}

interface FeedbackLauncherContextValue {
  setStudioContext: (ctx: StudioFeedbackContext | null) => void;
}

const FeedbackLauncherContext = createContext<FeedbackLauncherContextValue>({
  setStudioContext: () => {},
});

export function useFeedbackLauncher() {
  return useContext(FeedbackLauncherContext);
}

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [studioCtx, setStudioCtx] = useState<StudioFeedbackContext | null>(
    null
  );

  const setStudioContext = useCallback(
    (ctx: StudioFeedbackContext | null) => {
      setStudioCtx(ctx);
    },
    []
  );

  const value = useMemo(
    () => ({ setStudioContext }),
    [setStudioContext]
  );

  const isAdminMonitor = pathname?.startsWith("/admin/monitor") ?? false;
  const fallbackStage: QaFeedbackStage = pathname?.startsWith("/projects/new")
    ? "WIZARD"
    : "HOME";

  return (
    <FeedbackLauncherContext.Provider value={value}>
      {children}

      {!isAdminMonitor && !open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="피드백 작성"
          className="fixed bottom-3 right-4 z-40 inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-[14px] font-medium text-white shadow-lg transition-transform hover:scale-[1.02] hover:bg-ink-muted cursor-pointer"
        >
          <MessageSquarePlus className="h-4 w-4 shrink-0" />
          <span>피드백 작성</span>
        </button>
      )}

      {!isAdminMonitor && (
        <FeedbackDrawer
          open={open}
          onClose={() => setOpen(false)}
          bundle={studioCtx?.bundle ?? null}
          stage={studioCtx?.stage ?? fallbackStage}
          selectedSlide={studioCtx?.selectedSlide}
        />
      )}
    </FeedbackLauncherContext.Provider>
  );
}
