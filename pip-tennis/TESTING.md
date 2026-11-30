# Tennis testing

## Verified

- `node --test pip-tennis/tests/*.test.mjs` checks first-bounce grading in three and four zones, net interception, out-of-bounds and missed returns, repeated AI exchanges in all five venues and three modes, shot depth by power, and synthetic forehand, backhand, lob, and smash inputs. It also checks heading wrap, no-compass aiming, isolated-spike rejection, and gesture cooldown.
- An automated Chromium run played a complete four-clue Learning Rally with the Canvas fallback. It checked that a physical miss left the clue active, that landing advanced the clue, that final results produced a downloadable CSV, and that the Grand Tennis Championship loaded four zones and six clues. It also checked mobile manual-code validation.
- A Chromium WebGL 2 run with software rendering loaded the 3D court and observed play through the first serve.
- A local PeerJS server and two native WebRTC test processes exercised the game's real host and controller modules. The controller received match timing, sent aim updates and two synthetic sensor swings from one arming action, and the host graded both returns. The separate Chromium-to-Chromium attempt on the managed network did not complete its ICE connection.
- The existing shared pairing protocol test still passed for authentication, duplicate rejection, and Archery controls. Bowling’s existing unit tests were included in regression checks.
- Learning Rally regression tests verify that a short, gentle flick keeps its starting aim, the green cue lasts longer, and an early swing can wait for the ball. A local native WebRTC run checked that Left and Right stay locked through simulated phone turns, both gentle returns land in their selected zones, and the enabled vibration fires once per return.
- The two-stage swing tests cover early confirmation, power from later samples, fixed onset timing and aim, duplicate or stale power messages, and a missing power message. A native WebRTC run verified an immediate phone cue, two gentle returns to their locked zones, and a stronger follow-through that earned Grammar Smash on the correct first bounce.

## Still to verify on classroom devices

Use two physical devices to scan the QR code on the live site. Test motion permissions in iOS Safari and Android Chrome, gesture recognition with actual phone movement, reconnection on the intended classroom network, and sizing in the lecturer's Google Sites embed. Switch to on-screen or desktop controls if the network blocks pairing. Automatic Sheets submission requires a configured Apps Script endpoint and was not exercised against a live spreadsheet.
