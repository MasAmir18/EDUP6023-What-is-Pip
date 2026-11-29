# Pip · Preposition Archery Resort

A buildless game for Language Explorer Quest. All five courses are open for lecturer assessment. Each course has four illustrated questions and is playable with a mouse, keyboard, touchscreen, or paired phone.

## Lecturer quick start

1. Open [Preposition Archery Resort](https://masamir18.github.io/EDUP6023-What-is-Pip/pip-archery/).
2. Select **Connect phone** and scan the QR code. On the phone, tap **Enable motion**, point it toward the centre of the larger screen, and tap **Calibrate**. You can also drag in the phone’s aiming preview.
3. Choose a course. Look at the clue and aim at the target with the missing word. Hold Draw to pull the bow and release to shoot.
4. You can complete every course with the mouse or keyboard. Hold the left mouse button or Space to draw. Use arrow keys to aim and R to centre. Turn on keyboard target buttons in Settings for a larger aiming tolerance and focusable targets.
5. Review grammar accuracy, shooting accuracy, score, and completion time at the end. A physical miss gives a retry and affects only shooting accuracy.

## GitHub Pages and Google Sites

The course site's GitHub Actions workflow deploys this folder with the rest of the site. Keep the folder structure intact. To publish on another GitHub Pages repository, enable Actions or select a branch and root directory in **Settings → Pages**. Open the game over HTTPS. The controller address and QR code derive from the game's actual location.

In Google Sites, choose **Insert → Embed → By URL** and paste the standalone game URL above. Give the embed enough height for the range and the HUD. The embed includes **Open full game**, and the pairing QR code opens the controller in its own HTTPS tab. No iframe permission is needed for phone motion. Fullscreen availability depends on the embedding site.

## Pairing and troubleshooting

- Keep the computer game tab and phone controller open during play. The QR code has a fresh room and session token.
- If iPhone or Android permits motion, enable it with the controller button. Use **Calibrate** again after rotating the phone. If motion access is denied or unavailable, use touch aiming.
- QR pairing uses PeerJS Cloud for signalling and WebRTC for control data. Both devices require internet access for pairing. Some institutional Wi-Fi, VPN, or mobile network combinations require TURN. PeerJS supplies its shared default relay configuration. This project has no dedicated TURN relay. A managed credential service can supply scoped TURN credentials and server URLs through `js/network-config.js`. Avoid publishing permanent TURN credentials.
- If a connection drops, the game pauses and cancels any unfinished draw. The phone retries the original session. If that fails, generate a new QR code or choose desktop controls.
- If WebGL 2 is unavailable, the game renders a simplified view on Canvas while keeping the same 3D projectile simulation. Enable hardware acceleration to see the full scene.

## Scoreboard

Records stay on the current browser by default. For a separate classroom spreadsheet, create a sheet named **Archery**, copy `scoreboard.gs` into its Apps Script project, and set the script property `ARCHERY_SPREADSHEET_ID` to the ID from the spreadsheet URL. Deploy it as a web app with the audience needed for your course. Put the HTTPS deployment URL in `js/network-config.js`. The receiver records anonymous course results. The optional endpoint is writable by its configured audience, so these client-reported scores are suitable for practice reporting. A scoreboard outage does not interrupt play. An existing score collector requires an adapter if it uses a different payload format.

## Dependencies and assets

Three.js 0.160.1 (MIT), PeerJS 1.5.5 (MIT), and qrcode-generator 1.4.4 (MIT) load from jsDelivr. DM Sans and Fraunces are loaded from Google Fonts with local browser fallbacks. The 3D environment, hatless Pip model, educational clue illustrations, and synthesized audio are original to this game. The course thumbnails and the compatibility menu background are generated illustrations.
