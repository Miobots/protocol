import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  HeartCapabilities,
  Kind,
  SequenceCounter,
  TopicKind,
  Topics,
  decode,
  encode,
  isCapturePayload,
  isDevicesPayload,
  isLiveView,
  isReminder,
  isReminderRule,
  isReminderView,
  liveViewUrl,
  newEnvelope,
  parse,
  queuesInOutbox,
} from '../src/index.ts';

/**
 * The Synapse ↔ Brain topics have no invalid vectors in `conformance/`: the Rust gateway never
 * receives them and accepts unknown topics by kind, so a vector there would only fail on the side
 * that has no reason to check. Their rejections are pinned here instead, through the same codec.
 */
function rejects(kind: Kind, topic: string, payload: unknown): void {
  const env: Record<string, unknown> = {
    msg_id: '01J6G7M8N9P0Q1R2S3T4U5X001',
    corr_id: '01J6G7M8N9P0Q1R2S3T4U5X001',
    t_mono_ns: '1',
    t_wall_ms: 1796450400000,
    kind,
    topic,
    seq: 1,
    payload,
  };
  if (kind === Kind.CMD) env.idem_key = 'k';
  const result = parse(JSON.stringify(env));
  assert.equal(result.success, false, `${topic} accepted ${JSON.stringify(payload)}`);
  if (!result.success) assert.equal(result.error.field, 'payload');
}

const TICKET = 'q3Vb8xN2kLp0RtY7wZ4cHs1mJd6fGe9A';

describe('reminders from the app (S3.1)', () => {
  it('accept the four rule shapes and refuse anything the Brain would have to guess at', () => {
    assert.ok(isReminderRule({ freq: 'once', date: '2026-12-05', time: '18:30' }));
    assert.ok(isReminderRule({ freq: 'daily', time: '09:00' }));
    assert.ok(isReminderRule({ freq: 'weekdays', time: '07:15' }));
    assert.ok(isReminderRule({ freq: 'weekly', time: '21:00', days: ['mon', 'thu'] }));
    for (const rule of [
      { freq: 'daily', time: '9:00' },
      { freq: 'daily', time: '24:00' },
      { freq: 'once', time: '09:00' },
      { freq: 'once', date: '05-12-2026', time: '09:00' },
      { freq: 'weekly', time: '09:00', days: [] },
      { freq: 'weekly', time: '09:00', days: ['mon', 'mon'] },
      { freq: 'weekly', time: '09:00', days: [1] },
      { freq: 'hourly', time: '09:00' },
    ]) {
      assert.equal(isReminderRule(rule), false, JSON.stringify(rule));
    }
  });

  it('refuse malformed commands at the codec', () => {
    const rule = { freq: 'daily', time: '09:00' };
    rejects(Kind.CMD, Topics.REMINDER_UPSERT, { text: 'medicine', rule, tz: 'Asia/Karachi' });
    rejects(Kind.CMD, Topics.REMINDER_UPSERT, { reminder_id: 'r1', text: 'medicine', rule, tz: '' });
    rejects(Kind.CMD, Topics.REMINDER_DELETE, {});
    rejects(Kind.CMD, Topics.REMINDER_SNOOZE, { occurrence_id: 'o1', minutes: 0 });
    rejects(Kind.CMD, Topics.REMINDER_SNOOZE, { occurrence_id: 'o1', minutes: 2.5 });
    rejects(Kind.EVT, Topics.REMINDER_SNAPSHOT, { reminders: [] });
  });

  it('take ids that are safe as keys and path segments, and text the robot can say', () => {
    const reminder = { reminder_id: 'rem-1a2b3c4d', text: 'medicine', rule: { freq: 'daily', time: '09:00' }, tz: 'Asia/Karachi' };
    assert.ok(isReminder(reminder));
    assert.ok(isReminder({ ...reminder, reminder_id: 'x'.repeat(64) }));
    assert.ok(isReminder({ ...reminder, text: `  ${'a'.repeat(200)}  ` }), 'trimmed before counting');
    for (const id of ['a/b', '', 'x'.repeat(65), 'x y', 'r1@1796450400000', 42]) {
      rejects(Kind.CMD, Topics.REMINDER_UPSERT, { ...reminder, reminder_id: id });
      rejects(Kind.CMD, Topics.REMINDER_DELETE, { reminder_id: id });
    }
    for (const text of ['', '   ', '\n\t', 'a'.repeat(201), 7]) {
      rejects(Kind.CMD, Topics.REMINDER_UPSERT, { ...reminder, text });
    }
    rejects(Kind.EVT, Topics.REMINDER_SNAPSHOT, { reminders: [{ ...reminder, reminder_id: 'a/b' }], firings: [] });
  });

  it('carry the view on the ACK, and never queue the snapshot', () => {
    const view = {
      reminders: [{ reminder_id: 'r1', text: 'medicine', rule: { freq: 'daily', time: '09:00' }, tz: 'Asia/Karachi', next_due_ms: 1 }],
      firings: [{ occurrence_id: 'o1', reminder_id: 'r1', text: 'medicine', fired_at_ms: 1 }],
    };
    assert.ok(isReminderView(view));
    assert.equal(isReminderView({ ...view, firings: [{ occurrence_id: 'o1' }] }), false);
    assert.equal(queuesInOutbox(Kind.EVT, Topics.REMINDER_SNAPSHOT), false);
  });
});

