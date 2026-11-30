# Canister fleet integration candidate

Superseded by the [tracker gallery candidate](../jupiter-fleet-gallery/README.md). This record preserves the earlier design and exact package for review history.

The prepared dashboard catalogue adds a Canister fleet view alongside the existing Activity review and API Boundary views. The selector and Memo Tracker are separately framed documents served by the same independent Jupiter frontend canister. The host routes `urn:ic:canister-selection` major 1 as opaque typed data. The watchlist, initial canister and binding are normal dashboard configuration. History and current selector output remain inside the running view.

The trusted catalogue declares a compact watchlist frame and enables deliberate external link navigation for the tracker frame. Both settings are generic capabilities and default off. The available production host and frame origins and the `network-nexus/0.1` wire protocol stay the same. The host contains no Historian or ICP Index client. [Catalogue](../../examples/nns-review.json) · [Widget contract](../../WIDGET_CONTRACT.md)

The locked host build consumed the prepared catalogue below. Both builds produced the same uncompressed and deterministically compressed bytes. The certified gateway exercised the exact package with the Jupiter candidate. [Exact package manifest](manifest.json)

```sh
export NEXUS_HOST_CATALOGUE="$PWD/docs/examples/nns-review.json"
cargo build --offline --locked --release --target wasm32-unknown-unknown
gzip -n -9 -c target/wasm32-unknown-unknown/release/network_nexus_frontend.wasm > nx_host.wasm.gz
```

Use **Open prepared example** to open the updated workspace without altering an existing saved dashboard. A later coordinated release must make the exact Jupiter routes available before the host catalogue points users to them. Production installation is outside this development candidate.

The candidate retains the two existing prepared review views. Eight host tests and the generic browser rehearsal passed. The integrated browser rehearsal used the exact installed Jupiter and host packages. It restored the saved example and typed binding, exercised rapid selection changes and verified the 390-pixel layout. The Jupiter candidate holds the shared browser screenshots, signed source observations and certificate checks. [Generic host browser rehearsal](host-browser.log) · [Jupiter candidate evidence](https://github.com/aodl/JUPITER_FAUCET_SUITE/tree/62914885c2cdf66bde9306486352c426d326e244/docs/release-candidates/nexus-memo-tracker)

## Production preflight on 30 November 2026

The installed host module was `e39d1fd11851d3e79fd9bf64916594f83d89cb4588f465adf160993e2aa0dae4` on the Fiduciary subnet. Its liquid balance was 2,311,413,872,865 cycles with no reserved balance. Observed idle burn was 2,378,177,507 cycles per day. Applying the 30-day freezing reserve and two full 784,628,461,538-cycle installation prepayments leaves about 282 additional idle days. The exact installed package was rehearsed followed by the candidate and the exact rollback. The certified catalogue changed from two views to three, then back to two. [Rollback rehearsal](rollback-rehearsal.log)

The coordinated mainnet installation remains pending the Jupiter-first gate. The [descriptor and discovery design](../../design/widget-descriptor-discovery.md) is a separate development proposal.
