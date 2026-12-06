/**
 * Canonical Topic Registry and Payload Types.
 */

import { Kind } from '../constants/index.ts';
import { isFaultPayload } from './diag.ts';
import { isMapSnapshotPayload, isRegionConfirmPayload, isRegionPayload, isZonePayload } from './map.ts';
import { isBatteryPayload, isPosePayload } from './state.ts';
import { validateMCPNotification, validateMCPRequest, validateMCPResponse } from './mcp.ts';
import { isCapturePayload, isSightingPayload } from './obs.ts';
import {
  isReminder,
  isReminderDeletePayload,
  isReminderListPayload,
  isReminderSnoozePayload,
  isReminderView,
} from './reminder.ts';
import { isViewGrantPayload, isViewRequestPayload } from './view.ts';
import {
  isDockCommandPayload,
  isDockFeedbackPayload,
  isDockResultPayload,
  isPatrolFeedbackPayload,
  isPatrolResultPayload,
  isPatrolStartPayload,
  isPatrolStopPayload,
} from './dock.ts';
import { isAlertAckPayload, isAlertPayload } from './alert.ts';
import { isSchedFiredPayload, isSchedWindowPayload } from './sched.ts';
import { isApprovalPayload, isDesktopApprovalPayload, isErrorPayload, isKillSwitchPayload } from './sys.ts';

export const Topics = {
  // System Lifecycle & Authentication
  SYS_HELLO: 'sys.hello',
  SYS_WELCOME: 'sys.welcome',
  SYS_HEARTBEAT: 'sys.heartbeat',
  SYS_ERROR: 'sys.error',
  SYS_RECEIPT: 'sys.receipt',
  CAP_MANIFEST: 'cap.manifest',

  // Permission
  SYS_APPROVAL: 'sys.approval',
  SYS_KILLSWITCH: 'sys.killswitch',

  // Pairing a laptop daemon (G0.2)
  SYS_PAIR: 'sys.pair',
  SYS_PAIR_CONFIRM: 'sys.pair_confirm',
  SYS_DEVICES: 'sys.devices',
  SYS_PUSH_TOKEN: 'sys.push_token',
  SYS_AUDIT: 'sys.audit',
  SYS_DESKTOP_APPROVAL: 'sys.desktop_approval',

  // Voice Interaction
  VOICE_SPEAK: 'voice.speak',

  // Long-running Navigation
  NAV_GOTO: 'nav.goto',
  NAV_CANCEL: 'nav.cancel',
  NAV_FEEDBACK: 'nav.feedback',
  NAV_RESULT: 'nav.result',

  // Telemetry
  STATE_POSE: 'state.pose',
  STATE_BATTERY: 'state.battery',

  // Reminders
  SCHED_WINDOW: 'sched.window',
  SCHED_FIRED: 'sched.fired',

  // What the robot saw, and what went wrong
  OBS_SIGHTING: 'obs.sighting',
  OBS_CAPTURE: 'obs.capture',
  DIAG_FAULT: 'diag.fault',

  // Reminders from the app (S3.1) — Synapse ↔ Brain; the robot keeps seeing only sched.*
  REMINDER_LIST: 'reminder.list',
  REMINDER_UPSERT: 'reminder.upsert',
  REMINDER_DELETE: 'reminder.delete',
  REMINDER_SNOOZE: 'reminder.snooze',
  REMINDER_SNAPSHOT: 'reminder.snapshot',

  // Live camera view (SIM.H7) — the stream itself is outside the envelope
  VIEW_REQUEST: 'view.request',
  VIEW_GRANT: 'view.grant',

  // Docking and patrol (S4)
  DOCK_START: 'dock.start',
  DOCK_UNDOCK: 'dock.undock',
  DOCK_FEEDBACK: 'dock.feedback',
  DOCK_RESULT: 'dock.result',
  PATROL_START: 'patrol.start',
  PATROL_STOP: 'patrol.stop',
  PATROL_FEEDBACK: 'patrol.feedback',
  PATROL_RESULT: 'patrol.result',

  // Alerts (S4) — Brain ↔ Synapse
  ALERT_UPDATE: 'alert.update',
  ALERT_ACK: 'alert.ack',

  // Map, rooms and no-go zones
  MAP_SNAPSHOT: 'map.snapshot',
  REGION_UPSERT: 'region.upsert',
  REGION_CONFIRM: 'region.confirm',
  ZONE_UPSERT: 'zone.upsert',

  // MCP JSON-RPC messages carried inside protocol envelopes
  MCP_REQUEST: 'mcp.request',
  MCP_RESPONSE: 'mcp.response',
  MCP_NOTIFICATION: 'mcp.notification',
} as const;

export type TopicName = (typeof Topics)[keyof typeof Topics];

