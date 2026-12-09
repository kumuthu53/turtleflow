import { useCallback, useRef, useState } from "react";
import {
  closestCenter,
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { arrayMove, horizontalListSortingStrategy, SortableContext } from "@dnd-kit/sortable";
import { ask } from "@tauri-apps/plugin-dialog";
import logo from "../assets/turtleslate-logo.svg";
import { api, errorMessage, type Board, type CardSummary, type Column, type Theme } from "../api";
import { ColumnView, ColumnPreview } from "./ColumnView";
import { CardPreview } from "./CardItem";
import CardModal from "./CardModal";
import { InlineInput } from "./InlineInput";
import { FolderOpenIcon, NewBoardIcon, PlusIcon } from "./Icons";
import { SettingsMenu, type ZoomControls } from "./SettingsMenu";

interface Props {
  board: Board;
  theme: Theme;
  onToggleTheme: () => void;
  zoom: ZoomControls;
  onCreateBoard: () => void;
  onOpenBoard: () => void;
  onError: (message: string) => void;
}

type DragKind = "column" | "card";

export const columnKey = (id: number) => `column-${id}`;
export const cardKey = (id: number) => `card-${id}`;

function parseKey(key: UniqueIdentifier): { kind: DragKind; id: number } {
  const [kind, id] = String(key).split("-");
  return { kind: kind as DragKind, id: Number(id) };
}

const columnOfCard = (columns: Column[], cardId: number) => columns.find((c) => c.cards.some((k) => k.id === cardId));

export default function BoardView({ board, theme, onToggleTheme, zoom, onCreateBoard, onOpenBoard, onError }: Props) {
  const [columns, setColumns] = useState<Column[]>(board.columns);
  const [openCard, setOpenCard] = useState<number | null>(null);
  const [addingColumn, setAddingColumn] = useState(false);
  const [dragging, setDragging] = useState<{ kind: DragKind; id: number } | null>(null);
  const columnsRef = useRef(columns);
  columnsRef.current = columns;
  const beforeDrag = useRef<Column[]>([]);

  /** Runs a write; if it fails, reports it and reloads the board from disk. */
  const persist = useCallback(
    (write: Promise<unknown>) => {
      write.catch(async (e) => {
        onError(`Could not save: ${errorMessage(e)}`);
        try {
          setColumns((await api.getBoard()).columns);
        } catch {
          /* keep the local state */
        }
      });
    },
    [onError],
  );

  const updateCardSummary = useCallback((id: number, patch: Partial<CardSummary>) => {
    setColumns((cols) =>
      cols.map((c) => ({ ...c, cards: c.cards.map((k) => (k.id === id ? { ...k, ...patch } : k)) })),
    );
  }, []);

  // --- columns -------------------------------------------------------------

  const addColumn = async (name: string) => {
    try {
      const column = await api.addColumn(name);
      setColumns((cols) => [...cols, column]);
    } catch (e) {
      onError(errorMessage(e));
    }
  };

  const renameColumn = (id: number, name: string) => {
    setColumns((cols) => cols.map((c) => (c.id === id ? { ...c, name } : c)));
    persist(api.renameColumn(id, name));
  };

  const deleteColumn = async (column: Column) => {
    if (column.cards.length > 0) {
      const n = column.cards.length;
      const ok = await ask(`“${column.name}” and its ${n} card${n === 1 ? "" : "s"} will be deleted.`, {
        title: "Delete column?",
        kind: "warning",
        okLabel: "Delete",
        cancelLabel: "Cancel",
      });
      if (!ok) return;
    }
    setColumns((cols) => cols.filter((c) => c.id !== column.id));
    persist(api.deleteColumn(column.id));
  };

  // --- cards ---------------------------------------------------------------

  const addCard = async (columnId: number, title: string) => {
    try {
      const card = await api.addCard(columnId, title);
      setColumns((cols) => cols.map((c) => (c.id === columnId ? { ...c, cards: [...c.cards, card] } : c)));
    } catch (e) {
      onError(errorMessage(e));
    }
  };

  const deleteCard = (id: number) => {
    setOpenCard(null);
    setColumns((cols) => cols.map((c) => ({ ...c, cards: c.cards.filter((k) => k.id !== id) })));
    persist(api.deleteCard(id));
  };

  // --- drag and drop -------------------------------------------------------

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const collisionDetection: CollisionDetection = useCallback((args) => {
    const kind = parseKey(args.active.id).kind;
    const columnTargets = args.droppableContainers.filter((c) => parseKey(c.id).kind === "column");
    if (kind === "column") return closestCenter({ ...args, droppableContainers: columnTargets });

    // A card: first find the column under the pointer, then the closest card in it.
    const overColumn =
      pointerWithin({ ...args, droppableContainers: columnTargets })[0] ??
      closestCenter({ ...args, droppableContainers: columnTargets })[0];
    if (!overColumn) return [];
    const column = columnsRef.current.find((c) => columnKey(c.id) === overColumn.id);
    const cardIds = new Set(column?.cards.map((k) => cardKey(k.id)));
    const cardTargets = args.droppableContainers.filter((c) => cardIds.has(String(c.id)));
    if (cardTargets.length > 0) {
      const hit = closestCenter({ ...args, droppableContainers: cardTargets });
      if (hit.length > 0) return hit;
    }
    return [overColumn];
  }, []);

  const onDragStart = ({ active }: DragStartEvent) => {
    beforeDrag.current = columnsRef.current;
    setDragging(parseKey(active.id));
  };

  // Moves a card into another column while it is being dragged, so the
  // target column opens a gap for it.
  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const a = parseKey(active.id);
    const o = parseKey(over.id);
    if (a.kind !== "card" || a.id === o.id) return;

    setColumns((cols) => {
      const from = columnOfCard(cols, a.id);
      const to = o.kind === "column" ? cols.find((c) => c.id === o.id) : columnOfCard(cols, o.id);
      if (!from || !to || from.id === to.id) return cols;
      const card = from.cards.find((k) => k.id === a.id)!;
      let index = to.cards.length;
      if (o.kind === "card") {
        index = to.cards.findIndex((k) => k.id === o.id);
        const dragged = active.rect.current.translated;
        if (dragged && dragged.top + dragged.height / 2 > over.rect.top + over.rect.height / 2) index += 1;
      }
      return cols.map((c) => {
        if (c.id === from.id) return { ...c, cards: c.cards.filter((k) => k.id !== a.id) };
        if (c.id === to.id) return { ...c, cards: [...c.cards.slice(0, index), card, ...c.cards.slice(index)] };
        return c;
      });
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null);
    const a = parseKey(active.id);
    let cols = columnsRef.current;

    if (a.kind === "column") {
      if (!over || over.id === active.id) return;
      const from = cols.findIndex((c) => c.id === a.id);
      const to = cols.findIndex((c) => columnKey(c.id) === over.id);
      if (from < 0 || to < 0) return;
      const next = arrayMove(cols, from, to);
      setColumns(next);
      persist(api.reorderColumns(next.map((c) => c.id)));
      return;
    }

    // Reorder within the column the card ended up in.
    if (over) {
      const o = parseKey(over.id);
      const column = columnOfCard(cols, a.id);
      if (column && o.kind === "card" && o.id !== a.id && column.cards.some((k) => k.id === o.id)) {
        const from = column.cards.findIndex((k) => k.id === a.id);
        const to = column.cards.findIndex((k) => k.id === o.id);
        cols = cols.map((c) => (c.id === column.id ? { ...c, cards: arrayMove(c.cards, from, to) } : c));
        setColumns(cols);
      }
    }

    const column = columnOfCard(cols, a.id);
    const original = columnOfCard(beforeDrag.current, a.id);
    if (!column || !original) return;
    const index = column.cards.findIndex((k) => k.id === a.id);
    const originalIndex = original.cards.findIndex((k) => k.id === a.id);
    if (column.id !== original.id || index !== originalIndex) persist(api.moveCard(a.id, column.id, index));
  };

  const onDragCancel = () => {
    setDragging(null);
    setColumns(beforeDrag.current);
  };

  const draggedColumn = dragging?.kind === "column" ? columns.find((c) => c.id === dragging.id) : undefined;
  const draggedCard =
    dragging?.kind === "card" ? columnOfCard(columns, dragging.id)?.cards.find((k) => k.id === dragging.id) : undefined;

  return (
    <div className="board-window">
      <header className="board-header">
        <div className="board-title">
          <img src={logo} alt="" className="board-logo" />
          <div>
            <h1>{board.name}</h1>
            <div className="board-path" title={board.path}>
              {`\u200e${board.path}\u200e`}
            </div>
          </div>
        </div>
        <div className="header-actions">
          <button className="button flat" onClick={onCreateBoard} title="Create a new board in a new window">
            <NewBoardIcon /> New Board
          </button>
          <button className="button flat" onClick={onOpenBoard} title="Open a board in a new window">
            <FolderOpenIcon /> Open Board
          </button>
          <SettingsMenu theme={theme} onToggleTheme={onToggleTheme} zoom={zoom} />
        </div>
      </header>

      {/* Zoom applies to the board and card form, not the header above. */}
      <div className="board-zoom" style={{ "--z": zoom.zoom } as React.CSSProperties}>
        <DndContext
          sensors={sensors}
          collisionDetection={collisionDetection}
          onDragStart={onDragStart}
          onDragOver={onDragOver}
          onDragEnd={onDragEnd}
          onDragCancel={onDragCancel}
        >
          <main className="board">
            <SortableContext items={columns.map((c) => columnKey(c.id))} strategy={horizontalListSortingStrategy}>
              {columns.map((column) => (
                <ColumnView
                  key={column.id}
                  column={column}
                  onRename={(name) => renameColumn(column.id, name)}
                  onDelete={() => deleteColumn(column)}
                  onAddCard={(title) => addCard(column.id, title)}
                  onOpenCard={setOpenCard}
                />
              ))}
            </SortableContext>

            <div className="add-column">
              {addingColumn ? (
                <InlineInput
                  placeholder="Column name"
                  submitLabel="Add Column"
                  onSubmit={addColumn}
                  onClose={() => setAddingColumn(false)}
                />
              ) : (
                <button className="button ghost wide" onClick={() => setAddingColumn(true)}>
                  <PlusIcon /> Add Column
                </button>
              )}
            </div>
          </main>

          <DragOverlay>
            {draggedColumn && <ColumnPreview column={draggedColumn} />}
            {draggedCard && <CardPreview card={draggedCard} />}
          </DragOverlay>
        </DndContext>

        {openCard !== null && (
          <CardModal
            cardId={openCard}
            columnName={columnOfCard(columns, openCard)?.name ?? ""}
            onClose={() => setOpenCard(null)}
            onSummaryChange={updateCardSummary}
            onDelete={deleteCard}
            onError={onError}
          />
        )}
      </div>
    </div>
  );
}
