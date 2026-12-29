# K1 San Diego practice sim

A kart simulator of the K1 Speed San Diego track, for practising with a steering wheel. Unofficial fan project, not made by or connected with K1 Speed.

**Play in the browser: https://edgehealer.github.io/k1-san-diego-sim/**. A steering wheel is best. A gamepad or the arrow keys also work.

## Force feedback (Windows)
The website reads your wheel but can't push back through it. To feel the forces, download this project (Code, Download ZIP), unzip it and follow the steps below.

Double-click **Play K1 Sim.cmd**. It opens the sim in your browser and turns on force feedback.
Keep the black window open while you drive. Chrome, Edge and Firefox work.

First time with a wheel: open **Wheel and pedals**, choose **Set up this wheel**, then press **Detect force direction**.
Set the wheel's own software to 900° (or anything of 200° or more) with its centring spring off.

### Thrustmaster T150
1. Set the switch on the base to **PS3** (needed on PC), connect power, then USB. Let it finish its self-centring spin.
2. Any rotation setting works, because set-up measures a real quarter turn. If you change rotation later, run set-up again.
3. Press **Detect force direction**, hands off the wheel. Forces stay off until this is done, so the wheel can't pull the wrong way.
4. After set-up the sim starts the T150 at 70% strength and 12% damping. If it goes numb in fast corners, lower the strength.

## Racing
**Race against bots:** choose 1 to 9 bots, the number of laps and their skill. *Match my best lap* sets them around your own pace. You start at the back.

**Race with friends:** one person presses **Create a room** and sends the code or invite link. Up to 8 people can join, with bots filling the grid.
- The host should keep the sim in front. If the host's tab is hidden, the bots stop.
- Browsers connect directly to each other, so players' computers can see each other's internet address. Only play with people you trust. The free PeerJS server is used only to find the room.
- School and work networks may block the connection. There is no relay server to get round that.
- The menu doesn't pause an online race.

## Force feedback feel
The floor has fixed bumps that load the front tyres, so the wheel shakes more the harder you corner, and it chatters when the front slides.
**Bumps in turns** sets how strong that is. The amount is an estimate, so adjust it until it feels like the real kart.

## Time to beat
`js/challenge.js` holds a real lap driven with a wheel (23.916 s, Standard kart). It appears as a ghost.

## How to drive it
You don't need the brake. Full gas on the straights, let go before the tight corners, part gas through the rest.
Letting go slows the kart through its motor. Pressing both pedals cuts the power for a moment, as on the real karts.
The racing line shows the pedal: green full gas, yellow part gas, red let go.

**Kart speed** in Settings: *Standard* matches a real 2023 San Diego onboard lap. *Fast* is for quicker kart settings.

## What the building shows
The walls, doors, posters, pillars, barrier colours and lobby follow a San Diego onboard video from March 2023. Each landmark was
placed by lining up many frames, and the sim was then compared with the video from the same spots on the track.
- Press **H** to hide the lap display. The map otherwise covers some of the posters you may want to use as markers.
- Posters and signs are redrawn look-alikes, not photos. Small print is only lines.
- Best placed: lobby wall, dock doors and the first three north wall posters, where separate sightings agree within about a metre.
  The two blue-topped posters before turn 5 could be 2 m out along the wall.
- Least certain: everything outside turns 9 and 10, the pillars, the arcade side, and kerb positions. The video is blurred there.
- Barrier colours for about 15 to 25% of the length were never visible, and are filled in from their neighbours.
- K1 may have moved posters or barriers since 2023. To move something, edit the positions in `js/venue.js`.

## What comes from real data
- Speed: measured from the pitch of the motor in a 2023 San Diego onboard video (`tools/onboard-trace.json`). It gives the
  speed range (about 15 to 23 mph), how hard the kart pulls and how fast it slows with the gas off.
- Kart: OTL Superleggero data sheet. 4 kW motor, limited-slip differential, 175 kg without batteries, power cut on both pedals.
  K1 uses OTL karts; that San Diego runs this exact model is an assumption, but its 4 kW fits the measured pull.
- Layout, start line and direction: K1's San Diego track map (07/2020), checked against the same video.

## What is estimated
- Track length. K1 does not publish it. About 231 m on the centreline, fitted to the building outline. All speeds in mph scale with it.
- Tyre grip, set so corner speeds match the video. Battery weight, wheelbase and steering ratio.
- The fast setting, sized so a near-perfect lap (22.4 s) is close to K1's posted 22.294 s record.
- Around turn 6 the video shows more speed than the sim. The map may be drawn slightly short there.

If your real laps differ, change **Track grip** or **Kart speed** in Settings until sim and real times agree.

## Files
- `js/physics.js` kart and tyre model, all tunable numbers at the top
- `js/track.js` wall geometry
- `js/race.js` bots, contact between karts, race order. `js/online.js` rooms and connections
- `js/venue.js` building, posters, doors, pillars, floor paint. `js/render.js` draws it
- `ffb/FfbServer.cs` local page server and DirectInput force feedback
- `tools/sim-test.js` automated physics checks. `tools/race-test.js` runs whole bot races
- `tools/online-test.html` races two copies of the sim against each other through a real room
- `tools/compare-onboard.js` compares a sim lap with the real speed trace
- `tools/build-raceline.js`, `tools/learn-lap.js`, then `tools/export-reference.js` rebuild the reference laps after physics changes