export * from './sys.ts';
export * from './voice.ts';
export * from './capability.ts';
export * from './nav.ts';
export * from './state.ts';
export * from './sched.ts';
export * from './obs.ts';
export * from './diag.ts';
export * from './map.ts';
export * from './mcp.ts';
export * from './reminder.ts';
export * from './view.ts';
export * from './dock.ts';
export * from './alert.ts';
export type { Polygon, Pose } from './guards.ts';
export { ID_PATTERN, isId } from './guards.ts';
export type * from './registry.ts';

/**
 * The kind each topic is sent as (ENVELOPE.md §10). EVT vs TELEM is decided here, once per topic,
 * and `Record` makes a new topic without a classification a compile error.
 */
export const TopicKind: Record<TopicName, Kind> = {
  'sys.hello': Kind.CMD,
  'sys.welcome': Kind.ACK,
  'sys.heartbeat': Kind.EVT,
  'sys.error': Kind.ERR,
  'sys.receipt': Kind.ACK,
  'cap.manifest': Kind.EVT,
  'sys.approval': Kind.CMD,
  'sys.killswitch': Kind.CMD,
  'sys.pair': Kind.CMD,
  'sys.pair_confirm': Kind.CMD,
  'sys.devices': Kind.EVT,
  'sys.push_token': Kind.CMD,
  'sys.audit': Kind.CMD,
  'sys.desktop_approval': Kind.CMD,
  'voice.speak': Kind.CMD,
  'nav.goto': Kind.CMD,
  'nav.cancel': Kind.CMD,
  'nav.feedback': Kind.EVT,
  'nav.result': Kind.EVT,
  'state.pose': Kind.TELEM,
  'state.battery': Kind.TELEM,
  'sched.window': Kind.CMD,
  'sched.fired': Kind.EVT,
  'obs.sighting': Kind.EVT,
  'obs.capture': Kind.EVT,
  'diag.fault': Kind.EVT,
  'reminder.list': Kind.CMD,
  'reminder.upsert': Kind.CMD,
  'reminder.delete': Kind.CMD,
  'reminder.snooze': Kind.CMD,
  'reminder.snapshot': Kind.EVT,
  'view.request': Kind.CMD,
  'view.grant': Kind.CMD,
  'dock.start': Kind.CMD,
  'dock.undock': Kind.CMD,
  'dock.feedback': Kind.EVT,
  'dock.result': Kind.EVT,
  'patrol.start': Kind.CMD,
  'patrol.stop': Kind.CMD,
  'patrol.feedback': Kind.EVT,
  'patrol.result': Kind.EVT,
  'alert.update': Kind.EVT,
  'alert.ack': Kind.CMD,
  // The current map replaces the last one outright, so a queued copy is only ever stale.
  'map.snapshot': Kind.TELEM,
  'region.upsert': Kind.CMD,
  'region.confirm': Kind.CMD,
  'zone.upsert': Kind.CMD,
  'mcp.request': Kind.CMD,
  'mcp.response': Kind.EVT,
  'mcp.notification': Kind.CMD,
};

export const TopicAllowedKinds: Record<TopicName, readonly Kind[]> = {
  'sys.hello': [Kind.CMD],
  'sys.welcome': [Kind.ACK],
  'sys.heartbeat': [Kind.EVT],
  'sys.error': [Kind.ERR],
  'sys.receipt': [Kind.ACK],
  // The manifest is published as EVT and is also queried/replied to by existing consumers.
  'cap.manifest': [Kind.EVT, Kind.QRY, Kind.RPY],
  'sys.approval': [Kind.CMD],
  'sys.killswitch': [Kind.CMD],
  'sys.pair': [Kind.CMD],
  'sys.pair_confirm': [Kind.CMD],
  'sys.devices': [Kind.EVT],
  'sys.push_token': [Kind.CMD],
  'sys.audit': [Kind.CMD],
  'sys.desktop_approval': [Kind.CMD],
  'voice.speak': [Kind.CMD],
  'nav.goto': [Kind.CMD],
  'nav.cancel': [Kind.CMD],
  'nav.feedback': [Kind.EVT],
  'nav.result': [Kind.EVT],
  'state.pose': [Kind.TELEM],
  'state.battery': [Kind.TELEM],
  'sched.window': [Kind.CMD],
  'sched.fired': [Kind.EVT],
  'obs.sighting': [Kind.EVT],
  'obs.capture': [Kind.EVT],
  'diag.fault': [Kind.EVT],
  'reminder.list': [Kind.CMD],
  'reminder.upsert': [Kind.CMD],
  'reminder.delete': [Kind.CMD],
  'reminder.snooze': [Kind.CMD],
  'reminder.snapshot': [Kind.EVT],
  'view.request': [Kind.CMD],
  'view.grant': [Kind.CMD],
  'dock.start': [Kind.CMD],
  'dock.undock': [Kind.CMD],
  'dock.feedback': [Kind.EVT],
  'dock.result': [Kind.EVT],
  'patrol.start': [Kind.CMD],
  'patrol.stop': [Kind.CMD],
  'patrol.feedback': [Kind.EVT],
  'patrol.result': [Kind.EVT],
  'alert.update': [Kind.EVT],
  'alert.ack': [Kind.CMD],
  'map.snapshot': [Kind.TELEM],
  'region.upsert': [Kind.CMD],
  'region.confirm': [Kind.CMD],
  'zone.upsert': [Kind.CMD],
  'mcp.request': [Kind.CMD],
  'mcp.response': [Kind.EVT],
  'mcp.notification': [Kind.CMD, Kind.EVT],
};

