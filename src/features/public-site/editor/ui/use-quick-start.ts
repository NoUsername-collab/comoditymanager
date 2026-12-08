"use client";

import { useEffect, useState } from "react";
import {
  applyQuickStart,
  isFreshPublicSite,
  type QuickStartAnswers,
} from "@/features/public-site/editor/model/editor-model";
import type { PublicSiteStudioDraft } from "@/features/public-site/editor/model/studio-draft";

/**
 * The four-question guide: open on its own for a fresh site (once per
 * browser), its answers shown in the preview before they are applied.
 */
export function useQuickStart({
  draft,
  photoCount,
  readOnly,
  onFinish,
}: {
  draft: PublicSiteStudioDraft;
  photoCount: number;
  readOnly: boolean;
  /** Apply the answers to the draft. */
  onFinish: (apply: (draft: PublicSiteStudioDraft) => PublicSiteStudioDraft) => void;
}) {
  const [open, setOpen] = useState(false);
  const [answers, setAnswers] = useState<QuickStartAnswers | null>(null);

  useEffect(() => {
    if (readOnly || !isFreshPublicSite(draft, photoCount) || quickStartDismissed()) return;
    setOpen(true);
    // Only on first render: a fresh site opens the guide once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function close() {
    rememberQuickStartDismissed();
    setOpen(false);
    setAnswers(null);
  }

  return {
    open,
    /** The answers so far, for the preview; null before the first one. */
    answers,
    setAnswers,
    start: () => setOpen(true),
    close,
    finish(final: QuickStartAnswers) {
      onFinish((d) => applyQuickStart(d, final));
      close();
    },
  };
}

const QUICK_START_DISMISSED_KEY = "pub-site-quickstart-dismissed";

function quickStartDismissed(): boolean {
  try {
    return localStorage.getItem(QUICK_START_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

function rememberQuickStartDismissed(): void {
  try {
    localStorage.setItem(QUICK_START_DISMISSED_KEY, "1");
  } catch {
    /* private mode */
  }
}
