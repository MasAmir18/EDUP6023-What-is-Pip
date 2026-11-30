# Testing

The bowling physics and motion state machine can be tested without physical hardware. Device, browser and network results are recorded separately.

| Area | Verification |
| --- | --- |
| Live desktop play | On GitHub Pages in Chrome, a mouse roll into the gutter preserved the question. A correct lane with pins still standing awarded grammar credit, enabled a spare attempt, and then advanced automatically to the next illustrated question. |
| QR setup | The deployed game generated a QR image and link to its own HTTPS controller page. The controller opened with the session prefilled. The cloud browser did not establish the data connection between two tabs. |
| Physics | The fixed-step simulation exercised all four answer regions, a qualifying ball that left pins standing, a ten-pin strike, a two-roll spare, gutter detection, moving barriers, ramps and the 100-body bonus setup. |
| Gesture logic | Synthetic sensor samples exercised backswing, forward swing, strength estimate, normal release, cancellation and stale release. |
| Guided phone lanes | Tested all four lanes in all five venues with conflicting tilt and spin. Simulated moving barriers and strong lateral impacts. The ball stayed in the selected lane, and obstacles that stopped it still allowed a retry. |
| Swing tutorial | Simulated sensor and pointer events exercised lane selection, hold-to-lock, separate replays for a missing backswing, missing forward swing and late release, and completion without sending a practice roll to the game. |
| Phone sensors | Physical iPhone and Android testing pending for Bowling. Archery's previously verified pairing does not verify Bowling's swing detection. |
| WebGL and Canvas | The 3D and Canvas renderers use a shared physics simulation. The browser used for testing disables WebGL. |
| External integrations | Real Google Sites embedding, restrictive networks and the optional Google Sheets writer require testing in the intended environment. |
