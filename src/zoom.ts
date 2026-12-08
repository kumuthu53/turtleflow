/** Zoom levels the board steps through, as in most desktop apps. */
export const ZOOM_LEVELS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
export const DEFAULT_ZOOM = 1;

const EPSILON = 0.001;

export function zoomIn(zoom: number): number {
  return ZOOM_LEVELS.find((z) => z > zoom + EPSILON) ?? ZOOM_LEVELS[ZOOM_LEVELS.length - 1];
}

export function zoomOut(zoom: number): number {
  return [...ZOOM_LEVELS].reverse().find((z) => z < zoom - EPSILON) ?? ZOOM_LEVELS[0];
}

export const canZoomIn = (zoom: number) => zoom < ZOOM_LEVELS[ZOOM_LEVELS.length - 1] - EPSILON;
export const canZoomOut = (zoom: number) => zoom > ZOOM_LEVELS[0] + EPSILON;

export const formatZoom = (zoom: number) => `${Math.round(zoom * 100)}%`;

/**
 * Maps a key press to a zoom action: Ctrl (Cmd on macOS) with "+" / "=" zooms
 * in, with "-" / "_" zooms out, and with "0" resets.
 */
export function zoomShortcut(e: KeyboardEvent): "in" | "out" | "reset" | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
  switch (e.key) {
    case "+":
    case "=":
      return "in";
    case "-":
    case "_":
      return "out";
    case "0":
      return "reset";
    default:
      return null;
  }
}