describe('live view (SIM.H7)', () => {
  it('builds the URL the app opens, with the ticket in the query', () => {
    const view = { url: 'http://192.168.1.20:8081/view', ticket: TICKET, expires_at: 1 };
    assert.ok(isLiveView(view));
    assert.equal(liveViewUrl(view), `http://192.168.1.20:8081/view?ticket=${TICKET}`);
    assert.equal(isLiveView({ ...view, url: 'http://192.168.1.20:8081/view?ticket=x' }), false);
    assert.equal(isLiveView({ ...view, ticket: 'short' }), false);
    assert.equal(HeartCapabilities.CAMERA_VIEW, 'camera-view');
  });
});

describe('alerts (S4)', () => {
  it('refuse an alert without a code, a severity or a count', () => {
    const alert = { alert_id: 'a1', severity: 'critical', code: 'TIP_OVER', text: 'tipped', at_ms: 1, count: 1, dedupe_key: 'TIP_OVER' };
    const wire = encode(newEnvelope({ kind: Kind.EVT, topic: Topics.ALERT_UPDATE, payload: alert as never, seq: new SequenceCounter() }));
    assert.deepEqual(decode(wire).payload, alert);
    rejects(Kind.EVT, Topics.ALERT_UPDATE, { ...alert, severity: 'error' });
    rejects(Kind.EVT, Topics.ALERT_UPDATE, { ...alert, code: 'tipped over' });
    rejects(Kind.EVT, Topics.ALERT_UPDATE, { ...alert, count: 0 });
    rejects(Kind.CMD, Topics.ALERT_ACK, {});
    assert.equal(queuesInOutbox(Kind.EVT, Topics.ALERT_UPDATE), false);
  });
});

describe('docking and patrol (S4)', () => {
  it('queue results and drop progress', () => {
    assert.equal(queuesInOutbox(Kind.EVT, Topics.DOCK_RESULT), true);
    assert.equal(queuesInOutbox(Kind.EVT, Topics.PATROL_RESULT), true);
    assert.equal(queuesInOutbox(Kind.EVT, Topics.DOCK_FEEDBACK), false);
    assert.equal(queuesInOutbox(Kind.EVT, Topics.PATROL_FEEDBACK), false);
    assert.equal(queuesInOutbox(Kind.EVT, Topics.OBS_CAPTURE), true);
  });

  it('take a capture id of up to 64 URL-safe characters and nothing else', () => {
    const image = { bytes: 1, mime: 'image/jpeg', sha256: 'a'.repeat(64), width: 1, height: 1 };
    const capture = { capture_id: 'x'.repeat(64), pose: [0, 0, 0], image };
    assert.ok(isCapturePayload(capture));
    for (const capture_id of ['a/b', '', 'x'.repeat(65), 'x y', '../x']) {
      assert.equal(isCapturePayload({ ...capture, capture_id }), false, capture_id);
    }
  });

  it('refuse a waypoint that is both a region and a pose', () => {
    rejects(Kind.CMD, Topics.PATROL_START, { patrol_id: 'p', waypoints: [{ region: 'kitchen', pose: [0, 0, 0] }] });
    rejects(Kind.CMD, Topics.PATROL_START, { patrol_id: 'p', waypoints: [{ region: 'kitchen' }], laps: 0 });
  });

  it('are bound to their payloads at compile time', () => {
    const seq = new SequenceCounter();
    newEnvelope({ kind: Kind.CMD, topic: Topics.PATROL_STOP, payload: { patrol_id: 'p' }, seq });
    // @ts-expect-error — a patrol is a route of waypoints, not a single region
    newEnvelope({ kind: Kind.CMD, topic: Topics.PATROL_START, payload: { patrol_id: 'p', region: 'kitchen' }, seq });
    // @ts-expect-error — a capture announces the picture's metadata, never its bytes
    newEnvelope({ kind: Kind.EVT, topic: Topics.OBS_CAPTURE, payload: { capture_id: 'c', pose: [0, 0, 0], jpeg: '...' }, seq });
  });
});

describe('desktop approval switch', () => {
  it('is a command from the app, and its state rides on sys.devices', () => {
    assert.equal(TopicKind[Topics.SYS_DESKTOP_APPROVAL], Kind.CMD);
    rejects(Kind.CMD, Topics.SYS_DESKTOP_APPROVAL, { device_id: 'stb-laptop', enabled: 'yes' });
    rejects(Kind.CMD, Topics.SYS_DESKTOP_APPROVAL, { enabled: true });
    const device = { device_id: 'stb-laptop', name: 'stb-laptop', paired_at: '2026-11-18T03:38:05Z', online: true };
    assert.ok(isDevicesPayload({ devices: [{ ...device, desktop_approval: true }] }));
    assert.ok(isDevicesPayload({ devices: [device] }));
    assert.equal(isDevicesPayload({ devices: [{ ...device, desktop_approval: 'on' }] }), false);
  });
});
