# Use and compose a dashboard

## Open a prepared dashboard

Open [Network Nexus](https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net/). Use the Dashboard selector to return to a saved workspace. **Open prepared example** makes a separate copy of the bundled dashboard. Choose a view such as **Activity review**, **API Boundary review**, **Firewall Review**, **Subnet Split Review** or **Canister fleet**. Within a review view, use the widget controls to load activity and choose a proposal. The connected widgets receive the selection through the dashboard's existing bindings.

Subnet Split Review binds the remaining and destination scenes to independent Map frames. Saved split evidence can reopen at its original pin with separate observed and projected states.

The bundled Proposal overview opens directly in reading mode. Choose **Workspace** above the view to switch views, open a saved dashboard or edit the dashboard. Saved and edited dashboards keep their normal controls. Catalogue authors can opt one built-in, single-widget view into this presentation using the top-level `readingView` field with the view ID.

Jump controls scroll to widgets when available for the layout. **Focus** gives a widget the viewport without replacing its frame. **Return to dashboard** restores its arrangement, scroll position and keyboard focus. Escape also returns when keyboard focus is in the host page. In a gallery, **Expand** opens a thumbnail first. Focus is temporary and is excluded from saved and exported dashboards.

## Compose a view

1. Choose **Edit dashboard**. In **Dashboard settings** or **View settings**, create or rename a workspace or view.
2. Use **Add widget** to add an approved widget. In **Widget settings**, give it a distinct title and choose its position with **Move earlier**.
3. Connect each destination input to a compatible output from another widget or to a compatible view input. These sources appear in separate groups under **Connections**. Use a new view input to enter a deliberate value in the view controls. A waiting input has a source but no accepted value yet. An unbound input has no source. A ready empty list remains empty.
4. Choose Stacked, Two columns, Three columns, Sidebar and stack, or Gallery. **Done editing** returns to ordinary use. **Save dashboard** saves the configuration to this browser. Export or import a dashboard JSON file to move its layout and connections to another browser.

The catalogue limits which widgets can load and which capabilities they have. A binding must match the profile ID and major version. Each input has one source at most, and connections cannot form cycles. The [widget contract](WIDGET_CONTRACT.md) defines the exact rules.

## Run two independent instances

Add the same widget twice. Give each instance its own title and configure its subject through **Configuration (JSON)** or through a different typed input, according to the widget's contract. Avoid binding both to the same source if they should follow different subjects. The prepared Canister fleet view uses independent Jupiter Memo Tracker instances with different canister IDs. A bound canister selection takes precedence over a configured subject for that widget.

The host preserves unaffected frames when editing the current view. It retains up to two views in memory and evicts a view when a third needs its place. Saving preserves the layout and configuration across eviction or reload. Live values and widget-owned state follow the widget's own persistence rules.


## Prepared Administration and subnet operations views

Open Provider and operator review or Subnet operations review from the prepared
NNS dashboard. Both views declare the existing widget input contract. The
widgets retain their own saved cases, drafts and packages in the browser.
The dashboard export retains widget settings and bindings.

Existing saved dashboards preserve their views and bindings. Open the prepared
dashboard to use newly declared views. Merge review currently reopens in the
same browser and origin. Its contextual maps describe the recorded subnets.
See the [production evidence and capability limits](https://github.com/aodl/IC_Widgets/tree/ec4e4ea3468fa58410706db3ac0229094599a3f8/production-release-20261209).
