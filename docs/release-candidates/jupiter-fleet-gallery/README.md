# Jupiter Memo Tracker gallery candidate

The prepared Canister fleet view opens seven independently configured tracker cards. Tracker example contains a separate Historian-tracked canister. The Network Nexus host mounts the same widget definition at each independent instance and owns the title, gallery layout, keyboard activation and focus restoration. Expanding one card retains its iframe, MessagePort, sandbox and selected canister. Temporary expansion resets on reload.

The [widget contract](../../WIDGET_CONTRACT.md) defines optional presentation version 1. The trusted catalogue can approve full and thumbnail modes. Descriptors can suggest the capability without granting any privilege. A retained typed canister-selection input can override the configured default in other compositions. Gallery dashboards remain readable as stacks on the preceding host. Editing and resaving from that preceding host can drop the gallery preference while retaining dashboard content.

## Disposable verification

The exact candidate package was installed over the exact preceding production host on a disposable replica and rolled back to that package. The same rehearsal covered the Jupiter frontend, certified response headers, a signed production Historian and ICP Index read-only walkthrough, stale response fencing, refresh failure and recovery, local save and restoration, and unauthorized embedding refusal. Existing widget compatibility also passed in the generic Chromium fixture.

| Operation | Source queries |
| --- | ---: |
| One tracked thumbnail | 2 |
| Seven-card fleet | 9 |
| First expansion of the tracked example | 6 |
| Collapse | 0 |
| Reopen | 0 |

Five fleet subjects were untracked. Two returned balance samples. Timings and methods are recorded as individual disposable browser observations using real signed read-only source responses.

- [Desktop gallery](evidence/fleet-desktop.png)
- [390-pixel gallery](evidence/fleet-390.png)
- [390-pixel balance charts](evidence/fleet-390-charts.png)
- [Tracked example thumbnail](evidence/example-thumbnail.png)
- [Expanded tracker](evidence/example-expanded.png)
- [Source measurements](evidence/browser.json)
- [Certified gateway](evidence/certified-gateway.log)
- [Exact upgrade and rollback](evidence/exact-upgrade-rollback.log)

## Package

The [manifest](manifest.json) identifies the runtime revision and exact compressed and uncompressed digests. Two build invocations produced identical gzip bytes. The comparison package was `e39d1fd11851d3e79fd9bf64916594f83d89cb4588f465adf160993e2aa0dae4`. This is a production-gate candidate. The Jupiter owner reviews and deploys the corresponding production frontend before any production Network Nexus installation.
