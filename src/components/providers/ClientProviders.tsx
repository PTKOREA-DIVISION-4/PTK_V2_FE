"use client";

import React from "react";
import { FactbookProvider } from "@/lib/store";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { FeedbackProvider } from "@/features/qa-feedback/FeedbackProvider";

export function ClientProviders({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <FactbookProvider>
        <FeedbackProvider>{children}</FeedbackProvider>
      </FactbookProvider>
    </ToastProvider>
  );
}
