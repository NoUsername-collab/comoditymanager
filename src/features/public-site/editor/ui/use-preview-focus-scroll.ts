"use client";

import { useEffect, useRef } from "react";
import type { previewFocusFor } from "@/features/public-site/editor/model/editor-model";

type PreviewFocus = ReturnType<typeof previewFocusFor>;

/**
 * Brings the edited part into view in the preview and marks it there. The
 * preview renders a moment after the draft (deferred), so it looks for the part
 * a few times (timers, not animation frames: those stop in a background tab),
 * and scrolls only when another part is opened, not on every keystroke.
 */
export function usePreviewFocusScroll(
  focus: PreviewFocus,
  /** The rendered preview: a new one may hold the part at last. */
  preview: unknown,
  /** Label on a part that is hidden on the site but shown while edited. */
  hiddenLabel: string,
): void {
  const scrolledToRef = useRef<string | null>(null);
  useEffect(() => {
    let frame = 0;
    let tries = 0;
    const find = () => {
      const doc = document.querySelector<HTMLIFrameElement>(
        ".pub-site-studio__frame iframe",
      )?.contentDocument;
      const root = doc?.querySelector(".pub-site-studio__doc");
      if (!doc || !root) {
        if (tries++ < 30) frame = window.setTimeout(find, 30);
        return;
      }
      for (const marked of root.querySelectorAll("[data-pub-focus]")) {
        marked.removeAttribute("data-pub-focus");
        marked.removeAttribute("data-pub-hidden-label");
      }
      if (!focus) {
        scrolledToRef.current = null;
        return;
      }
      const target = root.querySelector(focus.selector);
      if (!target) {
        if (tries++ < 30) frame = window.setTimeout(find, 30);
        return;
      }
      target.setAttribute("data-pub-focus", "1");
      if (focus.hidden) target.setAttribute("data-pub-hidden-label", hiddenLabel);
      if (scrolledToRef.current === focus.selector) return;
      scrolledToRef.current = focus.selector;
      const win = doc.defaultView;
      if (!win) return;
      // A background tab never finishes a smooth scroll; jump instead.
      const reduce =
        window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        document.visibilityState !== "visible";
      win.scrollTo({
        top: Math.max(0, target.getBoundingClientRect().top + win.scrollY - 16),
        behavior: reduce ? "auto" : "smooth",
      });
    };
    frame = window.setTimeout(find, 30);
    return () => window.clearTimeout(frame);
  }, [focus, preview, hiddenLabel]);
}
