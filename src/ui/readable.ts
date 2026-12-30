// Sizes and dates the way people read them.

import { m } from "../paraglide/messages.js";

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** "2 min ago"; `now` is injectable for tests. */
export function formatRelativeDate(iso: string, now: number = Date.now()): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "";
  const seconds = Math.max(0, Math.round((now - time) / 1000));
  if (seconds < 45) return m.ui_just_now();
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return m.ui_minutes_ago({ count: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return m.ui_hours_ago({ count: hours });
  const days = Math.round(hours / 24);
  if (days < 30) return m.ui_days_ago({ count: days });
  return new Date(time).toLocaleDateString();
}

/** When something was changed; empty for a time of 0. */
export const sinceTime = (time: number): string => (time > 0 ? formatRelativeDate(new Date(time).toISOString()) : "");
