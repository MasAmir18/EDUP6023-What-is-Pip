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
| Swing and release regression | The motion detector recognizes gentle, sideways and acceleration-only swings and rejects incomplete and expired releases. Run `node --test pip-bowling/tests/gesture.test.mjs` from the repository root. |
| Controller-to-game release | Ran the game and controller modules in separate test processes with a local PeerJS signalling server and a real WebRTC data channel. Used simulated device readings to verify that a valid swing launched the locked-lane ball and returned a roll acknowledgement. Verified that an incomplete swing only replayed its tutorial step. |
| Release placement and two-roll frames | Tested all five starting spots across multiple power levels. A centre shot can leave pins standing. The simulation clears fallen pins and leaves the original standing bodies in place for the second roll. |
| Strike and spare scoring | Ran both production modules through a real local WebRTC data channel. An edge release knocked down one pin, then a second roll cleared the nine standing pins and showed the spare animation with 25 bonus points. A first-roll strike showed the separate animation, awarded 50 bonus points, and skipped the second roll. |
| Phone sensors | Physical iPhone and Android testing pending for Bowling. Archery's previously verified pairing does not verify Bowling's swing detection. |
| WebGL and Canvas | The 3D and Canvas renderers use a shared physics simulation. The browser used for testing disables WebGL. |
| External integrations | Real Google Sites embedding, restrictive networks and the optional Google Sheets writer require testing in the intended environment. |
