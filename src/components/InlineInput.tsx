import { useEffect, useRef, useState } from "react";

interface Props {
  initial?: string;
  placeholder?: string;
  /** Show "submit" and "cancel" buttons under the input. */
  submitLabel?: string;
  /** Stay open after submitting, ready for the next entry. */
  keepOpen?: boolean;
  className?: string;
  onSubmit: (value: string) => void;
  onClose: () => void;
}

/** A text field for quick entry: Enter submits, Escape cancels, clicking away submits. */
export function InlineInput({ initial = "", placeholder, submitLabel, keepOpen = true, className, onSubmit, onClose }: Props) {
  const [value, setValue] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  const commit = (close: boolean) => {
    if (done.current) return;
    const v = value.trim();
    if (v && v !== initial) onSubmit(v);
    if (v && keepOpen && !close) {
      setValue("");
      return;
    }
    done.current = true;
    onClose();
  };

  const cancel = () => {
    done.current = true;
    onClose();
  };

  // Buttons must not steal focus, or the input's blur would fire first.
  const keepFocus = (e: React.MouseEvent) => e.preventDefault();

  return (
    <form
      className={`inline-input ${className ?? ""}`}
      onSubmit={(e) => {
        e.preventDefault();
        commit(false);
      }}
    >
      <input
        ref={ref}
        className="entry"
        value={value}
        placeholder={placeholder}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => commit(true)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            cancel();
          }
        }}
        onPointerDown={(e) => e.stopPropagation()}
      />
      {submitLabel && (
        <div className="inline-input-actions">
          <button type="submit" className="button primary small" onMouseDown={keepFocus}>
            {submitLabel}
          </button>
          <button type="button" className="button flat small" onMouseDown={keepFocus} onClick={cancel}>
            Cancel
          </button>
        </div>
      )}
    </form>
  );
}
