import { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { api, errorMessage, pickExistingBoardFile, pickNewBoardFile, type Board, type Theme } from "./api";
import Launcher from "./components/Launcher";
import BoardView from "./components/BoardView";
import { ErrorToast } from "./components/ErrorToast";

const THEME_KEY = "turtleflow.theme";

function initialTheme(): Theme {
  return localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
}

export default function App() {
  const [board, setBoard] = useState<Board | null>(null);
  const [ready, setReady] = useState(false);
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [error, setError] = useState<string | null>(null);
  const hasBoard = useRef(false);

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
