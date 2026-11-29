# Verification

| Check | Result |
| --- | --- |
| GitHub Pages deployment | Verified using the existing Actions workflow and HTTPS game URL. |
| Course content | All five question sets tested for four distinct answers with one correct option per question. |
| Physics | 60 target hits and 15 deliberate misses in a deterministic simulation using the game's swept collision code. Covers all ranges, moving targets, and landscape, square, and portrait camera aspects. |
| QR setup | The deployed host generated a pairing code and a controller URL on the same GitHub Pages origin. |
| Hardware WebGL | This test browser has WebGL disabled. The game includes a Canvas compatibility renderer with the same physics. |
| Smartphone motion | Requires a physical iPhone or Android phone. Sensor calibration and camera-based QR scanning are pending device verification. |
| External networks | Institutional Wi-Fi, mobile data, hotspot and cross-network connection tests are pending. PeerJS provides signalling and its shared relay configuration. |
| Google Sites | Embed instructions appear in the README. An actual Google Sites embed post remains to be verified. |
| Google Sheets | The optional Apps Script receiver is included. The default deployment stores results in the browser. |
