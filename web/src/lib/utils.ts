import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import type { Job } from "../types";
export function cn(...inputs: ClassValue[]) { return twMerge(clsx(inputs)); }
// An Enter that confirms an IME candidate must not also submit the field.
export function isComposing(event: { nativeEvent: { isComposing?: boolean; keyCode?: number } }) {
  const native = event.nativeEvent;
  return Boolean(native.isComposing) || native.keyCode === 229;
}
// Arrow keys move focus across a radiogroup whose items carry a roving tabindex.
export function radioGroupKeys(event: ReactKeyboardEvent<HTMLElement>) {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const keys: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
  const step = keys[event.key];
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not(:disabled)')];
  if (!items.length) return;
  let index: number;
  if (step !== undefined) {
    const current = items.indexOf(document.activeElement as HTMLElement);
    index = (Math.max(0, current) + step + items.length) % items.length;
  } else if (event.key === "Home") index = 0;
  else if (event.key === "End") index = items.length - 1;
  else return;
  event.preventDefault();
  items[index].focus();
  items[index].click();
}
export function taskPercent(job: Job) {
  const scanning = job.scan?.phase !== "indexed" && job.current.some(activity => ["storage", "discover", "scan", "read", "staging_wait", "probe", "artwork"].includes(activity.phase));
  return Math.round(Math.max(0, Math.min(1, scanning && job.scan?.total ? job.scan.processed / job.scan.total : job.progress)) * 100);
}
