"use client";

import { useMemo } from "react";
import type { MediaAsset } from "@/domain/media/types";
import type { PensionContact } from "@/domain/settings/pension-identity";
import { buildPublicSiteConfigFromInput } from "@/domain/public-site/resolve-config";
import { publicMediaPhoto } from "@/features/public-site/domain/gallery";
import { withMainLanguageFallback } from "@/features/public-site/domain/languages";
import type { PublicSiteConfig, PublicStockCopy } from "@/features/public-site/domain/types";
import {
  applyQuickStart,
  previewFocusFor,
  publicSiteReadiness,
  studioLocaleProgress,
  type QuickStartAnswers,
} from "@/features/public-site/editor/model/editor-model";
import {
  applySiteTemplate,
  type SiteTemplate,
} from "@/features/public-site/editor/model/site-templates";
import {
  mergeStudioToInput,
  sectionsOf,
  type PublicSiteStudioDraft,
} from "@/features/public-site/editor/model/studio-draft";
import { PublicSitePreview } from "@/features/public-site/editor/ui/PublicSitePreview";

/**
 * Everything derived from the whole draft: the save payload, the preview, the
 * share translated per language and what is missing before publishing. It runs
 * on the deferred draft, so React renders it in the background without
 * slowing keystrokes.
 */
export function useStudioPreview({
  config,
  settledDraft,
  library,
  primaryContact,
  stockCopy,
  openKey,
  activePage,
  quickStart,
  templatePreview,
}: {
  config: PublicSiteConfig;
  settledDraft: PublicSiteStudioDraft;
  library: MediaAsset[];
  primaryContact: PensionContact;
  stockCopy: PublicStockCopy;
  /** The part open on the Page tab, which the preview scrolls to and marks. */
  openKey: string | null;
  activePage: string | null;
  /** The guide, when open: its answers show before they are applied. */
  quickStart: { open: boolean; answers: QuickStartAnswers | null };
  /** A site template being looked at, shown applied. */
  templatePreview: SiteTemplate | undefined;
}) {
  const draftInput = useMemo(
    () => mergeStudioToInput({ config, draft: settledDraft }),
    [config, settledDraft],
  );
  const draftInputJson = useMemo(() => JSON.stringify(draftInput), [draftInput]);
  const configWithLibrary = useMemo(
    () => ({ ...config, media: library.map(publicMediaPhoto) }),
    [config, library],
  );
  const previewConfig = useMemo(
    () => buildPublicSiteConfigFromInput(configWithLibrary, draftInput, primaryContact),
    [configWithLibrary, draftInput, primaryContact],
  );
  const pageSections = useMemo(
    () => ({
      sections: sectionsOf(settledDraft, activePage),
      showContactBar: settledDraft.showContactBar,
    }),
    [settledDraft, activePage],
  );
  // The part being edited: the preview scrolls to it, marks it, and shows it if hidden.
  const focus = useMemo(() => previewFocusFor(openKey, pageSections), [openKey, pageSections]);
  const focusedConfig = useMemo(() => {
    const index = focus?.hidden ? focus.sectionIndex : undefined;
    if (index === undefined) {
      return focus?.hidden && openKey === "contactBar"
        ? { ...previewConfig, chrome: { ...previewConfig.chrome, showContactBar: true } }
        : previewConfig;
    }
    // Sections keep the editor's order in the preview (sortOrder = position × 10).
    const shown = <T extends { sortOrder: number; visible: boolean }>(section: T): T =>
      section.sortOrder === index * 10 ? { ...section, visible: true } : section;
    if (activePage) {
      return {
        ...previewConfig,
        sitePages: previewConfig.sitePages.map((page) =>
          page.id === activePage
            ? { ...page, visible: true, sections: page.sections.map(shown) }
            : page,
        ),
      };
    }
    return { ...previewConfig, sections: previewConfig.sections.map(shown) };
  }, [previewConfig, focus, openKey, activePage]);
  const shownConfig = useMemo(() => {
    let shown: PublicSiteStudioDraft | null = null;
    if (quickStart.open && quickStart.answers)
      shown = applyQuickStart(settledDraft, quickStart.answers);
    else if (templatePreview) {
      let n = 0;
      shown = applySiteTemplate(settledDraft, templatePreview, () => `template-preview-${++n}`);
    }
    if (!shown) return focusedConfig;
    const input = mergeStudioToInput({ config: configWithLibrary, draft: shown });
    return buildPublicSiteConfigFromInput(configWithLibrary, input, primaryContact);
  }, [
    quickStart.open,
    quickStart.answers,
    templatePreview,
    focusedConfig,
    settledDraft,
    configWithLibrary,
    primaryContact,
  ]);
  const progress = useMemo(
    () => studioLocaleProgress(settledDraft, stockCopy),
    [settledDraft, stockCopy],
  );
  const readiness = useMemo(
    () => publicSiteReadiness(settledDraft, previewConfig, stockCopy),
    [settledDraft, previewConfig, stockCopy],
  );
  // The guide and a template show the first page; otherwise the page being edited.
  const previewPage = quickStart.open || templatePreview ? null : activePage;
  const preview = useMemo(
    () => (
      <PublicSitePreview
        // As visitors see it: a text not translated yet shows in the main language.
        config={withMainLanguageFallback(shownConfig)}
        locale={settledDraft.editLocale}
        pageKey={previewPage}
      />
    ),
    [shownConfig, settledDraft.editLocale, previewPage],
  );

  return {
    draftInputJson,
    configWithLibrary,
    previewConfig,
    focus,
    preview,
    progress,
    readiness,
  };
}
