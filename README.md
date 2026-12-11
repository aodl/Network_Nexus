# Network Nexus

Network Nexus arranges and connects independently hosted widgets. The host owns dashboard layout, the trusted catalogue, typed connections and browser-local configuration. Widgets own their displays, data and domain logic. A dashboard export contains configuration and connections. Proposal evidence, review drafts and packages stay in IC Widgets.

| Goal | Start here |
| --- | --- |
| Use a prepared dashboard or compose one | [Dashboard guide](docs/DASHBOARDS.md) |
| Publish or review an independent widget descriptor | [Publisher and catalogue tools](tools/descriptors/README.md) |
| Implement ports, frame messaging or presentation | [Widget contract](docs/WIDGET_CONTRACT.md) |
| Build, test or prepare a release | [Release guide](docs/RELEASE_OPERATIONS.md) |
| Inspect proposal evidence and prepare a review | [IC Widgets](https://github.com/aodl/IC_Widgets) |

The [prepared catalogue](docs/examples/nns-review.json) opens Proposal overview first for a new dashboard. It retains Subnet Activity, API Boundary review, Firewall Review, Subnet Split Review, Provider and operator review, Subnet operations review, and Jupiter's canister fleet gallery. The overview uses the paired Inspector package with the certified `/proposals` route. Existing saved dashboards retain their layout and selected view. Development and release candidates are independent of installation decisions. Dated production and candidate records retain the exact packages, measurements and rollback evidence.

See the [consolidation checkpoint](docs/CONSOLIDATION.md) for the outcome of the refactoring programme and the remaining operational limits.

The 9 December 2026 production catalogue uses runtime and qualification revision `e6d5682`. [Production release and compatibility evidence](https://github.com/aodl/IC_Widgets/tree/ec4e4ea3468fa58410706db3ac0229094599a3f8/production-release-20261209)
