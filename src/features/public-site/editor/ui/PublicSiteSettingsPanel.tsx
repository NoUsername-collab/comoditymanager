"use client";

import type { ReactNode } from "react";
import { titleWithName } from "@/features/public-site/domain/seo";
import { useTranslations } from "next-intl";
import {
  OutlineDetail,
  OutlineGroup,
  OutlineRow,
} from "@/features/public-site/editor/ui/PublicSiteOutline";
import {
  BookingNoticeSettingsEditor,
  BookingSettingsEditor,
  ContactSettingsEditor,
} from "@/features/public-site/editor/ui/PublicSiteContactPanel";
import {
  GoogleEditor,
  LegalPagesEditor,
  OtherPagesEditor,
} from "@/features/public-site/editor/ui/PublicSitePagesPanel";
import { usePublicSiteEditor } from "@/features/public-site/editor/ui/PublicSiteEditorKit";
import {
  editorPartsIn,
  isAdvancedPart,
  type EditorPartKeyIn,
} from "@/features/public-site/editor/model/editor-parts";

/** Parts of the Settings tab, as the checklist and links address them. */
export type SettingsPartKey = EditorPartKeyIn<"settings", string>;

type SettingsPart = {
  name: string;
  description: string;
  summary: string;
  editor: ReactNode;
};

/**
 * The Settings tab, built like the Page tab: an outline of what the site needs
 * around the homepage, each part opened on its own screen. Which parts there
 * are, and in what order, comes from `editor-parts.ts`.
 */
export function PublicSiteSettingsPanel({
  openKey,
  onOpenKeyChange: setOpenKey,
}: {
  openKey: SettingsPartKey | null;
  onOpenKeyChange: (key: SettingsPartKey | null) => void;
}) {
  const te = useTranslations("admin.pages.publicSite.editor");
  const { config, draft, copy, primaryContact, advanced } = usePublicSiteEditor();

  const phone =
    draft.contactPhone.trim() || (draft.usePrimaryContact ? primaryContact.phone : null);
  const email =
    draft.contactEmail.trim() || (draft.usePrimaryContact ? primaryContact.email : null);
  const bookingPositions = {
    both: te("bookingPosBoth"),
    nav: te("bookingPosNav"),
    footer: te("bookingPosFooter"),
    hidden: te("bookingPosHidden"),
  } as const;

  const parts: Record<SettingsPartKey, SettingsPart> = {
    contact: {
      name: te("contactTitle"),
      description: te("contactDesc"),
      summary: [phone, email].filter(Boolean).join(" · ") || te("contactMissing"),
      editor: <ContactSettingsEditor />,
    },
    booking: {
      name: te("bookingTitle"),
      description: te("bookingDesc"),
      summary: draft.bookingEnabled ? bookingPositions[draft.bookingNavPosition] : te("bookingOff"),
      editor: <BookingSettingsEditor />,
    },
    notice: {
      name: te("noticeTitle"),
      description: te("noticeDesc"),
      summary: te("noticeDesc"),
      editor: <BookingNoticeSettingsEditor />,
    },
    legal: {
      name: te("legalTitle"),
      description: te("legalDesc"),
      summary: copy.privacyBody.trim() ? te("legalSummary") : te("privacyMissing"),
      editor: <LegalPagesEditor />,
    },
    google: {
      name: te("googleTitle"),
      description: te("googleDesc"),
      summary: titleWithName(
        copy.seoTitle.trim() || copy.heroTitle.trim() || config.displayName,
        config.displayName,
      ),
      editor: <GoogleEditor />,
    },
    pages: {
      name: te("otherPagesTitle"),
      description: te("otherPagesDesc"),
      summary: te("otherPagesDesc"),
      editor: <OtherPagesEditor />,
    },
  };

  // "What to know" only matters while guests can send requests.
  const shown = (key: SettingsPartKey) => key !== "notice" || draft.bookingEnabled;
  // Simple mode lists fewer rows; a part opened from elsewhere still opens.
  const listed = (key: SettingsPartKey) => shown(key) && (advanced || !isAdvancedPart(key));
  const bookingParts = editorPartsIn("settings", "booking").filter(listed);
  const pageParts = editorPartsIn("settings", "pages").filter(listed);

  const opened = openKey && shown(openKey) ? parts[openKey] : undefined;
  if (opened) {
    return (
      <OutlineDetail
        name={opened.name}
        description={opened.description}
        onBack={() => setOpenKey(null)}
      >
        {opened.editor}
      </OutlineDetail>
    );
  }

  const row = (key: SettingsPartKey) => (
    <OutlineRow
      key={key}
      rowKey={key}
      name={parts[key].name}
      summary={parts[key].summary}
      onOpen={() => setOpenKey(key)}
    />
  );

  return (
    <>
      <OutlineGroup title={te("settingsGroupBooking")}>{bookingParts.map(row)}</OutlineGroup>
      {pageParts.length > 0 ? (
        <OutlineGroup title={te("settingsGroupPages")}>{pageParts.map(row)}</OutlineGroup>
      ) : null}
    </>
  );
}
