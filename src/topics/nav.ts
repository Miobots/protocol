/** Payloads for the long-running navigation lifecycle. */

import { isNumber, isRecord, isText } from './guards.ts';

/**
 * `nav.goto` — Brain → Heart. A refusal's `reason`, as the Heart sends it: `expired`,
 * `invalid_navigation_payload`, `unknown_region` (with `details.region`), `active_fault` (with
 * `details.code`), `navigation_unavailable` (also when Nav2 never answers), `battery_critical`,
 * `docking` (a dock run has the wheels), `docked` (on the contacts: `dock.undock` first),
 * `navigation_goal_active`, `patrol_active`, `navigation_rejected` (Nav2 refused the goal).
 * Free text in the guard: a new code is not a breaking change.
 */
export interface NavGotoPayload {
  /** Provide either a named region or map coordinates (`x` and `y`). */
  region?: string;
  x?: number;
  y?: number;
  yaw?: number;
  goal_id: string;
}

export function isNavGotoPayload(value: unknown): value is NavGotoPayload {
  if (!isRecord(value) || !isText(value.goal_id)) return false;
  const region = isText(value.region);
  const coordinates = isNumber(value.x) && isNumber(value.y);
  return (region || coordinates) && (value.yaw === undefined || isNumber(value.yaw));
}

/** `nav.cancel` — Brain → Heart. Refused with `goal_not_found` when that goal is not running. */
export interface NavCancelPayload {
  goal_id: string;
}

export interface NavFeedbackPayload {
  distance_remaining_m: number;
  estimated_time_remaining_s: number;
}

export interface NavResultPayload {
  success: boolean;
  total_time_s: number;
  final_pose: {
    x: number;
    y: number;
    yaw: number;
  };
  /** On failure: `cancelled`, `aborted`, or `low_battery` when the robot cancelled it to go and charge. */
  reason?: string;
}
