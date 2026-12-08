import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ask } from "@tauri-apps/plugin-dialog";
import { api, errorMessage, type CardDetail, type CardSummary, type ChecklistItem } from "../api";
import { ChecklistIcon, CloseIcon, DescriptionIcon, PlusIcon, TrashIcon } from "./Icons";

interface Props {
  cardId: number;
  columnName: string;
  onClose: () => void;
  onSummaryChange: (id: number, patch: Partial<CardSummary>) => void;
  onDelete: (id: number) => void;
  onError: (message: string) => void;
}

/** The full form of a card. Every edit is written to the board file straight away. */
export default function CardModal({ cardId, columnName, onClose, onSummaryChange, onDelete, onError }: Props) {
  const [card, setCard] = useState<CardDetail | null>(null);
  const [focusItem, setFocusItem] = useState<{ id: number; caret: "start" | "end" } | null>(null);
  const itemRefs = useRef(new Map<number, HTMLInputElement>());
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const cardRef = useRef<CardDetail | null>(null);
  // The parent passes fresh callbacks on every render; only reload on a new card.
  const callbacks = useRef({ onClose, onError });
  callbacks.current = { onClose, onError };

  useEffect(() => {
    api.getCard(cardId).then(setCard, (e) => {
      callbacks.current.onError(errorMessage(e));
      callbacks.current.onClose();
    });
  }, [cardId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && callbacks.current.onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Grow the description box with its text.
  useLayoutEffect(() => {
    const el = descriptionRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [card?.description]);

  useEffect(() => {
    if (!focusItem) return;
    const el = itemRefs.current.get(focusItem.id);
    if (!el) return;
    el.focus();
    const pos = focusItem.caret === "end" ? el.value.length : 0;
    el.setSelectionRange(pos, pos);
    setFocusItem(null);
  }, [focusItem, card]);

  if (!card) return null;
  cardRef.current = card;

  const save = (write: Promise<unknown>) => write.catch((e) => onError(`Could not save: ${errorMessage(e)}`));

  const updateChecklist = (checklist: ChecklistItem[], base: CardDetail = card) => {
    const next = { ...base, checklist };
    cardRef.current = next;
    setCard(next);
    onSummaryChange(card.id, {
      checklistTotal: checklist.length,
      checklistDone: checklist.filter((i) => i.done).length,
    });
  };

  const setTitle = (title: string) => {
    setCard({ ...card, title });
    onSummaryChange(card.id, { title });
    save(api.updateCard(card.id, { title }));
  };

  const setDescription = (description: string) => {
    setCard({ ...card, description });
    onSummaryChange(card.id, { hasDescription: description !== "" });
    save(api.updateCard(card.id, { description }));
  };

  const addItem = async (index: number) => {
    try {
      const item = await api.addChecklistItem(card.id, index);
      // Use the latest card: the user may have typed while the item was being added.
      const latest = cardRef.current ?? card;
      updateChecklist([...latest.checklist.slice(0, index), item, ...latest.checklist.slice(index)], latest);
      setFocusItem({ id: item.id, caret: "start" });
    } catch (e) {
      onError(errorMessage(e));
    }
  };

  const editItem = (id: number, fields: Partial<Pick<ChecklistItem, "text" | "done">>) => {
    updateChecklist(card.checklist.map((i) => (i.id === id ? { ...i, ...fields } : i)));
    save(api.updateChecklistItem(id, fields));
  };

  const removeItem = (id: number, focusPrevious: boolean) => {
    const index = card.checklist.findIndex((i) => i.id === id);
    updateChecklist(card.checklist.filter((i) => i.id !== id));
    save(api.deleteChecklistItem(id));
    const previous = card.checklist[index - 1];
    if (focusPrevious && previous) setFocusItem({ id: previous.id, caret: "end" });
  };

  const deleteCard = async () => {
    const ok = await ask(`“${card.title || "Untitled card"}” will be deleted.`, {
      title: "Delete card?",
      kind: "warning",
      okLabel: "Delete",
      cancelLabel: "Cancel",
    });
    if (ok) onDelete(card.id);
  };

  const done = card.checklist.filter((i) => i.done).length;
  const total = card.checklist.length;

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={card.title || "Card"}>
        <div className="modal-top">
          <span className="column-chip">{columnName}</span>
          <div className="modal-top-actions">
            <button className="icon-button destructive" onClick={deleteCard} title="Delete card" aria-label="Delete card">
              <TrashIcon />
            </button>
            <button className="icon-button" onClick={onClose} title="Close" aria-label="Close">
              <CloseIcon />
            </button>
          </div>
        </div>

        <input
          className="card-title-input"
          value={card.title}
          placeholder="Card title"
          aria-label="Title"
          autoFocus={card.title === ""}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && descriptionRef.current?.focus()}
        />

        <section className="card-section">
          <h3>
            <DescriptionIcon /> Description
          </h3>
          <textarea
            ref={descriptionRef}
            className="entry description"
            value={card.description}
            placeholder="Add a more detailed description…"
            rows={3}
            onChange={(e) => setDescription(e.target.value)}
          />
        </section>

        <section className="card-section">
          <h3>
            <ChecklistIcon /> Checklist
            {total > 0 && (
              <span className="checklist-count">
                {done}/{total}
              </span>
            )}
          </h3>
          {total > 0 && (
            <div className="progress" aria-hidden="true">
              <div className="progress-bar" style={{ width: `${(done / total) * 100}%` }} />
            </div>
          )}
          <ul className="checklist">
            {card.checklist.map((item, index) => (
              <li key={item.id} className={`checklist-item ${item.done ? "done" : ""}`}>
                <button
                  className="check-box"
                  role="checkbox"
                  aria-checked={item.done}
                  aria-label={item.done ? "Mark as not done" : "Mark as done"}
                  onClick={() => editItem(item.id, { done: !item.done })}
                >
                  {item.done && (
                    <svg viewBox="0 0 12 12" aria-hidden="true">
                      <path d="M3 3l6 6M9 3l-6 6" />
                    </svg>
                  )}
                </button>
                <input
                  ref={(el) => {
                    if (el) itemRefs.current.set(item.id, el);
                    else itemRefs.current.delete(item.id);
                  }}
                  className="checklist-text"
                  value={item.text}
                  placeholder="Checklist item"
                  onChange={(e) => editItem(item.id, { text: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      addItem(index + 1);
                    } else if (e.key === "Backspace" && item.text === "") {
                      e.preventDefault();
                      removeItem(item.id, true);
                    }
                  }}
                />
                <button
                  className="icon-button small remove-item"
                  aria-label="Remove item"
                  title="Remove item"
                  onClick={() => removeItem(item.id, false)}
                >
                  <CloseIcon />
                </button>
              </li>
            ))}
          </ul>
          <button className="button flat small add-item" onClick={() => addItem(total)}>
            <PlusIcon /> Add Item
          </button>
        </section>
      </div>
    </div>
  );
}
