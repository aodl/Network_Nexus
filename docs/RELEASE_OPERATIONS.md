# Host verification and release operations

The host has no runtime JavaScript dependencies. Its canister serves certified assets and a reviewed bundled catalogue. The [widget contract](WIDGET_CONTRACT.md) describes frame ownership, allowed capabilities and message validation. The [prepared catalogue](examples/nns-review.json) is a build input. Operator descriptor tools are separate from the deployed host.

## Local verification

Run `npm test` and `cargo test --locked --workspace`. The [disposable fixture server](../fixtures/serve.mjs) uses loopback origins. Its companion [browser check](../fixtures/browser.mjs) exercises independently hosted producer and consumer frames with an exact-origin allowlist. Set `PLAYWRIGHT_MODULE` and `CHROMIUM_EXECUTABLE` when using prepared browser tooling. The IC Widgets composed-view rehearsal adds certified delivery and specialist widget coverage.

Build a new release only for an agreed runtime tree and catalogue. For the prepared dashboard use `NEXUS_HOST_CATALOGUE="$PWD/docs/examples/nns-review.json" cargo build --locked --offline --release --target wasm32-unknown-unknown`. Use reproducible gzip compression with `gzip -n -9`. Record the exact source tree, toolchain, catalogue digest and compressed and uncompressed Wasm identities. For a reviewed package, use the published artifact directly.

## Production gate

Rehearse disposable installation, upgrade and rollback with the exact predecessor and candidate packages. Verify certified asset bytes and the catalogue, and use browser coverage appropriate to the change. Sample the production canister read-only and verify release authority, module hash, controller set, settings, subnet placement and existing permission policy.

Reserve full prepayments for both installation and fallback, the freezing reserve and 14 additional idle days. Use the canister's current placement and daily idle burn. Refresh these checks before an authorised production installation. Keep the exact preceding package available. Record the result and verify that the existing controllers, placement and settings were preserved.

## Release records

- [Combined Split Review and Boundary lifecycle production release](https://github.com/aodl/IC_Widgets/tree/e66a0600de348da3c34dfe4b85a939ff30857bcb/combined-split-release/production-installation)

- [Preceding Firewall catalogue production record](production/firewall-review-20261201/README.md)
- [Focus and Return production record](https://github.com/aodl/Network_Nexus/tree/99aaf43f5f786c87afc3b853f1e89c358b3fc274/host-focus-production-20261202), including canonical port compatibility
- [Exact Focus and Return package evidence](https://github.com/aodl/Network_Nexus/tree/97651457af419d658210baa25cf2009f1a5b1736/widget-focus-pr11)
- [Historical production records](production/)
- [Earlier release candidates](release-candidates/)

Candidate acceptance, runtime installation and merge are separate decisions. This guide grants no production authority.
