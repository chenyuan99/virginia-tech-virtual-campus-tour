# Unity Web parity experiment

This project tries Unity as the renderer for the existing browser tour. It reads the checked-out campus, so the same importer works with different revisions of the model. It does not deploy anything. The regular Vercel preview still runs the original renderer.

## Run it

Use Node 22 or newer and Unity 6.3 (project version 6000.3.30f1) with Web Build Support. Run commands from the repository root.

1. Run `node unity/prepare.cjs`. It creates the editor inputs in `unity/Source` and the browser client in `unity/Preview`.
2. Open the **unity** folder in Unity Hub. Use the Built-in Render Pipeline, switch the active build profile to **Web**, and select **Tour → Import campus**.
3. Inspect `Assets/Generated/Tour.unity` in Play mode. Tab cycles through the 12 approach cameras. Use WASD to fly, Q/E to descend or rise, arrows to look, Shift for speed and T for night. The editor camera is for inspection. The web client handles walking and collision.
4. Select **Tour → Build web preview**. It builds the saved generated scene into `unity/Builds/Campus`. After changing the campus inputs, repeat preparation and import before building.
5. Stop the regular dev server if it is running. Run `node unity/preview.cjs` and open [the Unity preview](http://127.0.0.1:4397/). Press **F** while walking to confirm the renderer label says **Unity Web**. Use the local server to include the tour interface and the weather route. Opening Unity's standalone build index skips the browser integration.

For local Walk Together testing, run `cd worker && npx wrangler@4 dev --local --ip 127.0.0.1 --port 8787` in another terminal. Use two browser windows at the loopback address above. The preview uses the same local storage origin as the standard dev server. Use a separate profile for isolated test progress.

## What is shared

| Area | Implementation |
| --- | --- |
| Campus | The converter reads the four existing binaries, swaps height and forward axes, and preserves all five coordinate layers, lamp positions and detail ranges. |
| Unity assets | Import creates a campus prefab with five layer groups, shared materials, lamp halos and a camera scene. Try changing **Shared tint** on the North material in Play mode. Tiles contain baked geometry. The importer cannot recover individual building, window or stone assets. |
| Browser | The existing map, saves, controls, Motion look, guidance, sky, clock, weather and multiplayer client stay in JavaScript. Preparation extracts projection and navigation from the same source as the original client. |
| Bridge | The Web plug-in reads a 104-float frame and up to three packed visitor meshes. It skips unchanged frames. Unity applies camera pose, seasonal colors, lighting, shadow maps and snow in the built-in renderer. |
| Limits | The Unity preview requires a Web build and a server. The original software fallback and single-file offline export remain available in the regular tour only. |

Import regenerates files under `Assets/Generated`. Keep hand-authored work outside this folder. The local build disables Unity file compression to simplify serving and diagnostics. Its transfer size will differ from a compressed deployment.

## Validation

Run `node unity/verify.cjs` or `npm test`. These use a temporary directory, check every vertex and metadata channel, walk all 12 routes, compare detail counts at each stop, and exercise the JavaScript plug-in with a mock player and server fixtures. No Unity license or cloud service is involved in these checks.

A real Unity build is still required for the following comparisons.

- Compare the same hour, season and camera at Burruss, D2 and Lane Stadium. Check the night lighting, snow cover and both staircases.
- At Lane Stadium, choose Clear and switch from Day to Night. The sky above the scoreboard should change from a daylight gradient to stars. Unity 6000.3 clears the output alpha after rendering, so the preview bridge skips that opaque alpha-only clear on the player's default framebuffer. Recheck this when upgrading Unity.
- Check touch input, camera drag, map navigation, progress reload and motion permission on a secure mobile origin.
- Confirm both visitors see each other, including their coat colors, approach animation and departure.
- Record cold transfer size, time to first controllable frame, memory and frame rate on the same device and resolution. Check the browser console for WebGL errors.
