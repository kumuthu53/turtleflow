import logo from "../assets/turtleslate-logo.svg";
import type { Theme } from "../api";
import { FolderOpenIcon, NewBoardIcon } from "./Icons";
import { SettingsMenu } from "./SettingsMenu";

interface Props {
  theme: Theme;
  onToggleTheme: () => void;
  onCreate: () => void;
  onOpen: () => void;
}

export default function Launcher({ theme, onToggleTheme, onCreate, onOpen }: Props) {
  return (
    <main className="launcher">
      <div className="launcher-theme">
        <SettingsMenu theme={theme} onToggleTheme={onToggleTheme} />
      </div>
      <div className="launcher-content">
        <img src={logo} className="launcher-logo" alt="" />
        <h1>TurtleSlate</h1>
        <p className="muted">Slow and steady Kanban boards. Each board is saved as a single .turtle file.</p>
        <div className="launcher-actions">
          <button className="button primary large" onClick={onCreate}>
            <NewBoardIcon /> Create New Board…
          </button>
          <button className="button large" onClick={onOpen}>
            <FolderOpenIcon /> Open Existing Board…
          </button>
        </div>
      </div>
    </main>
  );
}
