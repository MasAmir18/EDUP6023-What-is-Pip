# Verification

| Check | Result |
| --- | --- |
| GitHub Pages deployment | Verified using the existing Actions workflow and HTTPS game URL. |
| Course content | All five question sets tested for four distinct answers with one correct option per question. |
| Physics | 60 target hits and 15 deliberate misses in a deterministic simulation using the game's swept collision code. Covers all ranges, moving targets, and landscape, square, and portrait camera aspects. |
| Live desktop play | Completed Training Grounds in Chrome with mouse controls. A deliberate miss, correct feedback, incorrect feedback, and the results dialog worked. Three out of four answers and four hits in five shots gave 75% grammar accuracy and 80% shooting accuracy. |
| QR setup | The deployed host generated a QR code and controller URL on the same GitHub Pages origin. The URL opened the standalone controller with the session populated. |
| WebRTC end to end | The handshake, single-controller rule, replay checks, and disconnect handling passed a local transport test. The WebRTC data connection did not complete between two tabs in the cloud test browser. |
| Hardware WebGL | This test browser has WebGL disabled. The game includes a Canvas compatibility renderer with the same physics. |
| Smartphone motion | Requires a physical iPhone or Android phone. Sensor calibration and camera-based QR scanning are pending device verification. |
| External networks | Institutional Wi-Fi, mobile data, hotspot and cross-network connection tests are pending. PeerJS provides signalling and its shared relay configuration. |
| Google Sites | Embed instructions appear in the README. An actual Google Sites embed remains to be verified. |
| Google Sheets | The optional Apps Script receiver is included. The default deployment stores results in the browser. |
