# Network Nexus descriptor review tools

This development candidate reads version 1 publisher descriptors as inert data. The static preview opens an explicitly selected JSON file and exports a catalogue proposal. The command-line verifier separately retrieves a single selected descriptor over HTTPS and validates its IC response certificate. These tools are outside the production host package and can be reviewed independently of the current Jupiter candidate.

## Preview and proposal

Serve this checkout on loopback using `node fixtures/serve.mjs`. Open `/tools/descriptors/index.html` at the printed host URL. Select a fixture or another local descriptor. The preview uses literal text, has no widget frame, does not contact the publisher, and labels every local file unverified. Selecting a replacement clears the last export. The downloaded proposal contains the exact source byte digest, typed ports, configuration defaults and requested capabilities. It grants no capabilities and cannot be imported as a dashboard or loaded as a trusted catalogue. An operator reviews the proposal, checks the descriptor and chooses whether to promote an entry and approve any sandbox settings separately.

## Certified source check

```sh
npm ci --prefix tools/descriptors --ignore-scripts
node tools/descriptors/verify.mjs DESCRIPTOR_URL HOST_ORIGIN [EXPECTED_SHA256] > proposal.json
```

The URL must be canonical HTTPS on an IC canister gateway. The verifier rejects redirects, query strings, fragments, oversized bodies and uncertified JSON. It validates an exact certificate v2 path with the pinned IC root key and a five-minute certificate time window, checks the declared origin against the response origin, and requires the publisher to list the supplied exact host origin. The optional digest pins a previously reviewed descriptor. A certificate proves the published descriptor bytes. Frame availability, publisher claims, capability approval and live protocol conformance are separate checks. There is no publisher crawling or automatic mounting.

## Schema and compatibility

See [descriptor schema](schema.json) for the structural format. The validator also checks canonical principal spelling, an exact normalised entry path, major-versioned typed ports, finite sizes and defaults against the configuration declaration. The configuration subset supports objects with declared properties, bounded arrays, strings, booleans and safe integers. There are no remote references or executable fields. A layout hint such as `compact` does not extend frame permissions. Runtime host decisions still use the existing trusted catalogue, CSP and host-owned sandbox.

The fixtures transpose the reviewed IC Widgets and Jupiter catalogue into nine publisher descriptors. They preserve actual origins, paths, configuration and port declarations. Two saved-dashboard fixtures confirm round trips including sidebar encoding and existing fleet bindings. The signed transport fixtures record an exact descriptor from a disposable certified gateway and a known IC catalogue response. The latter has a valid certificate and incompatible content. The workspace tests reject malformed origins, altered responses, certificate errors and attempted permission changes in saved dashboards.

```sh
npm test
node --test tools/descriptors/certificates.test-cert.mjs
node fixtures/descriptor-browser.mjs
node fixtures/browser.mjs
```

The Chromium runs verified the desktop and 390-pixel preview, the actual proposal download, hostile text rendering as text, and zero outside requests. The existing host browser rehearsal covered MessagePort routing, generation replacement, empty scope and saved dashboard restoration. [Desktop preview](evidence/descriptor-desktop.png) · [390-pixel preview](evidence/descriptor-mobile.png)

## Publisher preparation

```sh
node tools/descriptors/prepare-publication.mjs PUBLISHER_ORIGIN NEW_OUTPUT_DIRECTORY DESCRIPTOR_JSON...
```

This prepares exact descriptor bytes and a version 1 publisher index at `/.well-known/network-nexus-widgets.json`. The qualified identity is the canonical publisher canister principal followed by a slash and the stable widget ID. An index binds each stable ID to an exact same-origin descriptor path and its SHA-256. Release versions and descriptors may change while that qualified identity stays stable.

A publisher can review the staged files and serve them as certified JSON on those exact paths. Use the existing verifier on each descriptor URL with the staged digest and desired host origin. The staging tool does not certify a file or publish it to a canister. An operator can inspect a published index using `node tools/descriptors/verify-publisher.mjs PUBLISHER_ORIGIN`. This verifies the index certificate and exact path, then lists its entries without fetching them. Trusted catalogue identifier migration and publisher deployment remain separate. The running host has no discovery or installation path for these files.

## Operator catalogue review

1. Discover a publisher explicitly with `node tools/descriptors/verify-publisher.mjs PUBLISHER_ORIGIN`. Record the intended widget ID.
2. Run `node tools/descriptors/catalogue.mjs inspect PUBLISHER_ORIGIN WIDGET_ID HOST_ORIGIN TRUSTED_CATALOGUE_JSON ALIAS`. It verifies the index certificate, the selected descriptor certificate and their exact digest binding. It then displays the qualified publisher identity, the proposed entry, changes to the currently trusted alias and requested permissions.
3. After independently reviewing the publisher and its entry point, call the same command with `approve` in place of `inspect` and append the reviewed SHA-256. List any sandbox permissions to grant after the digest. Omitting permissions grants zero. The command rereads the certified source and rejects digest drift, alias collisions and incompatible established port or config versions.
4. Review the exported `catalogueEntry` in a normal trusted-catalogue change. Retain its existing `definition` alias where applicable. The saved-dashboard identity stays the same and the `publisherWidgetId` records the qualified publisher identity in the trusted catalogue. A separate migration is required for incompatible contracts.

The approval is inert JSON. Host execution still requires a reviewed trusted-catalogue build and follows that build's origin, path and sandbox policy. A thumbnail declaration is a presentation choice with no sandbox permissions.

Rehearse the production verifier's certificate checks over a local IC Widgets Activity fixture with `bash fixtures/disposable-publisher.sh IC_WIDGETS_CHECKOUT EVIDENCE_DIR`. This starts a disposable local replica, adds the exact two publication paths to a temporary IC Widgets worktree, verifies certificates against the disposable root and stops the replica. It provides no local-root bypass to the production CLI.
