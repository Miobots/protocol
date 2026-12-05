/**
 * Alerts (B8.3, S4.1, S4.2; BRAIN_SPEC R8; UC-8, UC-9). The robot reports raw facts — `diag.fault`,
 * `dock.result`, `state.battery`, a missed `sched.window` occurrence — and the Brain decides what a
 * human sees. Brain → Synapse only; the robot never sends or receives an alert.
 */

import { isNumber, isRecord, isText } from './guards.ts';

export const AlertSeverity = {
  INFO: 'info',
  WARNING: 'warning',
  CRITICAL: 'critical',
} as const;

export type AlertSeverity = (typeof AlertSeverity)[keyof typeof AlertSeverity];

/**
 * The codes S4 needs. Any `UPPER_SNAKE` code is accepted — a fault the Brain has no special case
 * for is raised under its own `diag.fault` code — so the app renders an unknown one by `text`.
 */
export const AlertCodes = {
  TIP_OVER: 'TIP_OVER',
  LOW_BATTERY: 'LOW_BATTERY',
  DOCK_FAILED: 'DOCK_FAILED',
  REMINDER_MISSED: 'REMINDER_MISSED',
} as const;

/**
 * `alert.update` — Brain → Synapse, the **current state of one alert**; it replaces any earlier
 * copy with the same `alert_id`. A repeat inside the Brain's window raises `count` on the same
 * alert rather than a new one (R8), and an acknowledgement from any app is sent to every app as
 * `acked_at_ms`. Every alert not yet acknowledged is sent again when an app connects, so this
 * never queues.
 */
export interface AlertPayload {
  alert_id: string;
  severity: AlertSeverity;
  code: string;
  /** The sentence the app shows, in the Brain's chosen language. */
  text: string;
  /** Unix epoch ms of the newest underlying event — the robot's time, not the Brain's. */
  at_ms: number;
  /** How many times it happened inside the dedupe window, from 1. */
  count: number;
  /** What repeats are grouped by, e.g. `"LOW_BATTERY"` or `"fault:ENCODER_LEFT_NO_DATA"`. */
  dedupe_key: string;
  /** A picture of the moment, when there is one (e.g. where a failed dock stopped). */
  capture_id?: string;
  /** Unix epoch ms; present once a human acknowledged it. */
  acked_at_ms?: number;
}

/** `alert.ack` — Synapse → Brain: "I've seen it". Who acknowledged is the connection's token. */
export interface AlertAckPayload {
  alert_id: string;
}

const CODE = /^[A-Z][A-Z0-9_]*$/;
const SEVERITIES = new Set<unknown>(Object.values(AlertSeverity));

export function isAlertPayload(value: unknown): value is AlertPayload {
  return (
    isRecord(value) &&
    isText(value.alert_id) &&
    SEVERITIES.has(value.severity) &&
    typeof value.code === 'string' &&
    CODE.test(value.code) &&
    isText(value.text) &&
    isNumber(value.at_ms) &&
    Number.isInteger(value.count) &&
    (value.count as number) >= 1 &&
    isText(value.dedupe_key) &&
    (value.capture_id === undefined || isText(value.capture_id)) &&
    (value.acked_at_ms === undefined || isNumber(value.acked_at_ms))
  );
}

export function isAlertAckPayload(value: unknown): value is AlertAckPayload {
  return isRecord(value) && isText(value.alert_id);
}
