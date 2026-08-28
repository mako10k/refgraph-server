# refgraph-server

Application composition and transport layer for the refgraph package family.

This package binds its public surface to the accepted `server-mvp/v1` contract and records the exact
accepted `refgraph-core`, `refgraph-semantic`, and `refgraph-access` baselines. It includes the
machine-checkable contract declarations and a provider-neutral authorization composition for the
server authentication slice. Production OAuth and membership adapters, durable server state,
lower-package dependency composition, HTTP/MCP adapters, deployment, publication, and activation
remain separately gated work.

## Development

Requires Node.js 20 or later.

```sh
npm ci
npm run check
```

`npm run check` verifies formatting, lint, types, tests, build output, and the packed consumer
surface. Exact lower-package composition remains an implementation-acceptance test; the accepted
baseline SHAs are exported now so that later wiring cannot silently drift.

## Contract boundary

- `refgraph-server` is the only application composition layer.
- Lower packages are consumed only through their public exports.
- Trusted `PrincipalID` values are server-resolved and never accepted from request input.
- MCP annotations describe behavior but never grant authority.
- The MVP has no public root deletion, retention-root removal, purge, GC, disaster recovery, or
  external side-effect operation.

The normative contract and decision record live in the refgraph orchestration repository.

## Authorization composition

`ServerAuthorizationService` composes caller-supplied ports for identity verification, Principal
resolution, current project membership, role ceilings, current Namespace authorization, request
budgets, protected audit admission, clocks, and identifiers. Each request re-verifies identity and
re-reads current membership. Hidden membership and Namespace states share one external not-found
shape, while internal protected audit records retain the specific reason.

Security-critical operation and budget metadata is deeply immutable at runtime. Adapter results are
decoded at runtime as well as typed: only explicit `verified`, `active`, and `allowed` positive
states are accepted, while unknown or malformed payloads fail closed as provider unavailability.

Private-read authorization admits its success audit record before returning a grant and fails closed
when admission is unavailable. Mutation authorization returns an `auditIntent`; the eventual durable
mutation adapter must persist that intent atomically with the mutation and idempotency result. Merely
receiving an authorization grant does not satisfy that atomic persistence requirement.

The package deliberately does not retain bearer tokens, select an OAuth provider, implement an
authentication flow, or expose a network listener. Those responsibilities require separately
accepted adapters and integration evidence.

## License

MIT. See [LICENSE-MIT](LICENSE-MIT).
