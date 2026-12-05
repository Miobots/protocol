/**
 * Docking and patrol (S4: H6.1, H6.3, SIM.H9, H9.1; UC-2). Same shape as `nav.*`: the ACK says
 * accepted or refused, progress follows as `*.feedback` (never queued) and the end as `*.result`
 * (queued), all on the command's `corr_id`.
 *
 * **The robot docks on its own authority** (UC-2, BRAIN_SPEC R10): when its battery crosses its own
 * threshold it docks without asking, and reports that run with `trigger: "low_battery"` on a fresh
 * `corr_id`. Any goal or patrol it gives up for that ends with `reason: "low_battery"`.
 */

import { isPose, isRecord, isText, type Pose } from './guards.ts';

/** `dock.start` — Brain → Heart: go and dock now. */
export type DockStartPayload = Record<string, never>;
/** `dock.undock` — Brain → Heart: leave the dock. */
export type DockUndockPayload = Record<string, never>;

export type DockAction = 'dock' | 'undock';
export type DockTrigger = 'command' | 'low_battery';

/**
 * Where a run is: driving to the staging pose, the precision approach, a retry from another angle,
 * or backing off the contacts.
 */
export type DockPhase = 'navigating' | 'approaching' | 'retrying' | 'undocking';

/** `dock.feedback` — Heart → Brain, progress. Superseded by the next one and then by `dock.result`. */
export interface DockFeedbackPayload {
  action: DockAction;
  trigger: DockTrigger;
  phase: DockPhase;
  /** Approach attempts so far, from 1. */
  attempt: number;
}

/**
 * `dock.result` — Heart → Brain, terminal. A dock succeeds only once charging current is seen.
 * On failure the robot has already said so aloud (UC-2: never stall silently) and, where it has
 * one, names the `obs.capture` of where it stopped.
 */
export interface DockResultPayload {
  action: DockAction;
  trigger: DockTrigger;
  success: boolean;
  attempts: number;
  /** A code on failure: `DOCK_NOT_FOUND`, `DOCK_BLOCKED`, `NO_CHARGE_CURRENT`, `CANCELLED`. */
  reason?: string;
  /** Where it ended. */
  pose?: Pose;
  capture_id?: string;
}

/** A patrol stop: a named region (the robot goes to its centre) or an exact pose. */
export type PatrolWaypoint = { region: string } | { pose: Pose };

/**
 * `patrol.start` — Brain → Heart. The Brain owns the schedule and sends this when a patrol is due;
 * the robot only walks the route. A second start replaces a running patrol.
 */
export interface PatrolStartPayload {
  patrol_id: string;
  waypoints: PatrolWaypoint[];
  /** Times round the route, 1 when absent. */
  laps?: number;
}

/** `patrol.stop` — Brain → Heart. Ends with a `patrol.result`, `reason: "stopped"`. */
export interface PatrolStopPayload {
  patrol_id: string;
}

/** `patrol.feedback` — Heart → Brain, on reaching each waypoint. */
export interface PatrolFeedbackPayload {
  patrol_id: string;
  /** From 1. */
  lap: number;
  /** Index into `waypoints` of the one just reached. */
  waypoint_index: number;
}

/** `patrol.result` — Heart → Brain, terminal. */
export interface PatrolResultPayload {
  patrol_id: string;
  /** Every lap of every waypoint was reached. */
  success: boolean;
  laps_done: number;
  waypoints_reached: number;
  /** A code when it did not finish: `stopped`, `low_battery`, `blocked`, `fault`. */
  reason?: string;
}

const count = (v: unknown): boolean => Number.isInteger(v) && (v as number) >= 0;
const positive = (v: unknown): boolean => Number.isInteger(v) && (v as number) >= 1;
const ACTIONS = new Set<unknown>(['dock', 'undock']);
const TRIGGERS = new Set<unknown>(['command', 'low_battery']);
const PHASES = new Set<unknown>(['navigating', 'approaching', 'retrying', 'undocking']);

export function isDockCommandPayload(value: unknown): value is DockStartPayload {
  return isRecord(value);
}

export function isDockFeedbackPayload(value: unknown): value is DockFeedbackPayload {
  return (
    isRecord(value) &&
    ACTIONS.has(value.action) &&
    TRIGGERS.has(value.trigger) &&
    PHASES.has(value.phase) &&
    positive(value.attempt)
  );
}

export function isDockResultPayload(value: unknown): value is DockResultPayload {
  return (
    isRecord(value) &&
    ACTIONS.has(value.action) &&
    TRIGGERS.has(value.trigger) &&
    typeof value.success === 'boolean' &&
    count(value.attempts) &&
    (value.reason === undefined || isText(value.reason)) &&
    (value.pose === undefined || isPose(value.pose)) &&
    (value.capture_id === undefined || isText(value.capture_id))
  );
}

function isWaypoint(value: unknown): value is PatrolWaypoint {
  if (!isRecord(value)) return false;
  const keys = Object.keys(value);
  return keys.length === 1 && (isText(value.region) || isPose(value.pose));
}

export function isPatrolStartPayload(value: unknown): value is PatrolStartPayload {
  return (
    isRecord(value) &&
    isText(value.patrol_id) &&
    Array.isArray(value.waypoints) &&
    value.waypoints.length > 0 &&
    value.waypoints.every(isWaypoint) &&
    (value.laps === undefined || positive(value.laps))
  );
}

export function isPatrolStopPayload(value: unknown): value is PatrolStopPayload {
  return isRecord(value) && isText(value.patrol_id);
}

export function isPatrolFeedbackPayload(value: unknown): value is PatrolFeedbackPayload {
  return isRecord(value) && isText(value.patrol_id) && positive(value.lap) && count(value.waypoint_index);
}

export function isPatrolResultPayload(value: unknown): value is PatrolResultPayload {
  return (
    isRecord(value) &&
    isText(value.patrol_id) &&
    typeof value.success === 'boolean' &&
    count(value.laps_done) &&
    count(value.waypoints_reached) &&
    (value.reason === undefined || isText(value.reason))
  );
}
