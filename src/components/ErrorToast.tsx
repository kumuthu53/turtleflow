import { useEffect } from "react";
import { CloseIcon } from "./Icons";

export function ErrorToast({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDismiss, 8000);
    return () => clearTimeout(t);
  }, [message, onDismiss]);

  return (
    <div className="toast" role="alert">
      <span>{message}</span>
      <button className="icon-button" onClick={onDismiss} aria-label="Dismiss">
        <CloseIcon />
      </button>
    </div>
  );
}