/**
 * Runtime payload checks, run by the codec on every inbound envelope whose topic is listed here
 * (ENVELOPE.md §9: "validate every inbound message at the boundary"). An ACK is exempt — it
 * answers on the command's topic but carries an `AckPayload`.
 *
 * The topics from before P3/P4/P5 are not listed yet: their handlers check the payload
 * themselves, and moving that into the codec would turn a correlated rejection into a parse error.
 */
export const PayloadGuards: Partial<Record<TopicName, (payload: unknown) => boolean>> = {
  'sys.error': isErrorPayload,
  'sys.approval': isApprovalPayload,
  'sys.killswitch': isKillSwitchPayload,
  'sched.window': isSchedWindowPayload,
  'sched.fired': isSchedFiredPayload,
  'obs.sighting': isSightingPayload,
  'obs.capture': isCapturePayload,
  'diag.fault': isFaultPayload,
  'sys.desktop_approval': isDesktopApprovalPayload,
  'reminder.list': isReminderListPayload,
  'reminder.upsert': isReminder,
  'reminder.delete': isReminderDeletePayload,
  'reminder.snooze': isReminderSnoozePayload,
  'reminder.snapshot': isReminderView,
  'view.request': isViewRequestPayload,
  'view.grant': isViewGrantPayload,
  'dock.start': isDockCommandPayload,
  'dock.undock': isDockCommandPayload,
  'dock.feedback': isDockFeedbackPayload,
  'dock.result': isDockResultPayload,
  'patrol.start': isPatrolStartPayload,
  'patrol.stop': isPatrolStopPayload,
  'patrol.feedback': isPatrolFeedbackPayload,
  'patrol.result': isPatrolResultPayload,
  'alert.update': isAlertPayload,
  'alert.ack': isAlertAckPayload,
  'map.snapshot': isMapSnapshotPayload,
  'state.pose': isPosePayload,
  'state.battery': isBatteryPayload,
  'region.upsert': isRegionPayload,
  'region.confirm': isRegionConfirmPayload,
  'zone.upsert': isZonePayload,
  'mcp.request': validateMCPRequest,
  'mcp.response': validateMCPResponse,
  'mcp.notification': validateMCPNotification,
};

/**
 * EVT topics that never wait in an outbox. Heartbeats, the manifest and the paired-device list are
 * re-sent on a timer or on every connect, progress is superseded within a second and then by the
 * result, and an MCP reply answers a request that has long since timed out — a stored copy of any
 * of them is only ever stale. `conformance/outbox.json` holds the
 * same rule for the Rust gateway.
 */
const NEVER_QUEUED: ReadonlySet<string> = new Set<TopicName>([
  'sys.heartbeat',
  'cap.manifest',
  'sys.devices',
  'nav.feedback',
  'dock.feedback',
  'patrol.feedback',
  // Brain → app snapshots: the newest is re-sent on every app connect (unacknowledged alerts too).
  'reminder.snapshot',
  'alert.update',
  'mcp.response',
  'mcp.notification',
]);

/**
 * Whether a message waits in the durable outbox when the link is down (ENVELOPE.md §5). Events
 * are facts and wait; telemetry is dropped; commands are not queued.
 */
export function queuesInOutbox(kind: Kind, topic: string): boolean {
  return kind === Kind.EVT && !NEVER_QUEUED.has(topic);
}

/**
 * Coverage guard (P0.3). Registering a topic above without giving it a payload in
 * `./registry.ts` fails the build here rather than silently leaving that topic unbound.
 */
type AssertEveryTopicHasAPayload = TopicName extends keyof import('./registry.ts').TopicPayloadMap
  ? true
  : ['topic missing from TopicPayloadMap', Exclude<TopicName, keyof import('./registry.ts').TopicPayloadMap>];
const _topicCoverage: AssertEveryTopicHasAPayload = true;
void _topicCoverage;
