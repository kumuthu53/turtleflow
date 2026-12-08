import { useCallback, useRef, useState } from "react";
import type { Theme } from "../api";
import { canZoomIn, canZoomOut, formatZoom } from "../zoom";
import { MinusIcon, PlusIcon, SettingsIcon } from "./Icons";
import { useDismiss } from "./useDismiss";

const isMac = navigator.userAgent.includes("Mac");
const mod = isMac ? "⌘" : "Ctrl";

export interface ZoomControls {
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
}

interface Props {
  theme: Theme;
  onToggleTheme: () => void;
  /** Only shown when a board is open, since zoom applies to the board. */
  zoom?: ZoomControls;
}

export function SettingsMenu({ theme, onToggleTheme, zoom }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(ref, open, close);

  return (
    <div className="menu-anchor" ref={ref}>
      <button
        className={`icon-button ${open ? "active" : ""}`}
        aria-label="Settings"
        title="Settings"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <SettingsIcon />
      </button>
      {open && (
        <div className="menu settings-menu" role="menu">
          <button
            role="menuitemcheckbox"
            aria-checked={theme === "dark"}
            className="menu-row"
            onClick={onToggleTheme}
          >
            <span>Dark Mode</span>
            <span className={`switch ${theme === "dark" ? "on" : ""}`} aria-hidden="true">
              <span className="switch-knob" />
            </span>
          </button>
          {zoom && (
            <div className="menu-row zoom-row" role="group" aria-label="Zoom">
              <span>Zoom</span>
              <div className="zoom-controls">
                <button
                  className="icon-button small"
                  onClick={zoom.onZoomOut}
                  disabled={!canZoomOut(zoom.zoom)}
                  aria-label="Zoom out"
                  title={`Zoom out (${mod} −)`}
                >
                  <MinusIcon />
                </button>
                <button
                  className="zoom-level"
                  onClick={zoom.onZoomReset}
                  aria-label={`Zoom ${formatZoom(zoom.zoom)}, reset to 100%`}
                  title={`Reset zoom (${mod} 0)`}
                >
                  {formatZoom(zoom.zoom)}
                </button>
                <button
                  className="icon-button small"
                  onClick={zoom.onZoomIn}
                  disabled={!canZoomIn(zoom.zoom)}
                  aria-label="Zoom in"
                  title={`Zoom in (${mod} +)`}
                >
                  <PlusIcon />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
