import { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { listen } from "@tauri-apps/api/event";
import { api, errorMessage, pickExistingBoardFile, pickNewBoardFile, type Board, type Preferences, type Theme } from "./api";
import { DEFAULT_ZOOM, zoomIn, zoomOut, zoomShortcut } from "./zoom";
import Launcher from "./components/Launcher";
import BoardView from "./components/BoardView";
import { ErrorToast } from "./components/ErrorToast";

const THEME_KEY = "turtleslate.theme";

function initialTheme(): Theme {
  return localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
}

export default function App() {
  const [board, setBoard] = useState<Board | null>(null);
  const [ready, setReady] = useState(false);
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoomState] = useState(DEFAULT_ZOOM);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const hasBoard = useRef(false);

  // Zoom is a per-user preference shared by all boards. It is stored by the
  // backend in the user's config folder, and every window is told when it changes.
  useEffect(() => {
    api.getPreferences().then((p) => setZoomState(p.zoom), () => {});
    const unlisten = listen<Preferences>("preferences-changed", (e) => setZoomState(e.payload.zoom));
    return () => {
      unlisten.then((f) => f());
    };
  }, []);

  const setZoom = useCallback((next: number) => {
    setZoomState(next);
    api.setZoom(next).catch((e) => setError(`Could not save the zoom level: ${errorMessage(e)}`));
  }, []);

  const zoomControls = {
    zoom,
    onZoomIn: () => setZoom(zoomIn(zoomRef.current)),
    onZoomOut: () => setZoom(zoomOut(zoomRef.current)),
    onZoomReset: () => setZoom(DEFAULT_ZOOM),
  };

  // Ctrl + "+" / Ctrl + "-" / Ctrl + 0, while a board is open.
  useEffect(() => {
    if (!board) return;
    const onKey = (e: KeyboardEvent) => {
      const action = zoomShortcut(e);
      if (!action) return;
      e.preventDefault();
      if (action === "in") setZoom(zoomIn(zoomRef.current));
      else if (action === "out") setZoom(zoomOut(zoomRef.current));
      else setZoom(DEFAULT_ZOOM);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [board, setZoom]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  /** Loads a board into this window. */
  const openHere = useCallback(async (path: string) => {
    try {
      const b = await api.openBoard(path);
      if (!b) {
        // Already open in another window, which has been focused instead.
        if (!hasBoard.current) await getCurrentWebviewWindow().close();
        return;
      }
      hasBoard.current = true;
      setBoard(b);
      setTheme(b.settings.theme === "light" ? "light" : "dark");
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  // A file may have been handed to this window at launch (command line, file
  // manager) or later (macOS "Open With").
  useEffect(() => {
    let disposed = false;
    const takePending = async () => {
      const path = await api.takePendingFile();
      if (path && !disposed) await openHere(path);
    };
    const unlisten = getCurrentWebviewWindow().listen("pending-file", takePending);
    takePending().finally(() => !disposed && setReady(true));
    return () => {
      disposed = true;
      unlisten.then((f) => f());
    };
  }, [openHere]);

  const createBoard = async () => {
    try {
      const path = await pickNewBoardFile();
      if (!path) return;
      if (hasBoard.current) await api.openBoardWindow(path);
      else await openHere(path);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const openBoard = async () => {
    try {
      const path = await pickExistingBoardFile();
      if (!path) return;
      if (hasBoard.current) await api.openBoardWindow(path);
      else await openHere(path);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const toggleTheme = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    if (hasBoard.current) api.setSetting("theme", next).catch((e) => setError(errorMessage(e)));
  };

  const dismissError = useCallback(() => setError(null), []);

  if (!ready) return null;

  return (
    <>
      {board ? (
        <BoardView
          board={board}
          theme={theme}
          onToggleTheme={toggleTheme}
          zoom={zoomControls}
          onCreateBoard={createBoard}
          onOpenBoard={openBoard}
          onError={setError}
        />
      ) : (
        <Launcher theme={theme} onToggleTheme={toggleTheme} onCreate={createBoard} onOpen={openBoard} />
      )}
      {error && <ErrorToast message={error} onDismiss={dismissError} />}
    </>
  );
}
