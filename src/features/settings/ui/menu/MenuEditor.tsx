"use client";

import { useCallback, useState } from "react";
import { useTranslations } from "next-intl";
import { saveMenuAction } from "@/features/settings/actions";
import { SettingsDraftSaveBar } from "@/components/admin/settings/SettingsDraftSaveBar";
import { AdminButton } from "@/components/admin/ui/AdminButton";
import { useSettingsDraft, type SettingsSaveResult } from "@/hooks/useSettingsDraft";
import type { MediaAsset } from "@/domain/media/types";
import {
  draftToMenu,
  menuToDraft,
  moveInList,
  newMenuCategory,
  newMenuItem,
  type MenuDraftCategory,
  type MenuDraftItem,
} from "@/domain/menu/draft";
import {
  MENU_NOTE_MAX,
  MENU_NAME_MAX,
  type MenuCategory,
  type MenuLocale,
} from "@/domain/menu/types";
import { MenuItemEditor, MenuItemRow } from "./MenuItemEditor";
import { MenuTextInput } from "./MenuTextInput";

/** Categories an empty menu can start from, with the hours they are usually served. */
const STARTERS = [
  { key: "breakfast", hours: { from: "08:00", until: "10:30" } },
  { key: "lunch", hours: { from: "12:00", until: "15:00" } },
  { key: "dinner", hours: { from: "18:00", until: "22:00" } },
  { key: "drinks", hours: null },
  { key: "desserts", hours: null },
] as const;

/** VAT as the menu asks for it: only for a VAT payer, from the country's rates. */
export type MenuVatOptions = { enabled: boolean; choices: number[]; foodRate: number };

export type MenuEditorProps = {
  initial: MenuCategory[];
  currency: string;
  vat: MenuVatOptions;
  photos: MediaAsset[];
  primaryLocale: MenuLocale;
  locales: MenuLocale[];
};

/**
 * The property's menu: categories with the hours they are served, and in each
 * the dishes with their price, photo and allergens. Changes wait for the Save
 * bar like every settings page; the whole menu is saved at once.
 */
