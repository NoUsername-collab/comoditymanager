"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { uploadMediaAction } from "@/features/settings/actions";
import { AdminButton } from "@/components/admin/ui/AdminButton";
import {
  isOptimizablePublicImageUrl,
  PUBLIC_SITE_MEDIA_MAX_BYTES,
} from "@/domain/public-site/media";
import { mediaFocus, type MediaAsset } from "@/domain/media/types";
import type { MenuDraftItem } from "@/domain/menu/draft";
import {
  formatMenuPrice,
  MENU_ALLERGENS,
  MENU_DESCRIPTION_MAX,
  MENU_NAME_MAX,
  MENU_TAGS,
  parseMenuPrice,
  pickMenuText,
  type MenuAllergen,
  type MenuLocale,
  type MenuTag,
} from "@/domain/menu/types";
import { MenuTextInput } from "./MenuTextInput";
import type { MenuVatOptions } from "./MenuEditor";

const ACCEPT = "image/jpeg,image/png,image/webp";

function Thumb({ photo, size }: { photo: MediaAsset; size: string }) {
  return (
    <Image
      src={photo.url}
      alt=""
      fill
      sizes={size}
      style={{ objectFit: "cover", objectPosition: mediaFocus(photo) }}
      unoptimized={!isOptimizablePublicImageUrl(photo.url)}
    />
  );
}

/** A dish as one line of its category: photo, name, price and what marks it. */
export function MenuItemRow({
  item,
  locale,
  primaryLocale,
  currency,
  photo,
  onOpen,
}: {
  item: MenuDraftItem;
  locale: MenuLocale;
  primaryLocale: MenuLocale;
  currency: string;
  photo: MediaAsset | null;
  onOpen: () => void;
}) {
  const t = useTranslations("admin.pages.settings.menu");
  const price = parseMenuPrice(item.price);
  const name = pickMenuText(item.name, locale, primaryLocale);

  return (
    <button
      type="button"
      className="menu-editor__row"
      onClick={onOpen}
      aria-label={t("edit", { name: name || t("untitled") })}
    >
      <span className="menu-editor__row-photo">
        {photo ? <Thumb photo={photo} size="56px" /> : null}
      </span>
      <span className="menu-editor__row-main">
        <span className="menu-editor__row-name">{name || t("untitled")}</span>
        <span className="menu-editor__row-marks">
          {!item.visible ? <span className="menu-editor__badge">{t("hiddenBadge")}</span> : null}
          {!item.available ? (
            <span className="menu-editor__badge" data-tone="warn">
              {t("unavailableBadge")}
            </span>
          ) : null}
          {item.allergens.length > 0 ? (
            <span className="menu-editor__muted">
              {t("allergenCount", { count: item.allergens.length })}
            </span>
          ) : null}
        </span>
      </span>
      <span className="menu-editor__row-price">
        {typeof price === "number"
          ? formatMenuPrice(price, currency, locale)
          : price === null
            ? t("noPrice")
            : "?"}
      </span>
    </button>
  );
}

