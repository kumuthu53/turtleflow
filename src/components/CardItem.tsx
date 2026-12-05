import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { CardSummary } from "../api";
import { ChecklistIcon, DescriptionIcon } from "./Icons";

function CardBody({ card }: { card: CardSummary }) {
  const complete = card.checklistTotal > 0 && card.checklistDone === card.checklistTotal;
  return (
    <>
      <div className={`card-title ${card.title ? "" : "placeholder"}`}>{card.title || "Untitled card"}</div>
      {(card.hasDescription || card.checklistTotal > 0) && (
        <div className="card-badges">
          {card.hasDescription && (
            <span className="badge" title="Has a description">
              <DescriptionIcon />
            </span>
          )}
          {card.checklistTotal > 0 && (
            <span className={`badge ${complete ? "complete" : ""}`} title="Checklist">
              <ChecklistIcon /> {card.checklistDone}/{card.checklistTotal}
            </span>
          )}
        </div>
      )}
    </>
  );
}

export function CardItem({ card, onOpen }: { card: CardSummary; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `card-${card.id}`,
  });
  return (
    <div
      ref={setNodeRef}
      className={`card ${isDragging ? "placeholder-card" : ""}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      {...listeners}
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
    >
      <CardBody card={card} />
    </div>
  );
}

export function CardPreview({ card }: { card: CardSummary }) {
  return (
    <div className="card overlay">
      <CardBody card={card} />
    </div>
  );
}
