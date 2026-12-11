import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useI18n, type MessageKey, type Params } from "../i18n";
import { Button } from "./ui/button";

export type Confirmation = {
  message: MessageKey;
  params?: Params;
  // Destructive confirmations read as a warning and keep the action on the right.
  tone?: "default" | "danger";
  confirm?: MessageKey;
};

type Pending = Confirmation & { resolve: (confirmed: boolean) => void };
type Confirm = (request: Confirmation) => Promise<boolean>;

const Context = createContext<Confirm | undefined>(undefined);

export function useConfirm() {
  const confirm = useContext(Context);
  if (!confirm) throw new Error("ConfirmProvider is missing");
  return confirm;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending>();
  const queue = useRef<Pending[]>([]);
  const confirm = useCallback<Confirm>(request => new Promise<boolean>(resolve => {
    queue.current.push({ ...request, resolve });
    setPending(queue.current[0]);
  }), []);
  const settle = useCallback((confirmed: boolean) => {
    const [current] = queue.current.splice(0, 1);
    current?.resolve(confirmed);
    setPending(queue.current[0]);
  }, []);
  return <Context.Provider value={confirm}>{children}{pending && <ConfirmDialog request={pending} onSettle={settle} />}</Context.Provider>;
}

function ConfirmDialog({ request, onSettle }: { request: Pending; onSettle: (confirmed: boolean) => void }) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null | undefined>(undefined);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const titleID = useId();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    // StrictMode replays this effect; the opener is captured only on the first pass so a
    // replayed cleanup never steals focus back from the dialog it just reopened.
    const returnTo = opener.current ?? (opener.current = document.activeElement as HTMLElement | null);
    if (!element.open) element.showModal();
    // Let the dialog paint before starting the entrance, so no frame shows it mid-motion.
    const frame = requestAnimationFrame(() => {
      setOpen(true);
      confirmButton.current?.focus({ preventScroll: true });
    });
    return () => {
      cancelAnimationFrame(frame);
      if (!element.open) return;
      element.close();
      if (returnTo?.isConnected) returnTo.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={dialog} className="confirm-dialog" aria-labelledby={titleID} data-open={open} onCancel={event => {
    event.preventDefault();
    onSettle(false);
  }} onClick={event => {
    // A click on the backdrop lands on the dialog element itself.
    if (event.target === event.currentTarget) onSettle(false);
  }}><div className="confirm-body"><p id={titleID}>{t(request.message, request.params)}</p><div className="confirm-actions">
    <Button type="button" variant="ghost" onClick={() => onSettle(false)}>{t("app.cancel")}</Button>
    <Button ref={confirmButton} type="button" variant={request.tone === "danger" ? "destructive" : "default"} onClick={() => onSettle(true)}>{t(request.confirm || "app.confirmAction")}</Button>
  </div></div></dialog>;
}
