"use client";

import { useId } from "react";
import type { MenuLocale, MenuText } from "@/domain/menu/types";

/**
 * One field of a text kept per language: it edits the language picked above
 * the menu, and shows the main language's text as the placeholder while that
 * language is still empty (that is what guests see until it is translated).
 */
export function MenuTextInput({
  label,
  value,
  locale,
  primaryLocale,
  maxLength,
  placeholder,
  multiline = false,
  className,
  onChange,
}: {
  label: string;
  value: MenuText;
  locale: MenuLocale;
  primaryLocale: MenuLocale;
  maxLength: number;
  placeholder?: string;
  multiline?: boolean;
  className?: string;
  onChange: (value: MenuText) => void;
}) {
  const id = useId();
  const fallback = locale !== primaryLocale ? value[primaryLocale] : undefined;
  const shown = fallback || placeholder;
  const change = (text: string) => onChange({ ...value, [locale]: text });

  return (
    <label className={["menu-editor__field", className].filter(Boolean).join(" ")} htmlFor={id}>
      <span>{label}</span>
      {multiline ? (
        <textarea
          id={id}
          rows={2}
          lang={locale}
          value={value[locale] ?? ""}
          maxLength={maxLength}
          placeholder={shown}
          onChange={(e) => change(e.target.value)}
        />
      ) : (
        <input
          id={id}
          lang={locale}
          value={value[locale] ?? ""}
          maxLength={maxLength}
          placeholder={shown}
          onChange={(e) => change(e.target.value)}
        />
      )}
    </label>
  );
}