/** A dish opened for editing. */
export function MenuItemEditor({
  item,
  locale,
  primaryLocale,
  currency,
  vat,
  categoryVatRate,
  photos,
  onPhotoUploaded,
  categories,
  categoryId,
  canMoveUp,
  canMoveDown,
  onChange,
  onMove,
  onMoveTo,
  onDelete,
  onClose,
}: {
  item: MenuDraftItem;
  locale: MenuLocale;
  primaryLocale: MenuLocale;
  currency: string;
  vat: MenuVatOptions;
  /** The category's rate, which the dish takes unless it says its own. */
  categoryVatRate: number | null;
  photos: MediaAsset[];
  onPhotoUploaded: (asset: MediaAsset) => void;
  categories: { id: string; name: string }[];
  categoryId: string;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onChange: (change: Partial<MenuDraftItem>) => void;
  onMove: (step: -1 | 1) => void;
  onMoveTo: (categoryId: string) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("admin.pages.settings.menu");
  const priceProblem = parseMenuPrice(item.price) === "invalid";

  const toggle = <T extends string>(list: T[], value: T): T[] =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  return (
    <section
      className="menu-editor__item"
      aria-label={pickMenuText(item.name, locale, primaryLocale) || t("untitled")}
    >
      <div className="menu-editor__item-grid">
        <MenuTextInput
          label={t("itemName")}
          value={item.name}
          locale={locale}
          primaryLocale={primaryLocale}
          maxLength={MENU_NAME_MAX}
          placeholder={t("itemNamePlaceholder")}
          onChange={(name) => onChange({ name })}
        />
        <label className="menu-editor__field">
          <span>{t("price", { currency })}</span>
          <input
            inputMode="decimal"
            value={item.price}
            aria-invalid={priceProblem || undefined}
            placeholder={t("noPrice")}
            onChange={(e) => onChange({ price: e.target.value })}
          />
          <span className={priceProblem ? "menu-editor__error" : "menu-editor__hint"}>
            {priceProblem ? t("errors.price") : t("priceHint")}
          </span>
        </label>
        {vat.enabled ? (
          <label className="menu-editor__field">
            <span>{t("vat.item")}</span>
            <select
              value={item.vatRate == null ? "" : String(item.vatRate)}
              onChange={(e) =>
                onChange({ vatRate: e.target.value === "" ? null : Number(e.target.value) })
              }
            >
              <option value="">
                {t("vat.asCategory", { rate: categoryVatRate ?? vat.foodRate })}
              </option>
              {vat.choices.map((rate) => (
                <option key={rate} value={rate}>
                  {rate}%
                </option>
              ))}
            </select>
            <span className="menu-editor__hint">{t("vat.itemHint")}</span>
          </label>
        ) : null}
        <MenuTextInput
          label={t("description")}
          value={item.description}
          locale={locale}
          primaryLocale={primaryLocale}
          maxLength={MENU_DESCRIPTION_MAX}
          placeholder={t("descriptionPlaceholder")}
          multiline
          className="menu-editor__wide"
          onChange={(description) => onChange({ description })}
        />
      </div>

      <MenuPhotoPicker
        selectedId={item.mediaAssetId}
        photos={photos}
        onPick={(mediaAssetId) => onChange({ mediaAssetId })}
        onUploaded={(asset) => {
          onPhotoUploaded(asset);
          onChange({ mediaAssetId: asset.id });
        }}
      />

      <fieldset className="menu-editor__marks">
        <legend>{t("allergens")}</legend>
        <p className="menu-editor__hint">{t("allergensHint")}</p>
        <div className="menu-editor__checks">
          {MENU_ALLERGENS.map((a) => (
            <label key={a} className="menu-editor__check">
              <input
                type="checkbox"
                checked={item.allergens.includes(a)}
                onChange={() => onChange({ allergens: toggle<MenuAllergen>(item.allergens, a) })}
              />
              <span>{t(`allergen.${a}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="menu-editor__marks">
        <legend>{t("tags")}</legend>
        <div className="menu-editor__checks">
          {MENU_TAGS.map((tag) => (
            <label key={tag} className="menu-editor__check">
              <input
                type="checkbox"
                checked={item.tags.includes(tag)}
                onChange={() => onChange({ tags: toggle<MenuTag>(item.tags, tag) })}
              />
              <span>{t(`tag.${tag}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="menu-editor__checks">
        <label className="menu-editor__check">
          <input
            type="checkbox"
            checked={item.available}
            onChange={(e) => onChange({ available: e.target.checked })}
          />
          <span>{t("available")}</span>
        </label>
        <label className="menu-editor__check">
          <input
            type="checkbox"
            checked={item.visible}
            onChange={(e) => onChange({ visible: e.target.checked })}
          />
          <span>{t("itemVisible")}</span>
        </label>
      </div>

      <div className="menu-editor__item-actions">
        <AdminButton size="sm" variant="primary" onClick={onClose}>
          {t("done")}
        </AdminButton>
        <AdminButton size="sm" variant="ghost" disabled={!canMoveUp} onClick={() => onMove(-1)}>
          ↑ {t("moveUp")}
        </AdminButton>
        <AdminButton size="sm" variant="ghost" disabled={!canMoveDown} onClick={() => onMove(1)}>
          ↓ {t("moveDown")}
        </AdminButton>
        {categories.length > 1 ? (
          <label className="menu-editor__move-to">
            <span>{t("moveTo")}</span>
            <select value={categoryId} onChange={(e) => onMoveTo(e.target.value)}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <AdminButton size="sm" variant="danger" onClick={onDelete}>
          {t("deleteItem")}
        </AdminButton>
      </div>
    </section>
  );
}

/** The dish's photo, picked from the library (the food album first) or uploaded into it. */
function MenuPhotoPicker({
  selectedId,
  photos,
  onPick,
  onUploaded,
}: {
  selectedId: string | null;
  photos: MediaAsset[];
  onPick: (id: string | null) => void;
  onUploaded: (asset: MediaAsset) => void;
}) {
  const t = useTranslations("admin.pages.settings.menu");
  const [all, setAll] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const food = photos.filter((p) => p.album === "food");
  const shown = all || food.length === 0 ? photos : food;
  const selected = photos.find((p) => p.id === selectedId) ?? null;

  async function upload(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (file.size > PUBLIC_SITE_MEDIA_MAX_BYTES) {
      setError(t("photoTooLarge"));
      return;
    }
    const body = new FormData();
    body.set("file", file);
    body.set("album", "food");
    setUploading(true);
    const res = await uploadMediaAction(body);
    setUploading(false);
    if (res.ok) onUploaded(res.value);
    else setError(res.error);
  }

  return (
    <fieldset className="menu-editor__photo">
      <legend>{t("photo")}</legend>
      <div className="menu-editor__photo-tools">
        <input
          ref={input}
          type="file"
          accept={ACCEPT}
          hidden
          onChange={(e) => {
            void upload(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <AdminButton
          size="sm"
          variant="soft"
          disabled={uploading}
          onClick={() => input.current?.click()}
        >
          {uploading ? t("photoUploading") : t("photoUpload")}
        </AdminButton>
        {selected ? (
          <AdminButton size="sm" variant="ghost" onClick={() => onPick(null)}>
            {t("photoRemove")}
          </AdminButton>
        ) : null}
        {food.length > 0 && food.length < photos.length ? (
          <label className="menu-editor__check">
            <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
            <span>{t("photoAll")}</span>
          </label>
        ) : null}
      </div>
      {error ? (
        <p className="menu-editor__error" role="alert">
          {error}
        </p>
      ) : null}
      {shown.length === 0 ? (
        <p className="menu-editor__hint">{t("photoNone")}</p>
      ) : (
        <ul className="menu-editor__photos">
          {shown.map((photo) => (
            <li key={photo.id}>
              <button
                type="button"
                className="menu-editor__photo-choice"
                aria-pressed={photo.id === selectedId}
                aria-label={photo.alt.ro || photo.alt.en || photo.alt.bg || t("photoPick")}
                onClick={() => onPick(photo.id === selectedId ? null : photo.id)}
              >
                <Thumb photo={photo} size="96px" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
