import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
} from "react";

export type DialogSize = "sm" | "md" | "lg" | "xl";

const SIZE_MAX_WIDTH: Record<DialogSize, string> = {
  sm: "440px",
  md: "580px",
  lg: "860px",
  xl: "1020px",
};

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  headerActions?: ReactNode;
  size?: DialogSize;
  dismissible?: boolean;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Accessible modal built on native <dialog> + showModal().
 * Uses useLayoutEffect so the top-layer dialog has real dimensions before
 * child effects (such as WebGL canvas initialization) execute.
 */
export function ModalDialog({
  open,
  onClose,
  title,
  subtitle,
  headerActions,
  size = "md",
  dismissible = true,
  children,
  footer,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const pressedOutsideRef = useRef(false);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      onClose();
    };

    const handleCancel = (e: Event) => {
      if (!dismissible) {
        e.preventDefault();
      }
    };

    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (!dismissible) return;
      pressedOutsideRef.current = isOutside(e);
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (!dismissible) return;
      if (pressedOutsideRef.current && isOutside(e)) {
        dialog.close();
      }
      pressedOutsideRef.current = false;
    };

    dialog.addEventListener("close", handleClose);
    dialog.addEventListener("cancel", handleCancel);
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      dialog.addEventListener("pointerdown", handlePointerDown);
      dialog.addEventListener("pointerup", handlePointerUp);
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("cancel", handleCancel);
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, [dismissible, onClose]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="app-dialog"
      style={{ "--dialog-max-w": SIZE_MAX_WIDTH[size] } as CSSProperties}
      {...({ closedby: dismissible ? "any" : "none" } as Record<string, string>)}
    >
      <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-6 py-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1
              id={titleId}
              className="truncate text-base font-semibold text-[var(--text-primary)]"
            >
              {title}
            </h1>
            {headerActions && <div className="flex items-center gap-1.5">{headerActions}</div>}
          </div>
          {subtitle && <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{subtitle}</p>}
        </div>
        {dismissible && (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close"
            className="shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>

      {footer && (
        <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)]/50 px-6 py-3.5">
          {footer}
        </div>
      )}
    </dialog>
  );
}
