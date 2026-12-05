/**
 * `obs.sighting` (P3.1) — "I saw a thing" — and `obs.capture` (P3.4) — "I took a picture here".
 * The facts that feed memory.
 */

import { isNumber, isPose, isRecord, isText, type Pose } from './guards.ts';

export interface SightingPayload {
  label: string;
  /**
   * Other names for the same thing, Urdu and English. Required, even if empty: they are the whole
   * reason "chashma kahan hai?" finds a row labelled "glasses".
   */
  aliases: string[];
  /** 0 to 1. */
  confidence: number;
  /** Absent when the robot is somewhere nobody has labelled yet. */
  region_id?: string;
  pose: Pose;
  /** Announces a picture sent over the bulk channel. The image itself never rides in an envelope. */
  thumbnail_url?: string;
  /** The `obs.capture` this was seen in, when the robot's own detector named it in a kept keyframe. */
  capture_id?: string;
}

export function isSightingPayload(value: unknown): value is SightingPayload {
  return (
    isRecord(value) &&
    isText(value.label) &&
    Array.isArray(value.aliases) &&
    value.aliases.every(isText) &&
    isNumber(value.confidence) &&
    value.confidence >= 0 &&
    value.confidence <= 1 &&
    isPose(value.pose) &&
    (value.region_id === undefined || isText(value.region_id)) &&
    (value.thumbnail_url === undefined || isText(value.thumbnail_url)) &&
    (value.capture_id === undefined || isText(value.capture_id))
  );
}

/**
 * Bulk upload of a capture's picture (B0.7). The bytes never ride in an envelope:
 *
 * `PUT <brain origin>/v1/captures/<capture_id>` · `Content-Type: <image.mime>` ·
 * `Authorization: Bearer <the robot's own device token>` · body = exactly `image.bytes` bytes.
 *
 * The origin is the Brain's WebSocket origin with `ws`→`http`, `wss`→`https`. The robot uploads
 * only **after** the Brain's `sys.receipt` names the `obs.capture`, so the Brain always knows what
 * it is being sent. Answers: `201` stored · `200` already had it (idempotent) — on either the robot
 * deletes the file · `401` bad token · `404` not announced (retry after the receipt) · `409`
 * length or SHA-256 does not match the announcement · `413` over {@link CaptureUpload.MAX_BYTES}.
 */
export const CaptureUpload = {
  METHOD: 'PUT',
  PATH_PREFIX: '/v1/captures/',
  MAX_BYTES: 8 * 1024 * 1024,
} as const;

export const CAPTURE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type CaptureMime = (typeof CAPTURE_MIME_TYPES)[number];

export interface CaptureImage {
  bytes: number;
  mime: CaptureMime;
  /** Lowercase hex of the SHA-256 of the exact bytes uploaded. */
  sha256: string;
  width: number;
  height: number;
}

/**
 * `obs.capture` (P3.4, HEART_DECISIONS 46) — a kept keyframe, labelled or not; the Brain names
 * what is in it (BRAIN_DECISIONS 25). *When* is the envelope's `t_wall_ms`, stamped at the
 * shutter and kept through a wait in the outbox. The event queues; the picture waits on the
 * robot's disk under its own byte cap until the upload is confirmed.
 */
export interface CapturePayload {
  /** Minted by the robot (a ULID); also the upload path's last segment. */
  capture_id: string;
  pose: Pose;
  /** Absent when the robot is somewhere nobody has labelled yet. */
  region_id?: string;
  image: CaptureImage;
}

const SHA256_HEX = /^[0-9a-f]{64}$/;
const MIMES = new Set<unknown>(CAPTURE_MIME_TYPES);
const positiveInt = (v: unknown): boolean => Number.isInteger(v) && (v as number) > 0;

export function isCapturePayload(value: unknown): value is CapturePayload {
  if (!isRecord(value) || !isRecord(value.image)) return false;
  const image = value.image;
  return (
    isText(value.capture_id) &&
    isPose(value.pose) &&
    (value.region_id === undefined || isText(value.region_id)) &&
    positiveInt(image.bytes) &&
    (image.bytes as number) <= CaptureUpload.MAX_BYTES &&
    MIMES.has(image.mime) &&
    typeof image.sha256 === 'string' &&
    SHA256_HEX.test(image.sha256) &&
    positiveInt(image.width) &&
    positiveInt(image.height)
  );
}
