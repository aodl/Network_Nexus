# Network Nexus

Network Nexus is a generic workspace host for independently hosted widgets. It manages dashboards, views, declared ports, widget relationships, configuration, layout and persistence. A view can declare any number of typed inputs within its size limit, including zero. The host matches profile identifiers and major versions. The widgets supply and interpret the values.

## Local proof

`npm test` checks profile compatibility, directed bindings, separate input states, stale outputs, bounded origin parsing and revision conflicts. The runtime has no third-party JavaScript dependencies.

`node fixtures/serve.mjs` starts a disposable host and three test widget origins bound to loopback. Open the printed URL and press Ctrl+C after trying the workspace. Open Edit dashboard and enter the view’s palette input as JSON, choose a layout, duplicate a view and save. The first view starts with blue and the second starts with red. A Palette producer sends a typed finite list to a Palette observer. An empty list remains a ready empty selection. The Silent widget exercises host-owned retry and removal. The example profile deliberately sits outside IC Widgets.

`node fixtures/browser.mjs` starts and stops the same disposable origins automatically and runs the end-to-end check using prepared Playwright and Chromium. Set `PLAYWRIGHT_MODULE` and `CHROMIUM_EXECUTABLE` if these tools are available outside the repository. The browser rejects all requests off those four fixture origins.

## Draft boundary

A trusted catalogue maps each definition to a pinned origin and embed path. A frame has its own origin, validates the host, and negotiates a new session with a dedicated browser message channel. The host requires the expected frame window and exact origin and accepts only live generation and sequence values. Typed output is transient and routes only along declared bindings in the selected view. An empty value, an unbound input, pending evidence and unavailable evidence stay distinct. The store persists deliberate view inputs and widget settings as a bounded versioned document. A revision conflict leaves the edited copy available for export.

The deployment architecture requires certified immutable canister assets, browser-native dependencies and IC protocol transport. Local fixture origins are development tooling. The immutable host Wasm builds with `cargo build --locked --offline --release --target wasm32-unknown-unknown`. It embeds the host and a pinned catalogue and rebuilds its certification tree on install or upgrade. For the real-gateway rehearsal with independently installed IC Widgets, use `scripts/rehearse-composed-view.sh` from the IC Widgets checkout and pass this repository path. Descriptor discovery and attention are later slices. This proof does not request or require production canisters, remote storage or an off-chain runtime process.

The implemented wire messages, descriptor structure and generic view contract are documented in [Widget contract](docs/WIDGET_CONTRACT.md).

## Guest dashboard workflow

Create a named dashboard to start with a blank Home view. Create additional named views as needed. Add widgets from the trusted catalogue, then open Widget settings and find Connections. Choose a compatible source under View inputs or Widget outputs. A new view input can be set from the view controls. The connection status tells you if it is unbound, waiting, connected or unavailable. Choose Stacked, Two columns or Three columns and use Move earlier to arrange the view. Save dashboard records the configuration and selected view in this browser. Reload restores them. Removing a widget removes its own bindings and leaves the other connections intact. Replacing it is an explicit remove and add followed by reconnecting its ports.

The catalogue can supply a ready workspace for a particular deployment. The generic repository ships a blank workspace. The IC Widgets rehearsal supplies an example through build data while keeping the blank workflow available.


Choose Focus on a widget when you need more room. Return to dashboard restores the arrangement and your previous scroll position. Escape also returns when keyboard focus is in the host. Gallery thumbnails still open with Expand, and their expanded view offers the same Focus action.

The viewing and editing controls share the same running view. Configuration edits reconcile widgets by instance ID and preserve outputs for connections whose inputs and configuration are unchanged. Two views can remain mounted in memory. Leaving a dashboard or visiting a third view disposes the evicted frames. Hidden views retain their sessions and may finish outstanding work. No evidence is stored in the dashboard document. The widget protocol remains `network-nexus/0.1`.

Three columns is an optional layout preference on a valid Two columns view. Older hosts keep the same saved connections and can display that workspace in two columns during rollback.