export function MenuEditor({
  initial,
  currency,
  vat,
  photos: initialPhotos,
  primaryLocale,
  locales,
}: MenuEditorProps) {
  const t = useTranslations("admin.pages.settings.menu");
  const [locale, setLocale] = useState<MenuLocale>(primaryLocale);
  const [photos, setPhotos] = useState(initialPhotos);
  const [openItem, setOpenItem] = useState<string | null>(null);

  const onSave = useCallback(
    async (values: { categories: MenuDraftCategory[] }): Promise<SettingsSaveResult> => {
      const converted = draftToMenu(values.categories);
      if (!converted.ok) {
        setOpenItem(converted.badPrice.itemId);
        return { ok: false, error: t("errors.price") };
      }
      const result = await saveMenuAction(converted.menu);
      if (result.ok) return { ok: true };
      // Open the dish the refusal is about, so its field is in sight.
      const [catIndex, key, itemIndex] = result.path ?? [];
      if (typeof catIndex === "number" && key === "items" && typeof itemIndex === "number") {
        setOpenItem(values.categories[catIndex]?.items[itemIndex]?.id ?? null);
      }
      return { ok: false, error: result.error };
    },
    [t],
  );

  const draft = useSettingsDraft({ categories: menuToDraft(initial) }, onSave);
  const categories = draft.values.categories;
  const setCategories = (next: MenuDraftCategory[]) => draft.set("categories", next);

  const updateCategory = (id: string, change: Partial<MenuDraftCategory>) =>
    setCategories(categories.map((c) => (c.id === id ? { ...c, ...change } : c)));
  const updateItem = (categoryId: string, itemId: string, change: Partial<MenuDraftItem>) =>
    setCategories(
      categories.map((c) =>
        c.id === categoryId
          ? { ...c, items: c.items.map((i) => (i.id === itemId ? { ...i, ...change } : i)) }
          : c,
      ),
    );

  // A starter's name in every offered language (each written in its own language).
  const tStarters = useTranslations("admin.pages.settings.menu.starterNames");
  function starterNames(key: string) {
    return Object.fromEntries(locales.map((l) => [l, tStarters(`${key}.${l}`)]));
  }

  function addCategory(starter?: (typeof STARTERS)[number]) {
    setCategories([
      ...categories,
      newMenuCategory(
        crypto.randomUUID(),
        starter ? starterNames(starter.key) : {},
        starter?.hours ?? null,
      ),
    ]);
  }

  function addItem(categoryId: string) {
    const item = newMenuItem(crypto.randomUUID());
    setCategories(
      categories.map((c) => (c.id === categoryId ? { ...c, items: [...c.items, item] } : c)),
    );
    setOpenItem(item.id);
  }

  function removeCategory(category: MenuDraftCategory) {
    const name = category.name[locale] || category.name[primaryLocale] || t("untitled");
    if (
      category.items.length > 0 &&
      !window.confirm(t("deleteCategoryConfirm", { name, count: category.items.length }))
    )
      return;
    setCategories(categories.filter((c) => c.id !== category.id));
  }

  function moveItemTo(fromId: string, itemId: string, toId: string) {
    const item = categories.find((c) => c.id === fromId)?.items.find((i) => i.id === itemId);
    if (!item || fromId === toId) return;
    setCategories(
      categories.map((c) =>
        c.id === fromId
          ? { ...c, items: c.items.filter((i) => i.id !== itemId) }
          : c.id === toId
            ? { ...c, items: [...c.items, item] }
            : c,
      ),
    );
  }

  const languageName = (l: MenuLocale) => t(`language.${l}`);

  return (
    <div className="menu-editor">
      {locales.length > 1 ? (
        <div className="menu-editor__languages">
          <span>{t("languageLabel")}</span>
          <div role="radiogroup" aria-label={t("languageLabel")}>
            {locales.map((l) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={l === locale}
                className="menu-editor__language"
                onClick={() => setLocale(l)}
              >
                {languageName(l)}
              </button>
            ))}
          </div>
          {locale !== primaryLocale ? (
            <p className="menu-editor__hint">
              {t("languageHint", { language: languageName(primaryLocale) })}
            </p>
          ) : null}
        </div>
      ) : null}

      {categories.length === 0 ? (
        <div className="menu-editor__empty">
          <p className="menu-editor__empty-title">{t("emptyTitle")}</p>
          <p className="menu-editor__hint">{t("emptyHint")}</p>
          <p className="menu-editor__hint">{t("startWith")}</p>
          <div className="menu-editor__starters">
            {STARTERS.map((starter) => (
              <button
                key={starter.key}
                type="button"
                className="menu-editor__chip"
                onClick={() => addCategory(starter)}
              >
                + {t(`starters.${starter.key}`)}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {categories.map((category, index) => (
        <section
          key={category.id}
          className="menu-editor__category"
          data-hidden={category.visible ? undefined : "1"}
        >
          <div className="menu-editor__category-head">
            <MenuTextInput
              label={t("categoryName")}
              value={category.name}
              locale={locale}
              primaryLocale={primaryLocale}
              maxLength={MENU_NAME_MAX}
              placeholder={t("categoryNamePlaceholder")}
              className="menu-editor__category-name"
              onChange={(name) => updateCategory(category.id, { name })}
            />
            <div className="menu-editor__category-tools">
              <AdminButton
                size="sm"
                variant="ghost"
                aria-label={t("moveUp")}
                title={t("moveUp")}
                disabled={index === 0}
                onClick={() => setCategories(moveInList(categories, index, -1))}
              >
                ↑
              </AdminButton>
              <AdminButton
                size="sm"
                variant="ghost"
                aria-label={t("moveDown")}
                title={t("moveDown")}
                disabled={index === categories.length - 1}
                onClick={() => setCategories(moveInList(categories, index, 1))}
              >
                ↓
              </AdminButton>
              <AdminButton size="sm" variant="ghost" onClick={() => removeCategory(category)}>
                {t("deleteCategory")}
              </AdminButton>
            </div>
          </div>

          <div className="menu-editor__category-fields">
            <fieldset className="menu-editor__hours">
              <legend>{t("hours")}</legend>
              <label className="menu-editor__check">
                <input
                  type="checkbox"
                  checked={category.servedFrom != null}
                  onChange={(e) =>
                    updateCategory(
                      category.id,
                      e.target.checked
                        ? { servedFrom: "08:00", servedUntil: "10:00" }
                        : { servedFrom: null, servedUntil: null },
                    )
                  }
                />
                <span>{t("hoursSet")}</span>
              </label>
              {category.servedFrom != null ? (
                <span className="menu-editor__hours-range">
                  <input
                    type="time"
                    aria-label={t("hoursFrom")}
                    value={category.servedFrom}
                    onChange={(e) =>
                      updateCategory(category.id, { servedFrom: e.target.value || "00:00" })
                    }
                  />
                  <span aria-hidden>–</span>
                  <input
                    type="time"
                    aria-label={t("hoursUntil")}
                    value={category.servedUntil ?? ""}
                    onChange={(e) =>
                      updateCategory(category.id, { servedUntil: e.target.value || "00:00" })
                    }
                  />
                </span>
              ) : null}
            </fieldset>
            {vat.enabled ? (
              <label className="menu-editor__field">
                <span>{t("vat.category")}</span>
                <select
                  value={category.vatRate == null ? "" : String(category.vatRate)}
                  onChange={(e) =>
                    updateCategory(category.id, {
                      vatRate: e.target.value === "" ? null : Number(e.target.value),
                    })
                  }
                >
                  <option value="">{t("vat.food", { rate: vat.foodRate })}</option>
                  {vat.choices.map((rate) => (
                    <option key={rate} value={rate}>
                      {rate}%
                    </option>
                  ))}
                </select>
                <span className="menu-editor__hint">{t("vat.categoryHint")}</span>
              </label>
            ) : null}
            <MenuTextInput
              label={t("note")}
              value={category.note}
              locale={locale}
              primaryLocale={primaryLocale}
              maxLength={MENU_NOTE_MAX}
              placeholder={t("notePlaceholder")}
              onChange={(note) => updateCategory(category.id, { note })}
            />
            <label className="menu-editor__check">
              <input
                type="checkbox"
                checked={category.visible}
                onChange={(e) => updateCategory(category.id, { visible: e.target.checked })}
              />
              <span>{t("categoryVisible")}</span>
            </label>
          </div>

          {category.items.length === 0 ? <p className="menu-editor__hint">{t("noItems")}</p> : null}
          <ul className="menu-editor__items">
            {category.items.map((item, itemIndex) => (
              <li key={item.id}>
                {openItem === item.id ? (
                  <MenuItemEditor
                    item={item}
                    locale={locale}
                    primaryLocale={primaryLocale}
                    currency={currency}
                    vat={vat}
                    categoryVatRate={category.vatRate}
                    photos={photos}
                    onPhotoUploaded={(asset) => setPhotos((list) => [...list, asset])}
                    categories={categories.map((c) => ({
                      id: c.id,
                      name: c.name[locale] || c.name[primaryLocale] || t("untitled"),
                    }))}
                    categoryId={category.id}
                    canMoveUp={itemIndex > 0}
                    canMoveDown={itemIndex < category.items.length - 1}
                    onChange={(change) => updateItem(category.id, item.id, change)}
                    onMove={(step) =>
                      updateCategory(category.id, {
                        items: moveInList(category.items, itemIndex, step),
                      })
                    }
                    onMoveTo={(toId) => moveItemTo(category.id, item.id, toId)}
                    onDelete={() => {
                      updateCategory(category.id, {
                        items: category.items.filter((i) => i.id !== item.id),
                      });
                      setOpenItem(null);
                    }}
                    onClose={() => setOpenItem(null)}
                  />
                ) : (
                  <MenuItemRow
                    item={item}
                    locale={locale}
                    primaryLocale={primaryLocale}
                    currency={currency}
                    photo={photos.find((p) => p.id === item.mediaAssetId) ?? null}
                    onOpen={() => setOpenItem(item.id)}
                  />
                )}
              </li>
            ))}
          </ul>
          <div>
            <AdminButton size="sm" variant="soft" onClick={() => addItem(category.id)}>
              + {t("addItem")}
            </AdminButton>
          </div>
        </section>
      ))}

      {categories.length > 0 ? (
        <div className="menu-editor__add-category">
          <AdminButton variant="secondary" onClick={() => addCategory()}>
            + {t("addCategory")}
          </AdminButton>
          {STARTERS.filter(
            (s) => !categories.some((c) => c.name[locale] === starterNames(s.key)[locale]),
          ).map((starter) => (
            <button
              key={starter.key}
              type="button"
              className="menu-editor__chip"
              onClick={() => addCategory(starter)}
            >
              + {t(`starters.${starter.key}`)}
            </button>
          ))}
        </div>
      ) : null}

      <SettingsDraftSaveBar draft={draft} errorFallback={t("errors.failed")} />
    </div>
  );
}
