# Implemented widget contract

Network Nexus implements `network-nexus/0.1`. The host routes opaque JSON using declared ports and exact profile matches. The vocabulary for membership, geography, and metrics belongs to the IC Widgets adapters.

## Catalogue and view documents

A bundled catalogue has `widgets` and a default `dashboard`. Each descriptor supplies `definition`, `title`, exact `origin`, `path`, default `configuration: {version, value}`, and input and output port arrays. A port is `{id, profile: {id, major}}`. A trusted descriptor may explicitly allow downloads or external links. `compact: true` gives a small standalone control a short frame in any layout. `externalLinks: true` gives that frame popup permissions so a deliberate link can open outside its sandbox. The descriptor owns this capability. Saved and imported instance configuration cannot enable it. The host validates the certified IC origin, scopes local HTTP origins to the rehearsal, and uses the declared origin and path for frame loading. This revision uses a bundled catalogue. Restored widget port declarations must match the trusted descriptor before the host mounts a frame. An absent or incompatible definition leaves that widget unavailable in the workspace. The host compares port signatures canonically, so reordering preserves compatibility while a changed direction, identifier, profile, major version or configuration version remains incompatible.

A dashboard has `version: 1`, `id`, `title`, `revision` and `views`. A view has `id`, `title`, `layout` (`stack`, `two-column`, `sidebar` or `gallery`), typed `inputs`, widget instances and `bindings`. A binding routes from `{input}` or `{widget, port}` to `{widget, port}`. Each target port has at most one source. Bindings must match profile ID and major version and be acyclic. Configured inputs can contain bounded intentional values. Browser storage saves configuration, inputs and bindings. Choose an explicit binding in Widget settings, with a compatible source or a new declared view input. It leaves evidence and session handles transient.

## Transport

| Message | Transport | Fields in addition to `protocol`, `type`, `session`, `instance` |
| --- | --- | --- |
| `hello` | Host to frame window | Fresh session on each load |
| `ready` | Frame to host window | Matching session from the expected window and exact origin |
| `channel` | Host to frame window | One transferred `MessagePort` |
| `configure` | Host to widget port | `generation`, `configuration`, and complete `values` |
| `file.offer` | Widget to host port, when enabled | `generation`, `name`, and a local `Blob` |
| `outputs.replace` | Widget to host port | `generation`, increasing `sequence`, and complete output `values` |

The host invalidates outputs when the accepted input set changes or a frame reconnects. It discards stale generations and non-increasing sequences. Messages are bounded to 128 KiB of JSON, with a 4 KiB handshake limit at the host. A widget validates its profile payload before use. Transferring a value grants no signing authority.

A host can advertise `fileOffers: 1` on `configure` for a descriptor that already allows downloads. The widget can offer one file at a time on the same exact-origin, session-bound port. Each offer replaces the prior offer for its card. The host accepts a limited file name and a nonempty Blob of at most 16 MiB. The user must select **Save file** in Nexus before any browser download starts. The host does not open the contents, fetch a URL, or store or route the file as a widget value. View changes, generation changes, reloads and disposal clear pending offers. Older hosts omit the capability, so widgets retain their direct download path where the browser supports it.

A value state is `unbound`, `waiting`, `loading`, `unavailable` or `ready`. Ready includes `profile`, `revision` and `value`. An empty ready collection remains empty. It never requests an implicit subnet-wide query.

## IC Widgets example

The composed example catalogue, scope definitions and certified browser proof live with the domain-specific widgets. The Activity review example connects the Activity producer to a shared inspector, then connects the inspector to the independent IC Node Map and Performance widgets. A subnet or proposal selection is transient and is resolved by the inspector. The generic wire contract remains at version 0.1. No domain-specific code is needed in this repository. [Example catalogue](https://github.com/aodl/IC_Widgets/blob/main/docs/composed-view/catalogue.example.json) · [Rehearsal](https://github.com/aodl/IC_Widgets/blob/main/docs/COMPOSED_VIEWS.md)

### Sidebar layout

`sidebar` keeps the first card visible beside a full-width stack of the remaining cards. On narrow screens all cards stack in configured order and the widget navigation stays available. Layout changes reconcile the existing widgets and bindings. Stored dashboards retain their chosen layouts.

The [prepared NNS dashboard](examples/nns-review.json) is data supplied to the host build by `NEXUS_HOST_CATALOGUE`. **Open prepared example** opens a separate copy, leaving previously saved dashboards available in the dashboard selector.

Sidebar views are saved and exported with `layout: "stack"` and `layoutPreference: "sidebar"`. Hosts that predate the preference can open the dashboard as a stack. Saving from an older host can drop the preference while retaining the dashboard and its widgets.

## Canister selection

The [prepared Canister fleet view](examples/nns-review.json) uses seven independent instances of the certified Jupiter Memo Tracker. Each instance has its own title and canister configuration. An optional connection with profile `urn:ic:canister-selection` major 1 sends `{ "canister": "<canonical principal>" }` and takes precedence over the configured default. Clearing a bound input clears the tracker. No historian observations enter dashboard storage or the connection.

### Optional presentation

A trusted catalogue entry may declare `presentation: { "version": 1, "modes": ["full", "thumbnail"] }`. The descriptor preview exports this as a suggestion. The host uses the capability only when its trusted catalogue approves the entry. Widgets without it receive their normal full layout.

The host includes `presentation: { version: 1, mode }` in the initial and subsequent `configure` snapshots for supporting widgets. On a presentation-only change it sends a separate `presentation` message on the existing MessagePort with the active session, instance and generation, version 1, mode and a strictly increasing sequence within that generation. This change does not replace the iframe, change the generation, invalidate typed inputs or grant sandbox permissions. A supporting widget defaults to full without a supported presentation value.

Gallery layout keeps expansion transient. Only the stored layout preference, configured title and configuration are portable. Older hosts display a saved gallery as a stack.
