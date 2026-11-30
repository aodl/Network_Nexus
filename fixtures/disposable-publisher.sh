#!/usr/bin/env bash
set -euo pipefail
root=$(git rev-parse --show-toplevel)
ic=$(realpath "${1:?Pass the IC Widgets checkout}")
out=$(realpath "${2:?Pass an existing evidence directory}")
port=${PUBLISHER_TEST_PORT:-4971}
project=$(mktemp -d "$out/disposable.XXXXXXXX")
tree="$project/ic-widgets"
export DFX_IDENTITY=codex_local
local_dfx() { (cd "$project" && dfx "$@" --network local); }
cleanup() {
  (cd "$project" && dfx stop)
  if [ -d "$tree" ]; then git -C "$ic" worktree remove --force "$tree"; fi
}
trap cleanup EXIT
jq -n --arg bind "127.0.0.1:$port" '{version:1,networks:{local:{type:"ephemeral",bind:$bind}},canisters:{publisher:{type:"custom",wasm:"publisher.wasm",candid:"publisher.did"}}}' > "$project/dfx.json"
cp "$ic/canisters/frontend/frontend.did" "$project/publisher.did"
(cd "$project" && dfx start --background --artificial-delay 0)
local_dfx canister create publisher --no-wallet
canister=$(local_dfx canister id publisher)
origin="https://$canister.icp.net"
jq --arg origin "$origin" '.origin = $origin' "$root/tools/descriptors/fixtures/activity.json" > "$project/activity.json"
node "$root/tools/descriptors/prepare-publication.mjs" "$origin" "$project/publication" "$project/activity.json"
git -C "$ic" worktree add --detach "$tree" HEAD
ln -s "$ic/web/node_modules" "$tree/web/node_modules"
cp "$project/publication/.well-known/network-nexus-widgets.json" "$tree/web/publisher-index.json"
cp "$project/publication/.well-known/network-nexus-widgets/activity.json" "$tree/web/publisher-activity.json"
python3 - "$tree" <<'PY'
from pathlib import Path
import sys
root=Path(sys.argv[1])
build=root/'web/build.mjs'
source=build.read_text()
anchor=" 'index.html': index, '404.html': notFound,"
addition=''' 'publisher-index.json': await readFile('publisher-index.json'),
    'publisher-activity.json': await readFile('publisher-activity.json'),'''
assert anchor in source
build.write_text(source.replace(anchor,anchor+addition,1))
rust=root/'canisters/frontend/src/lib.rs'
source=rust.read_text().replace('        _ if name.starts_with("replay.")', '        "publisher-index.json" | "publisher-activity.json" => "application/json",\n        _ if name.starts_with("replay.")',1)
anchor='        TESTS => ASSETS'
assert anchor in source
rust.write_text(source.replace(anchor,'''        "publisher-index.json" => vec!["/.well-known/network-nexus-widgets.json".into()],
        "publisher-activity.json" => vec!["/.well-known/network-nexus-widgets/activity.json".into()],
'''+anchor,1))
PY
(
  cd "$tree"
  export CARGO_TARGET_DIR="$ic/target" CARGO_BUILD_JOBS=2 CARGO_INCREMENTAL=0
  export CANISTER_ID_REVIEWER=s34gv-3qaaa-aaaar-qcifa-cai IC_WIDGET_EMBED_VIEW=activity
  export IC_WIDGET_HOST_ORIGIN=https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net
  cargo build --offline --locked --release --target wasm32-unknown-unknown -p nexus-frontend
)
cp "$ic/target/wasm32-unknown-unknown/release/nexus_frontend.wasm" "$project/publisher.wasm"
local_dfx build publisher
local_dfx canister install publisher
node "$root/tools/descriptors/rehearse-publisher.mjs" "$canister" "$port" "$out"
