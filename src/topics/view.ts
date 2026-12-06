/**
 * Live camera view (SIM.H7, UC-5). The pictures never ride in an envelope (ENVELOPE.md §1): the
 * app pulls MJPEG straight from the robot over the LAN. What the envelopes carry is the permission —
 * a short-lived ticket the Brain mints and the Heart checks, because the token, not the network
 * path, is the security boundary.
 *
 * ```
 * Synapse → Brain  CMD view.request   {}
 * Brain   → Heart  CMD view.grant     { ticket, app_id, expires_at }
 * Heart   → Brain  ACK view.grant     { accepted, stream_url }
 * Brain   → Synapse ACK view.request  { accepted, view: { url, ticket, expires_at } }
 * Synapse → Heart  GET <url>?ticket=<ticket>   (multipart/x-mixed-replace MJPEG)
 * ```
 *
 * WebRTC (B8.4) reuses the same `view.grant` ticket to authorise its signalling; only what the
 * Heart's ACK points at changes.
 *
 * **What the ticket does not protect, in v1.** The stream is plain `http` on the LAN and the ticket
 * rides in its query, so anyone sniffing the same Wi-Fi can read the ticket and open the stream for
 * the rest of its 10-minute life (a new stream replaces the old one, so the app would notice, but
 * only then). LAN-only, v1, accepted for the demo; the fix is WebRTC (B8.4, encrypted by DTLS) or
 * an `https` stream, not a longer ticket.
 */

import { isNumber, isRecord, isText } from './guards.ts';

export const LiveViewDefaults = {
  /** The query parameter the app puts the ticket in. A query, not a header: an MJPEG `<img>` cannot set headers. */
  TICKET_PARAM: 'ticket',
  /** How long a ticket lasts, as the Brain mints it. The Heart obeys `expires_at`, not this. */
  TICKET_TTL_MS: 10 * 60 * 1000,
  /** A ticket is at least this many characters of base64url — 192 bits of randomness. */
  MIN_TICKET_CHARS: 32,
} as const;

/** `view.request` — Synapse → Brain: "let me see what the robot sees". Who asks is the connection's token. */
export type ViewRequestPayload = Record<string, never>;

/**
 * `view.grant` — Brain → Heart. The Heart serves a stream to whoever presents `ticket` until
 * `expires_at`, then closes it. A ticket may re-open its stream after a Wi-Fi blip, but holds at
 * most one stream at a time — a new one replaces the old. A wrong or expired ticket gets
 * `401` and no picture. The Heart logs `app_id`, never the ticket.
 */
export interface ViewGrantPayload {
  /** Random, base64url, at least {@link LiveViewDefaults.MIN_TICKET_CHARS} characters. */
  ticket: string;
  /** The app's device id — whose token asked. */
  app_id: string;
  /** Unix epoch ms. */
  expires_at: number;
}

/** What the Brain's ACK to `view.request` carries as `view`. */
export interface LiveView {
  /** From the Heart's ACK, unchanged: `http://192.168.1.20:8081/view`. LAN only in v1. */
  url: string;
  ticket: string;
  expires_at: number;
}

const BASE64URL = /^[A-Za-z0-9_-]+$/;

function isTicket(value: unknown): value is string {
  return typeof value === 'string' && value.length >= LiveViewDefaults.MIN_TICKET_CHARS && BASE64URL.test(value);
}

/** An `http(s)` URL with no query or fragment — the Heart's ACK carries it as `stream_url`. */
export function isStreamUrl(value: unknown): value is string {
  return typeof value === 'string' && /^https?:\/\/[^\s?#]+$/.test(value);
}

export function isViewRequestPayload(value: unknown): value is ViewRequestPayload {
  return isRecord(value);
}

export function isViewGrantPayload(value: unknown): value is ViewGrantPayload {
  return isRecord(value) && isTicket(value.ticket) && isText(value.app_id) && isNumber(value.expires_at);
}

export function isLiveView(value: unknown): value is LiveView {
  return isRecord(value) && isStreamUrl(value.url) && isTicket(value.ticket) && isNumber(value.expires_at);
}

/** The URL the app opens. One function, so no consumer hand-builds the query. */
export function liveViewUrl(view: LiveView): string {
  return `${view.url}?${LiveViewDefaults.TICKET_PARAM}=${encodeURIComponent(view.ticket)}`;
}
