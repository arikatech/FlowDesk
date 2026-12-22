import { useEffect, useRef } from 'react';
import type {
  InputHTMLAttributes,
  ReactNode,
} from 'react';

export function Brand({
  light = false,
}: {
  light?: boolean;
}) {
  return (
    <div className="flex items-center gap-2 text-xl font-bold">
      <span
        aria-hidden="true"
        className={`grid size-9 place-items-center rounded-lg ${
          light
            ? 'bg-white text-brand-600'
            : 'bg-brand-600 text-white'
        }`}
      >
        F
      </span>
      <span>FlowDesk</span>
    </div>
  );
}

interface FieldProps
  extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
}

export function Field({ label, ...props }: FieldProps) {
  return (
    <label>
      <span>{label}</span>
      <input {...props} className="field" />
    </label>
  );
}

export function ErrorMessage({
  message,
}: {
  message: string | null;
}) {
  if (!message) return null;

  return (
    <p role="alert" className="error-message">
      {message}
    </p>
  );
}

interface DialogProps {
  title: string;
  busy?: boolean;
  onClose: () => void;
  children: ReactNode;
}

export function Dialog({
  title,
  busy = false,
  onClose,
  children,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;

    dialog?.showModal();

    return () => {
      dialog?.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      className="m-auto w-[min(92vw,480px)] rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
      onCancel={(event) => {
        event.preventDefault();

        if (!busy) onClose();
      }}
    >
      <div className="mb-5 flex items-center justify-between">
        <h2>{title}</h2>

        <button
          type="button"
          aria-label="Close dialog"
          disabled={busy}
          onClick={onClose}
          className="text-xl text-slate-500 hover:text-slate-900"
        >
          ×
        </button>
      </div>

      {children}
    </dialog>
  );
}