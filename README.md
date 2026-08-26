# refgraph-server

Application composition and transport layer for the refgraph package family.

This initial scaffold binds the public package surface to the accepted `server-mvp/v1` contract and
records the exact accepted `refgraph-core`, `refgraph-semantic`, and `refgraph-access` baselines. It
contains contract types and machine-checkable surface declarations only. OAuth verification,
project membership, durable server state, lower-package dependency composition, HTTP/MCP adapters,
deployment, publication, and activation remain separately gated work.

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

## License

MIT. See [LICENSE-MIT](LICENSE-MIT).
