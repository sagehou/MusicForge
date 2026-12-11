import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useI18n } from "../i18n";
import { Button } from "./ui/button";

export function InlineDetails({ id, title, subtitle, children, close, returnFocusID, closeLabel, busy = false, actions, className = "" }: {
  id: string; title: string; subtitle?: string; children: ReactNode; close: () => void | Promise<unknown>; returnFocusID: string; closeLabel?: string;
  busy?: boolean; actions?: ReactNode; className?: string;
}) {
  const { t } = useI18n();
  const headingID = useId();
  const panel = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const latest = useRef({ close, busy });
  latest.current = { close, busy };
  function collapse() {
    if (latest.current.busy) return;
    // Closing may ask for confirmation first; only restore focus once it actually closed.
    void Promise.resolve(latest.current.close()).then(() => requestAnimationFrame(() => {
      const trigger = document.getElementById(returnFocusID);
      const target = trigger?.getClientRects().length ? trigger : document.getElementById("library-title");
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "nearest" });
    }));
  }
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [returnFocusID]);
  useEffect(() => {
    if (!busy && document.activeElement === document.body && panel.current?.getClientRects().length) heading.current?.focus({ preventScroll: true });
  }, [busy]);
  return <section ref={panel} id={id} role="region" className={`inline-details ${className}`} aria-labelledby={headingID} aria-busy={busy} onKeyDown={event => {
    const target = event.target as Element;
    if (event.key === "Escape" && !event.defaultPrevented && target.closest(".inline-details") === event.currentTarget && !event.currentTarget.contains(target.closest("details[open]")) && !event.currentTarget.closest("[inert]")) {
      event.preventDefault(); collapse();
    }
  }}>
    <header className="detail-heading"><div className="detail-titlebar"><div><h2 id={headingID} ref={heading} tabIndex={-1}>{title}</h2>{subtitle && <p dir="auto">{subtitle}</p>}</div><div className="actions">{actions}<Button type="button" variant="ghost" size="icon" aria-label={closeLabel || t("app.close")} title={closeLabel || t("app.close")} disabled={busy} onClick={collapse}><X size={18} /></Button></div></div></header>
    <div className="detail-content">{children}</div>
  </section>;
}
