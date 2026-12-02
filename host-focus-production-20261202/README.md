# Network Nexus Focus and Return production release

On 2 December 2026 the exact integrated release for [PR #10](https://github.com/aodl/Network_Nexus/pull/10) and [PR #11](https://github.com/aodl/Network_Nexus/pull/11) was installed once on the [production host](https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net/) canister `5i3qr-tyaaa-aaaar-qcjaq-cai`. The upgrade ran from 2026-12-02T18:29:03Z to 2026-12-02T18:29:07Z. No other canister was upgraded. No cycles were transferred and no management settings, controllers or permissions were changed.

- Runtime source `515fce7017ad71e8fce65b1ea8ea1d228ac787f4`
- Installed candidate gzip SHA-256 `f2796bb753016539cc6216297abda0da5086641bd043d0bc4f1183afd4e502f0`
- Exact rollback gzip SHA-256 `d4f0e5a28b26ac4508463e065fd3974629a540e77c80748bff6b61c7983f5668`
- [Published package and rollback manifest](https://github.com/aodl/Network_Nexus/blob/97651457af419d658210baa25cf2009f1a5b1736/widget-focus-pr11/manifest.json)
- [Hosted verification](https://github.com/aodl/Network_Nexus/actions/runs/46932600899), reused at the exact reviewed runtime

The preflight required both full prepayments, the freezing reserve and 14 additional idle days. The settled check retained the full rollback prepayment of 784,628,461,538, freezing reserve of 71,349,923,610 and 14-day idle reserve of 33,296,631,018 cycles.

| Cycle evidence | Cycles |
| --- | ---: |
| Pre-install liquid balance | 2,269,089,485,241 |
| Pre-install total required | 1,673,904,483,236 |
| Pre-install reserve margin | 595,185,002,005 |
| Observed install-window decrease including idle burn | 12,523,215,309 |
| Immediate post-install liquid balance | 2,256,566,269,932 |
| Settled balance after smoke checks | 2,256,556,809,125 |
| Settled total reserve requirement | 889,275,016,166 |
| Settled reserve margin | 1,367,281,792,959 |

The module identity, controller set, settings and certified placement passed in the final status check at 2026-12-02T18:32:03Z. The host remains on the same 34-node fiduciary subnet. Rollback was rehearsed on the exact packages and was not needed in production. [Preflight](before.json) · [Immediate post-install](after.json) · [Settled status](final.json) · [Install log](install.log)

## Production verification

All ten live HTTP responses, including the production catalogue and a certified 404, verified with certificate v2. Their bytes and framing policy matched the disposable exact-package rehearsal. [Certification evidence](certified-production.json)

In live frontend responses with an isolated browser context, prepared views and a saved dashboard with reordered ports loaded successfully. Grouped connections preserved the selected source. Two independent Performance instances received distinct ready-empty scopes with the sample request disabled. Desktop and 390-pixel Focus and Return preserved the document and MessagePort handshake session, restored arrangement, scroll and focus, and caused zero iframe reloads. The retained comparison and draft stayed active, and the ZIP contained the exact matching map PNG at original Registry pin 66,565. The seven configured gallery thumbnails and Memo Tracker expand/return worked with the same frame session. The test blocked source traffic, so it verified the Tracker display and navigation without measuring live balances or refreshing historical observations. [Detailed smoke checks](smoke.json) · [Desktop](focus-1280.png) · [Mobile](focus-390.png)

## Repository integration

| Step | Revision |
| --- | --- |
| PR #10 ancestry-preserving merge | `b805e60e8a9ceb4e92c82be4dddf65c0297308de` |
| PR #11 retargeted to main and ancestry-preserving merge | `ea1bb6572ca9d5f336b8cc3cdb4693b9606635d2` |
| Final main tree, identical to the reviewed runtime tree | `598d0709c12a31195d36e21bb6da7c9a8f61d2bb` |

The documentation-only guides are separate from the runtime merge. IC Widgets PR #27 remains held on Reviewer reserves. PR #28 remains accepted for a future proportionate frontend release. Neither was installed or funded here.
