# Conformance Vectors

Canonical protocol envelope test vectors for cross-language parity between TypeScript and Rust.
Adding a field, changing a type, or tightening validation means adding a vector.

`teleop.json` holds the teleop frame vectors ([TELEOP.md](../../../03%20Engineering/Protocol/TELEOP.md)). They are frames, not envelopes, and the same rule applies.

`outbox.json` says which messages wait in a durable outbox when the link is down ([ENVELOPE.md](../../../03%20Engineering/Protocol/ENVELOPE.md) §5): every `EVT` except the ones re-sent anyway, and nothing else. `queuesInOutbox` and the Rust gateway both test against it, and the TypeScript test fails if a new `EVT` topic has no case — so every new event has to decide whether it waits.

Topics that only pass between Synapse and the Brain (`reminder.*`, `view.request`, `alert.*`, `sys.desktop_approval`) have valid vectors here but no invalid ones. The Rust gateway never receives them and accepts an unknown topic by kind, so an invalid vector would fail only on the side with no reason to check; their rejections are tested in `tests/contracts.test.ts`. Every topic the Heart sends or receives has both — `dock.*` and `patrol.*` included, though apps send and receive them too, through the Brain.

**Whole numbers:** an integer field written `2.0` is valid. `JSON.parse` cannot tell it from `2`, so TypeScript cannot refuse it, and the Rust gateway reads every integer field through one helper (`whole` in `mio_gateway/src/lib.rs`) that agrees. The vectors that check it carry a `raw` string, because a parsed `2.0` would be written back as `2`.
