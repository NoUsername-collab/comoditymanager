"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useTranslations } from "next-intl";
import {
  searchCommands,
  type SearchableCommand,
} from "@/features/public-site/editor/model/command-search";

/** One result: where it leads or what it does, and the group it is listed under. */
export type EditorCommand = SearchableCommand & {
  group: string;
  run: () => void;
};

/**
 * Ctrl+K: type part of a name ("galerie", "google", "culori") and Enter goes
 * there. Arrow keys move through the results; Escape closes it and leaves the
 * editor as it was. A native modal dialog, so focus stays inside while it is open.
 */
export function PublicSiteCommandPalette({
  open,
  onClose,
  commands,
}: {
  open: boolean;
  onClose: () => void;
  commands: readonly EditorCommand[];
}) {
  const t = useTranslations("admin.pages.publicSite.editor.search");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();

  const results = searchCommands(commands, query);
  const current = Math.min(active, Math.max(0, results.length - 1));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setQuery("");
      setActive(0);
      dialog.showModal();
      // Some browsers focus the dialog box itself; typing belongs in the field.
      inputRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // The highlighted result stays in view while the arrows move it.
  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${current}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [current]);

  function run(command: EditorCommand | undefined) {
    if (!command) return;
    onClose();
    command.run();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key === "Escape") {
      // Closes the search only; the studio would otherwise leave the editor.
      event.preventDefault();
      event.stopPropagation();
      onClose();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (results.length === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current + step + results.length) % results.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      run(results[current]);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="pub-command"
      aria-label={t("aria")}
      onKeyDown={onKeyDown}
      // Escape with the focus anywhere: the browser cancels the dialog; close it our way.
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={onClose}
      onClick={(event) => {
        // A click on the backdrop (the dialog itself, outside its box) closes it.
        if (event.target === dialogRef.current) onClose();
      }}
    >
      <div className="pub-command__box">
        <input
          ref={inputRef}
          type="search"
          className="pub-command__input"
          placeholder={t("placeholder")}
          aria-label={t("placeholder")}
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={results.length > 0 ? `${listId}-${current}` : undefined}
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
        />
        {results.length === 0 ? (
          <p className="pub-command__empty" role="status">
            {t("empty")}
          </p>
        ) : null}
        <ul ref={listRef} id={listId} role="listbox" className="pub-command__list">
          {results.map((command, index) => (
            <li
              key={command.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === current}
              data-index={index}
              className="pub-command__item"
              onMouseMove={() => setActive(index)}
              onClick={() => run(command)}
            >
              <span className="pub-command__text">
                <strong>{command.label}</strong>
                {command.hint ? <span>{command.hint}</span> : null}
              </span>
              <span className="pub-command__group">{command.group}</span>
            </li>
          ))}
        </ul>
        <p className="pub-command__keys" aria-hidden>
          {t("keys")}
        </p>
      </div>
    </dialog>
  );
}
