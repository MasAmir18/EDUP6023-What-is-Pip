# Pip · Preposition Bowling Resort

## Lecturer quick start

1. Open [Preposition Bowling Resort](https://masamir18.github.io/EDUP6023-What-is-Pip/pip-bowling/), or select **Bowling** on the existing PIP site.
2. Choose any of the five venues. Each has four illustrated preposition questions. Get three or more correct in the championship to open the 100-pin bonus.
3. Move left or right to aim. Hold and release the mouse button, **Space**, or the touch area to roll. Use **A/D** or the arrow keys to aim from the keyboard.
4. Read the feedback on the lane. The next question loads automatically. A gutter ball allows a retry, and a correct first roll that leaves pins standing opens a second roll for a spare.
5. Review grammar accuracy, pins, strikes, spares, misses, streak, and time at the end.

## Phone controller

Select **Connect phone** and scan the QR code. The game also provides a controller URL and a manual pairing code. Tap **Left** or **Right** to match a numbered lane on the game screen. Holding **BOWL** locks that lane for the shot. A swing controls power, and the ball stays in the selected lane even if it strikes a barrier. A stopped ball gives you a retry.

For motion controls, tap **Enable motion**, allow the sensor prompt, and wait for **Motion release ready**. The phone calibrates on the first available reading. You can recalibrate manually. Hold **BOWL**, move the phone gently back then forward, and release the button during the forward motion while keeping the phone securely in your hand. **Swing tutorial** gives you a short practice round. If you release too early or too late, the controller replays the illustrated step to retry. Practice is optional. Tap **Back to controller** when you finish a practice roll. During real play the phone shows whether the game accepted your roll. **Use touch** lets you hold and release **BOWL** without sensors. **Free aim (advanced)** restores tilt or drag aiming and swing spin.

The desktop game pauses and cancels an incomplete roll on disconnection. Keep both tabs open while reconnecting, or switch to desktop controls. Recalibrate after rotating the phone.

The game and controller use PeerJS Cloud for signalling and WebRTC for their data channel. PeerJS supplies its shared default ICE and relay configuration. The site has no dedicated TURN deployment. Restrictive Wi-Fi and VPNs can block pairing. An installation with a managed relay can configure temporary ICE credentials in the shared `pip-archery/js/network-config.js` module.

## GitHub Pages and Google Sites

The existing GitHub Actions workflow publishes this folder as static files. Deploy the full repository so the bowling game can access the shared Pip model, illustration code, audio and pairing module in `pip-archery/`. Both pages need HTTPS. In Google Sites choose **Insert → Embed → By URL** and paste the standalone game URL. The embed provides **Open full game**, and the phone controller always opens in its own tab.

## Scoreboard and assets

Best venue scores and unlocked ball cosmetics are stored locally. For optional Google Sheets recording, create a **Bowling** tab in your spreadsheet, copy `scoreboard.gs` into Apps Script, set the script property `BOWLING_SPREADSHEET_ID`, deploy as a web app for your intended audience, and set its HTTPS URL in `js/scoreboard-config.js`. This sample appends anonymous, client-reported results. A failed submission has no effect on gameplay.

The game uses Three.js 0.160.1 (MIT), cannon-es 0.20.0 (MIT), PeerJS 1.5.5 (MIT), and qrcode-generator 1.4.4 (MIT). It reuses the hatless Pip model and teaching illustrations from Archery Resort. The opening artwork and venue thumbnails are generated, and the playable venues, pin meshes and sounds are procedural. A Canvas renderer retains the same rigid-body simulation on browsers without WebGL 2.
