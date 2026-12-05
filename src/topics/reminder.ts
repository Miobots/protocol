/**
 * Reminders from the app (S3.1). Synapse → Brain only. The rule lives here and in the Brain; the
 * robot still sees only `sched.window` occurrences (BRAIN_SPEC R7), so nothing in this file ever
 * reaches the Heart.
 */

import { isId, isNumber, isRecord, isText } from './guards.ts';

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** Local wall-clock time in the reminder's `tz`, 24 h: `"09:00"`, `"21:30"`. */
export const LOCAL_TIME_PATTERN = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
/** A local calendar date, `"2026-12-05"`. */
export const LOCAL_DATE_PATTERN = /^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;

/**
 * When a reminder recurs. Times are local to the reminder's `tz`, so "09:00 daily" stays 09:00
 * across a daylight-saving change — the Brain does that arithmetic, never the robot.
 */
export type ReminderRule =
  | { freq: 'once'; date: string; time: string }
  | { freq: 'daily'; time: string }
  /** Monday to Friday. */
  | { freq: 'weekdays'; time: string }
  | { freq: 'weekly'; time: string; days: Weekday[] };

export interface Reminder {
  /**
   * Minted by whoever creates the reminder — the app mints a ULID — so a create that is retried,
   * or sent again after the app was offline, is the same reminder rather than a second one.
   * {@link ID_PATTERN}: no `@`, because an occurrence id is `<reminder_id>@<due ms>`.
   */
  reminder_id: string;
  /** What the robot says. 1 to {@link REMINDER_TEXT_MAX} characters once trimmed; never only whitespace. */
  text: string;
  rule: ReminderRule;
  /** IANA zone, `"Asia/Karachi"`. The Brain refuses a zone it does not know (`reason: "unknown_tz"`). */
  tz: string;
}

/** A reminder as the Brain shows it: the stored rule plus what the Brain worked out from it. */
export interface ReminderEntry extends Reminder {
  /** Unix epoch ms of the next occurrence, snoozes included. Absent when none is left. */
  next_due_ms?: number;
}

/**
 * "The robot announced it." Built from `sched.fired`; `text` is copied so a firing still reads
 * right after its reminder is deleted — a firing is a fact and is never erased (R7).
 */
export interface ReminderFiring {
  occurrence_id: string;
  reminder_id: string;
  text: string;
  /** The `sched.fired` envelope's `t_wall_ms`: when the robot spoke, not when the Brain heard. */
  fired_at_ms: number;
}

/** What the app renders: every reminder, and the recent firings, newest first. Brain caps both. */
export interface ReminderView {
  reminders: ReminderEntry[];
  firings: ReminderFiring[];
}

/** `reminder.list` — Synapse → Brain. The ACK carries `reminders` (a {@link ReminderView}). */
export type ReminderListPayload = Record<string, never>;

/** `reminder.upsert` — create, or replace an existing reminder whole. The ACK carries `reminders`. */
export type ReminderUpsertPayload = Reminder;

/** `reminder.delete` — future occurrences go; past firings stay. The ACK carries `reminders`. */
export interface ReminderDeletePayload {
  reminder_id: string;
}

/** `reminder.snooze` — announce this occurrence again `minutes` from now. The ACK carries `reminders`. */
export interface ReminderSnoozePayload {
  occurrence_id: string;
  /** Whole minutes, 1 to 1440. */
  minutes: number;
}

/**
 * `reminder.snapshot` — Brain → Synapse, the whole {@link ReminderView}. Sent when an app
 * connects, after any change (from the app or from a voice tool) and after each firing. Each one
 * replaces the last, so it never queues.
 */
export type ReminderSnapshotPayload = ReminderView;

/** The longest reminder `text`, in UTF-16 code units (`String.length`) after `trim()`. */
export const REMINDER_TEXT_MAX = 200;

const WEEKDAY_SET = new Set<unknown>(WEEKDAYS);

export function isReminderText(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const length = value.trim().length;
  return length >= 1 && length <= REMINDER_TEXT_MAX;
}

function isTime(value: unknown): boolean {
  return typeof value === 'string' && LOCAL_TIME_PATTERN.test(value);
}

export function isReminderRule(value: unknown): value is ReminderRule {
  if (!isRecord(value) || !isTime(value.time)) return false;
  switch (value.freq) {
    case 'once':
      return typeof value.date === 'string' && LOCAL_DATE_PATTERN.test(value.date);
    case 'daily':
    case 'weekdays':
      return true;
    case 'weekly':
      return (
        Array.isArray(value.days) &&
        value.days.length > 0 &&
        value.days.every((d) => WEEKDAY_SET.has(d)) &&
        new Set(value.days).size === value.days.length
      );
    default:
      return false;
  }
}

export function isReminder(value: unknown): value is Reminder {
  return (
    isRecord(value) &&
    isId(value.reminder_id) &&
    isReminderText(value.text) &&
    isReminderRule(value.rule) &&
    isText(value.tz)
  );
}

export function isReminderView(value: unknown): value is ReminderView {
  return (
    isRecord(value) &&
    Array.isArray(value.reminders) &&
    value.reminders.every(
      (r: unknown) => isReminder(r) && ((r as ReminderEntry).next_due_ms === undefined || isNumber((r as ReminderEntry).next_due_ms))
    ) &&
    Array.isArray(value.firings) &&
    value.firings.every(
      (f: unknown) =>
        isRecord(f) && isText(f.occurrence_id) && isText(f.reminder_id) && isText(f.text) && isNumber(f.fired_at_ms)
    )
  );
}

export function isReminderListPayload(value: unknown): value is ReminderListPayload {
  return isRecord(value);
}

export function isReminderDeletePayload(value: unknown): value is ReminderDeletePayload {
  return isRecord(value) && isId(value.reminder_id);
}

export function isReminderSnoozePayload(value: unknown): value is ReminderSnoozePayload {
  return (
    isRecord(value) &&
    isText(value.occurrence_id) &&
    Number.isInteger(value.minutes) &&
    (value.minutes as number) >= 1 &&
    (value.minutes as number) <= 1440
  );
}
