# Canister fleet integration candidate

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
