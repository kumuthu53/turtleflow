import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";

export interface CardSummary {
  id: number;
  title: string;
  hasDescription: boolean;
  checklistTotal: number;
  checklistDone: number;
}

export interface Column {
  id: number;
  name: string;
  cards: CardSummary[];
}

export interface Board {
  path: string;
  name: string;
  settings: Record<string, string>;
  columns: Column[];
}

export interface ChecklistItem {
  id: number;
  text: string;
  done: boolean;
}

export interface CardDetail {
  id: number;
  columnId: number;
  title: string;
  description: string;
  checklist: ChecklistItem[];
}

export type Theme = "dark" | "light";

/** Per-user preferences, shared by every board (stored outside the .turtle files). */
export interface Preferences {
  zoom: number;
}

const FILTERS = [{ name: "TurtleSlate board", extensions: ["turtle"] }];

/** Asks for a location and creates a new board file there. Returns its path. */
export async function pickNewBoardFile(): Promise<string | null> {
  const path = await save({ title: "Create board", defaultPath: "Untitled.turtle", filters: FILTERS });
  if (!path) return null;
  return invoke<string>("create_board_file", { path });
}

/** Asks the user to pick an existing board file. */
export async function pickExistingBoardFile(): Promise<string | null> {
  const path = await open({ title: "Open board", multiple: false, directory: false, filters: FILTERS });
  return typeof path === "string" ? path : null;
}

export const api = {
  takePendingFile: () => invoke<string | null>("take_pending_file"),
  openBoard: (path: string) => invoke<Board | null>("open_board", { path }),
  openBoardWindow: (path: string) => invoke<void>("open_board_window", { path }),
  getBoard: () => invoke<Board>("get_board"),
  setSetting: (key: string, value: string) => invoke<void>("set_setting", { key, value }),

  getPreferences: () => invoke<Preferences>("get_preferences"),
  setZoom: (zoom: number) => invoke<Preferences>("set_zoom", { zoom }),

  addColumn: (name: string) => invoke<Column>("add_column", { name }),
  renameColumn: (id: number, name: string) => invoke<void>("rename_column", { id, name }),
  deleteColumn: (id: number) => invoke<void>("delete_column", { id }),
  reorderColumns: (ids: number[]) => invoke<void>("reorder_columns", { ids }),

  addCard: (columnId: number, title: string) => invoke<CardSummary>("add_card", { columnId, title }),
  getCard: (id: number) => invoke<CardDetail>("get_card", { id }),
  updateCard: (id: number, fields: { title?: string; description?: string }) =>
    invoke<void>("update_card", { id, ...fields }),
  moveCard: (id: number, columnId: number, index: number) => invoke<void>("move_card", { id, columnId, index }),
  deleteCard: (id: number) => invoke<void>("delete_card", { id }),

  addChecklistItem: (cardId: number, index: number, text = "") =>
    invoke<ChecklistItem>("add_checklist_item", { cardId, index, text }),
  updateChecklistItem: (id: number, fields: { text?: string; done?: boolean }) =>
    invoke<void>("update_checklist_item", { id, ...fields }),
  deleteChecklistItem: (id: number) => invoke<void>("delete_checklist_item", { id }),
};

export function errorMessage(e: unknown): string {
  return typeof e === "string" ? e : e instanceof Error ? e.message : String(e);
}
