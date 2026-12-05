import { useEffect, useRef, useState } from "react";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Column } from "../api";
import { CardItem, CardPreview } from "./CardItem";
import { InlineInput } from "./InlineInput";
import { MoreIcon, PencilIcon, PlusIcon, TrashIcon } from "./Icons";

interface Props {
  column: Column;
  onRename: (name: string) => void;
  onDelete: () => void;
  onAddCard: (title: string) => void;
  onOpenCard: (id: number) => void;
}

export function ColumnView({ column, onRename, onDelete, onAddCard, onOpenCard }: Props) {
  const [renaming, setRenaming] = useState(false);
  const [adding, setAdding] = useState(false);
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: `column-${column.id}`,
    disabled: renaming,
  });
  const listRef = useRef<HTMLDivElement>(null);

  // Keep the newest card in view while adding several in a row.
  useEffect(() => {
    if (adding) listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [adding, column.cards.length]);

  return (
    <section
      ref={setNodeRef}
      className={`column ${isDragging ? "placeholder-column" : ""}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      aria-label={column.name}
    >
      <header className="column-header" ref={setActivatorNodeRef} {...attributes} {...listeners}>
        {renaming ? (
          <InlineInput
            initial={column.name}
            keepOpen={false}
            className="rename"
            onSubmit={onRename}
            onClose={() => setRenaming(false)}
          />
        ) : (
          <>
            <h2 onDoubleClick={() => setRenaming(true)} title="Double-click to rename">
              {column.name}
            </h2>
            <span className="count">{column.cards.length}</span>
            <ColumnMenu onRename={() => setRenaming(true)} onDelete={onDelete} />
          </>
        )}
      </header>

      <div className="column-cards" ref={listRef}>
        <SortableContext items={column.cards.map((k) => `card-${k.id}`)} strategy={verticalListSortingStrategy}>
          {column.cards.map((card) => (
            <CardItem key={card.id} card={card} onOpen={() => onOpenCard(card.id)} />
          ))}
        </SortableContext>
        {adding && <InlineInput placeholder="Card title" submitLabel="Add Card" onSubmit={onAddCard} onClose={() => setAdding(false)} />}
      </div>

      {!adding && (
        <button className="button ghost wide add-card" onClick={() => setAdding(true)}>
          <PlusIcon /> Add Card
        </button>
      )}
    </section>
  );
}

function ColumnMenu({ onRename, onDelete }: { onRename: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const choose = (action: () => void) => () => {
    setOpen(false);
    action();
  };

  return (
    <div className="menu-anchor" ref={ref} onPointerDown={(e) => e.stopPropagation()}>
      <button className="icon-button" aria-label="Column options" aria-expanded={open} onClick={() => setOpen(!open)}>
        <MoreIcon />
      </button>
      {open && (
        <div className="menu" role="menu">
          <button role="menuitem" onClick={choose(onRename)}>
            <PencilIcon /> Rename
          </button>
          <button role="menuitem" className="destructive" onClick={choose(onDelete)}>
            <TrashIcon /> Delete
          </button>
        </div>
      )}
    </div>
  );
}

export function ColumnPreview({ column }: { column: Column }) {
  return (
    <section className="column overlay">
      <header className="column-header">
        <h2>{column.name}</h2>
        <span className="count">{column.cards.length}</span>
      </header>
      <div className="column-cards">
        {column.cards.map((card) => (
          <CardPreview key={card.id} card={card} />
        ))}
      </div>
    </section>
  );
}
