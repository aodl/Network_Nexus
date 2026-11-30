# Dashboard selector sizing candidate

The native selector now shrinks within the available header width. Full titles remain in the options, the selected title tooltip and the existing dashboard editor. The change is limited to host presentation and leaves dashboard storage, widget routing and the deployment catalogue as before.

A Chromium rehearsal used a long saved title at 320, 390 and 1360 pixels. The measured document width matched the viewport each time, the full title survived, and switching between dashboards worked. The existing host compatibility browser suite also passed. The candidate was built twice with identical gzip bytes and installed and rolled back over the exact preceding host on a disposable replica. The gateway returned certified CSS for all three phases.

[Exact package manifest](manifest.json) [320 pixels](evidence/selector-320.png) [390 pixels](evidence/selector-390.png) [Desktop](evidence/selector-1360.png) [Width checks](evidence/widths.log) [Exact package rehearsal](evidence/exact-package-rehearsal.log) [Jupiter provenance](../../production/jupiter-gallery-20261130/jupiter-provenance.md)
