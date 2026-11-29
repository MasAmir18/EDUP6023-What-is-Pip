# Testing

The bowling physics and motion state machine can be tested without physical hardware. Device, browser and network results are recorded separately.

| Area | Verification |
| --- | --- |
| Physics | The fixed-step simulation exercised all four answer regions, a qualifying ball that left pins standing, a ten-pin strike, gutter detection, moving barriers, ramps and the 100-body bonus setup. |
| Gesture logic | Synthetic sensor samples exercised backswing, forward swing, strength estimate, normal release, cancellation and stale release. |
| Phone sensors | Physical iPhone and Android testing pending for Bowling. Archery's previously verified pairing does not verify Bowling's swing detection. |
| WebGL and Canvas | The 3D and Canvas renderers use a shared physics simulation. The browser used for testing disables WebGL. |
| External integrations | Real Google Sites embedding, restrictive networks and the optional Google Sheets writer require testing in the intended environment. |
