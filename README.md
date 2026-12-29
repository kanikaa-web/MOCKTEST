# HYDRA THERMOPILE

HYDRA THERMOPILE is a single-screen HTML5 Canvas game built with vanilla JavaScript and CSS. Route heat from ember cores through a braided aqueduct network to charge thermopiles and open the auxiliary doors. Keep the network flowing while managing EMP switch locks and silted floodgate surges.

## Run the game

No package installation, build step, or external library is required.

1. Open `index.html` in a current desktop or mobile browser.
2. For a local HTTP server, run this from the repository root:

   ```sh
   python -m http.server 8000
   ```

3. Visit `http://localhost:8000`.

The browser may require a user gesture before enabling Web Audio. Start the sector or use a control to unlock sound.

## Sectors

| Sector | Layout | Inlet water | EMP interval / lock |
| --- | --- | ---: | ---: |
| 1 - Upper Weir | 2 embers, 2 switches, 1 crossing, 1 floodgate, 2 thermopiles, 1 door | 18 C | 24.0 s / 2.5 s |
| 2 - Braided Basin | 3 embers, 4 switches, 3 crossings, 3 floodgates, 3 thermopiles, 2 doors | 14 C | 9.5 s / 5.0 s |
| 3 - Silt Locks | 3 embers, 5 switches, 4 crossings, 4 floodgates, 4 thermopiles, 2 doors, center baffle piers | 12 C | 8.2 s / 5.2 s |
| 4 - Hydra Core | 4 embers, 6 switches, 4 crossings, 4 floodgates, 4 thermopiles, 3 doors | 10 C | 7.4 s / 5.4 s |

Select a sector from the title screen or the level controls. Each sector has its own routing topology, charge/cooling balance, EMP timing, and floodgate schedule.

## Controls

### Keyboard

| Input | Action |
| --- | --- |
| Arrow keys or `W` `A` `S` `D` | Move the engineer |
| `E` | Toggle the nearest unlocked switch; if none is nearby, stoke the nearest ember |
| `Space` | Interact like `E`; if no nearby action is available, pause or resume |
| `1`-`6` | Toggle the corresponding switch, ordered left-to-right |
| `Q` | Toggle the next alternative unlocked switch |
| `F` | Quick-stoke the coldest ember |
| `G` or `?` | Toggle the guide and recommended-action hint |
| `M` | Mute or unmute audio |
| `R` | Restart the current sector |
| `Escape` | Close the guide, or pause/resume play |

### Mouse, touch, and on-screen controls

- Click or tap a switch to reroute it.
- Click or tap an ember for a remote stoke.
- Click or tap a silt slick or a throttled thermopile to dredge it.
- On touch screens, use the D-pad to move and the `E` button to interact.
- Use the on-screen buttons for level selection, starting, pausing, restarting, guide, and mute.

## Mechanics

- **Heat routing:** Switches direct ember flow through aqueduct branches. Longer channels and silt reduce thermal output. Two hot streams meeting at a hub can earn a confluence synergy bonus.
- **Ember management:** Ember heat slowly decays. A remote click restores up to 28%; interacting nearby with `E` or `Space` restores up to 44%; `F` restores up to 20% to the coldest ember. Stoke actions have a short cooldown. If every ember cools to zero, the sector ends in thermal blackout.
- **Thermopiles and doors:** Thermopiles charge from routed heat. Doors open when their assigned pile array is fully charged; completing all doors clears the sector.
- **EMP pulses:** The pylon gives a warning before each pulse. A pulse temporarily locks the most recently toggled switch. Switches in the EMP cage cannot be toggled until the lock expires.
- **Floodgate surges:** Floodgates telegraph before surging across their marked crossings. A surge damages integrity, knocks the engineer back if nearby, and throttles adjacent thermopiles. It leaves drifting silt slicks that slow movement and dampen flow; hot flow clears silt over time, and dredging clears it faster.
- **Thermal surge cores:** Pickups appear on safe decks. Collecting one boosts every ember by 22% and restores 10% integrity.
- **Guide and HUD:** The HUD shows sector time, water temperature, integrity, ember heat, EMP countdown/lock target, flow, waste, confluence bonus, switch count, door charge, and recent event messages. The guide highlights a recommended next action.
- **Sound and effects:** Web Audio sounds are synthesized in the browser, with a quiet ambient bed and event cues. Canvas effects include animated water, machinery, warnings, sparks, splashes, and floating event labels.

## Architecture

- `index.html` provides the canvas, responsive HUD, touch controls, dialogs, and script loading order.
- `style.css` styles the slate-teal, aqua, copper, and ember interface and adapts it to narrow/touch viewports.
- `levels.js` defines each sector's graph nodes, edges, switches, thermopiles, doors, EMP cadence, coolant temperature, and floodgates.
- `script.js` owns `HydraGame`: input and movement, thermal simulation, hazard timing, HUD updates, and the canvas renderer. The thermal solver propagates flow through the level graph; the renderer draws the aqueduct, masonry, machinery, engineer, and effects.
- `audio.js` defines `SoundEngine`, which uses the Web Audio API to synthesize the ambient bed and gameplay cues.

The page loads `audio.js`, `levels.js`, and then `script.js`. `HydraGame` starts on `DOMContentLoaded`; the game uses a 1280 x 720 virtual canvas with device-pixel-ratio scaling and a `requestAnimationFrame` loop. Static masonry texture is cached on an offscreen canvas.

There is no package manifest or dedicated test runner. For gameplay verification, launch the page in a browser and complete each sector by routing heat to every required thermopile while surviving its EMP and floodgate cycles.

## Full playthrough verification

Browser game-loop simulations advanced the actual sector update in 50 ms steps, using the in-game switch-toggle logic to establish the routes. Every run reached sector completion with all thermopiles charged, all doors open, and no thermal blackout.

| Sector | Clear time | Integrity | EMP pulses | Floodgate surges |
| --- | ---: | ---: | ---: | ---: |
| 1 - Upper Weir | 24.9 s | 97% | 1 | 1 |
| 2 - Braided Basin | 39.7 s | 80% | 4 | 5 |
| 3 - Silt Locks | 24.9 s | 84% | 3 | 4 |
| 4 - Hydra Core | 36.3 s | 76% | 4 | 6 |

Sectors 2 and 4 were allowed to run through all floodgates' initial surge cycles before routing to completion; later surges account for the additional counts.
