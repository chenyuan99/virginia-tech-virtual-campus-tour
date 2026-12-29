# Virginia Tech Virtual Campus Tour

[**Start walking →**](https://virginia-tech-virtual-campus-tour.vercel.app/) · [**Play on Patch**](https://patch.gg/play/yuanc/virginia-tech-virtual-campus-tour) · [Read the implementation walkthrough on Medium](https://yuanchentech.medium.com/how-i-built-a-walkable-virginia-tech-campus-in-the-browser-cb4f070d6224)

Cross the Drillfield through four seasons, climb the steps to D2, or take a night walk to Lane Stadium. The clock and lighting follow local time in Blacksburg, Virginia (Eastern time, including daylight saving). Your device supplies the time, even offline. Tap the clock to hold a moment or preview a different hour. **Night walk** starts at 10 PM. Select **Back to live** to return to the current campus time.

![Autumn trees framing Burruss Hall across the Drillfield](web/hero.webp)

This is an independent, stylized model of Virginia Tech in Blacksburg, Virginia. It is unaffiliated with the university. Buildings, paths and distances are approximate.

## Other community projects

- [Next Stop, Lah!](https://busdriver.sg/) — Drive a bus through central Singapore.
- [Charlottesville Roam](https://charlottesvillesimulator.com/) — Explore Charlottesville, Virginia, in 3D.
- [Pine Bay Airfield](https://pinebay.znaaron.com/) — Direct air traffic from the control tower.

## The campus through the year

The tour follows the calendar in Blacksburg. Spring starts March 1, summer June 1, autumn September 1 and winter December 1. Trees leaf out and shed their canopies at different times. Spring brings blossoms, the summer lawns turn deep green, and leaves turn amber and crimson in autumn. In winter the lawns go dormant, the evergreens keep their needles and bare branches cast narrower shadows.

The start screen follows the same calendar with drifting petals, summer clouds, autumn leaves and a snowy winter Drillfield. The winter scene always shows snow. Once you start walking, the weather and snow cover follow campus conditions.

Open the clock with **T** and use the season menu to preview any season. Choose **Live** to follow today’s date. The season, clock and weather controls are independent. The seasonal foliage is an illustration of the annual growth cycle.

### Burruss Hall webcam

On the campus map, select **Burruss Hall → Live cam**. From the Drillfield, face the tower within 76 meters and tap **Live cam** or press **C**. The viewer pauses your walk and loads [Virginia Tech’s webcam](https://www.weremember.vt.edu/burruss_webcam.html) through YouTube only when you open it. Close the viewer to resume. Standalone and offline copies offer external links instead of an embedded player.

### Snow cover

Lawns, trees and roofs collect snow at different rates. Cold ground holds snow after a storm, while warm air and rain melt it. The clock panel shows simulated lawn cover from 0 to 100%. This is a game estimate based on weather reports, not a measurement of snow depth.

Try **T → Weather → Snow** for a heavy storm with wind gusts and an accelerated buildup. Choose **Clear** or **Rain** to watch the thaw. One second in the preview models four minutes of weather. **Live** restores the local snow state. Previews never change the saved snow or the walk.

The browser stores the snow depths and latest weather checkpoint in a separate localStorage entry. When you return, the tour replays up to 72 hours of station reports. Each observation drives at most one hour of simulated weather. If reports go missing for longer, the remaining snow slowly fades over three days.

### Live weather and saved walks

Tap the clock or press **T** to see the weather and observation time at [Virginia Tech Airport (KBCB)](https://forecast.weather.gov/data/obhistory/KBCB.html). The tour checks every five minutes. Cloud cover changes the light, low visibility softens distant scenery, and wind carries rain and snow across the view. Pick a weather preview or choose **Live** to follow the station again. The time and weather controls work independently.

The tour stores discovered landmarks, your position, viewing direction and guidance target in this browser’s `localStorage`. Choose **Resume walking** after a reload. **Pause → Start over** asks before clearing progress. Time, season and weather return to live mode on each visit. Your walk stays on this device. The tour works without storage if your browser blocks it.

## Explore

The circular minimap at the lower left turns with your heading. The white arrow marks your position, **N** marks geographic north, and the gold diamond points toward your selected stop. Nearby friends appear in their jacket colors. Tap the minimap or press **M** to open the campus map, pick a stop and choose **Guide me** for directions or **Go nearby** to jump close to the landmark.

| Action | Keyboard and mouse |
| --- | --- |
| Walk | W A S D or ↑ ↓ |
| Look around | Drag, Q E or ← → |
| Run | Hold Shift |
| Map · Clock · Frame rate | M · T · F |
| Pause | Esc or P |

On a phone, use the left joystick to walk, swipe to look around and tap the walking figure to run.

On supported phones, tap **Motion** above the running button and allow motion access if prompted. Turn or tilt the phone to look around. Swipe to adjust the view at any time. Tap **Motion** again to turn it off. Motion starts off, requires a secure context (use HTTPS on a phone), and only affects the camera. Sensor readings stay on the device.

The twelve stops are the April 16 Memorial, Burruss Hall, Patton Hall, War Memorial Pylons, Newman Library, War Memorial Hall, Williams Hall, Pamplin Hall, D2 at Dietrick Hall, Cassell Coliseum, Lane Stadium and English Field.

### Burruss Hall and Hokie Stone

Choose **Burruss Hall → Go nearby** for a view of the twin towers across the memorial. Walk up the stairs to see the lettering, lanterns and pointed arches. Look for the same mix of gray, buff and pink stone on the fronts of Williams, Patton and Pamplin.

These daylight comparisons use the tour’s software renderer with the same camera on both sides. The earlier model is on the left and the current model is on the right.

![Burruss towers before and after the masonry and window details](docs/burruss-angle.webp)
![Burruss entrance before and after the stonework, lettering and door details](docs/burruss-detail.webp)

### Academic stops

Choose **Go nearby** and walk toward the maroon sign to discover each building. Both stops are exterior visits. These daylight views use the tour’s software renderer.

| [Pamplin Hall](https://www.vt.edu/about/locations/buildings/pamplin-hall.html) · Stop 8 | [Patton Hall](https://www.vt.edu/about/locations/buildings/patton-hall.html) · Stop 3 |
| --- | --- |
| ![Pamplin entrance behind Williams Hall](docs/pamplin.webp) | ![Patton entrance facing the Drillfield](docs/patton.webp) |
| Follow the path behind Williams Hall to the Pamplin College of Business. | Find Civil and Environmental Engineering on Drillfield Drive, east of Burruss Hall. |

## Walk Together

Choose **Walk Together** on the title screen or pause menu. Pick a jacket preference and create a walk, then copy the invitation link. A friend opens it and chooses **Join walk**. Up to four people can join. Select the group count to invite others, meet a friend or leave. The map shows each friend's color. If a jacket is taken, another color is assigned.

Keep the invitation private. Anyone with the link can join while someone remains connected. The link uses a random 128-bit room key in the URL fragment. The room server receives that key in the WebSocket path, a color preference, and virtual campus coordinates and heading. It gets no real-world location, raw motion readings, name or saved progress. Hosting providers may process connection metadata. Only positions are shared. Each visitor controls their own time, weather and progress.

Rooms close when the last connection leaves. Going to the title screen disconnects, as does leaving the page hidden for a minute. A dropped connection returns you to solo play. Open the invitation again to rejoin an active walk. The downloadable offline tour stays solo.

### Free room server

The [Worker](worker/rooms.mjs) runs on **Cloudflare Workers Free** with one SQLite-backed Durable Object per active room. Verify the account is on Free in Workers plans before deploying. The deployment setting `FREE_PLAN_CONFIRMED` records that manual check, it cannot query or enforce billing. Do not deploy to a paid account. If the account changes plans, disable the Worker first. There are no paid fallback services, database writes, alarms or automatic reconnect loops. Free quotas are account-wide. When exhausted, group connections can fail until the daily reset. See [Cloudflare pricing and limits](https://developers.cloudflare.com/durable-objects/platform/pricing/).

The browser sends changed poses at most four times a second. Server-side rate limiting bounds broadcasts. The Worker uses hibernating sockets and per-socket attachments for membership and last positions. Invitation links provide access, not verified identity. Origin checks restrict browser access but do not prevent a custom client consuming free quota.

For local testing, run `npm start` and, in a second terminal, `cd worker && npx wrangler@4 dev --local --ip 127.0.0.1 --port 8787`. Use **http://127.0.0.1:4397/** in separate browser windows. Verify movement, map markers, meeting a friend, a rejected fifth guest and solo fallback after stopping Wrangler. Deployment uses the `worker/` root and `npx wrangler deploy`. The Worker accepts the production tour and this feature branch’s exact Vercel preview origin, plus loopback in local development. Forks should replace the public hostname in `web/together.js` and the origin in `worker/rooms.mjs` before use.

## Run locally

For live weather, run the local server with Node.js 22 or newer. No API key or package installation is needed.

```sh
git clone https://github.com/chenyuan99/virginia-tech-virtual-campus-tour.git
cd virginia-tech-virtual-campus-tour
npm start
```

Open [localhost:4397](http://127.0.0.1:4397/). To take the tour offline, run `python3 tools/offline.py` and open the resulting `Virtual Campus Tour.html` directly. A static host can serve `web/` on its own. Offline and static copies have weather previews and a default sky. Keep the four `.bin` files together because the client unpacks them.

[The weather endpoint](api/weather.js) reads a fixed station from the [NOAA Aviation Weather Center](https://aviationweather.gov/data/api/) and falls back to the [National Weather Service](https://api.weather.gov/stations/KBCB/observations/latest). It never requests the player’s location. The current report must be less than 90 minutes old. Older observations are used only for snow history. The walk remains playable during outages.

The bottom of the start screen shows the commit date and last four characters of the full Git hash, for example `2026.12.28.b1c4`. The local server reads the commit at startup. Restart it after committing. Run `npm run build:version` to export a labeled static copy to `dist/web/`. Patch and offline exports also add the label automatically from a Git checkout.

### Deploy with Vercel

Push to `main` to update the [live tour](https://virginia-tech-virtual-campus-tour.vercel.app/). Vercel copies `web/` to `dist/web/`, stamps the start screen and runs `api/weather.js` as a serverless function. If only the deployment SHA is available, the date uses the UTC build day. Include regenerated assets in the same commit as changes to their sources. The GitHub Actions checks run separately.

For a fork, import the repository into Vercel with the repository root as the project root. [vercel.json](vercel.json) selects the static output and skips dependency installation.

### Standalone tour for Patch

Run `npm run build:patch` to rebuild `dist/patch/` from the checked-in browser assets. This directory is replaced on each build. The tour runs solo with all twelve stops, local saves where storage is available, the Blacksburg clock, seasons and simulated weather. It skips the weather API and omits the Walk Together client. The [credits and licenses](NOTICE.md) travel with the build.

Run these checks from the repository root with Node.js 22 or newer and Chrome installed. Set `CHROME_BIN` to Chrome's executable path to include the local browser test in `test:patch`. GitHub Actions runs it automatically.

```sh
npm run test:patch
npx @patchgg/cli validate
npx @patchgg/cli check
```

Use `npx @patchgg/cli check --serve` for a playable preview. Open the address it prints, start walking, travel with the map and try a snow preview. No Patch account is needed for these checks.

[patch.json](patch.json) selects the contents of `dist/patch/` and defaults to the private channel. Before the first release, [connect this GitHub repository](https://docs.patch.gg/repos#repos-on-github) with `pch connect` and confirm the Patch owner and project slug. The configured name assumes the GitHub username. Use a new version for each release. Building, testing and merging this branch do not publish to Patch.

## Change the tour

- [game.js](web/game.js) defines stops, arrival distances, movement, touch controls and the map. [sky.js](web/sky.js) handles the sky and time of day.
- [snow.js](web/snow.js) computes accumulation and melt. The scene exporter writes one byte per triangle to `snow.bin` to distinguish grass, roofs and the exposed upper surfaces of vegetation. Snow patches follow world coordinates in WebGL. The software renderer blends colors per triangle.
- [seasons.js](web/seasons.js) sets the calendar and palettes. The exporter stores a material code and brightness for each triangle in `seasons.bin`, ordered like `campus.bin`. Both renderers update the same vertex data. The shadow textures carry separate leaf-on and leaf-off masks in red and green.
- [world.js](web/world.js) loads geometry, draws the scene with WebGL and handles collisions. [raster.ts](tools/raster.ts) compiles to WebAssembly for mesh decoding and software rendering.
- [scene.py](tools/scene.py) and [shapes.py](tools/shapes.py) build the Drillfield in Blender. [south.py](tools/south.py) adds South Campus and the athletics district to the exported geometry. [academic.py](tools/academic.py) adds Pamplin Hall and both academic entrance signs to the combined model.

Run `npm test` with Node.js 22 or newer to compare mesh decoding, exercise the software renderer and check that all twelve stops are reachable. If you change the AssemblyScript renderer, run `npm ci --ignore-scripts`, then `npm run build` and `npm test`. The compiled module belongs in `web/raster.wasm`.

### Rebuild the campus

The scene generator includes its map inputs and runs offline once dependencies are installed. Tested on Linux with Blender 5.3 on the command line and Python 3.13. Install Liberation Serif Bold and Noto Sans Black. If your font files live elsewhere, set `SERIF_FONT` and `NOTO_FONT` to their absolute paths.

```sh
python3.13 -m venv .venv
source .venv/bin/activate
python -m pip install -r tools/requirements.txt
python tools/rebuild.py
```

Open `generated/Drillfield.blend` to edit the scene or `generated/campus-web.blend` to inspect the export model. Save manual edits outside `generated/` because the next run replaces these files. South Campus is added after the Blender export.

The final Blender pass in [burruss.py](tools/burruss.py) uses [hokie_stone.py](tools/hokie_stone.py) to generate repeatable stone courses. The tour loads these faces from the existing campus mesh. Distant views omit the fine stonework. Open `generated/Burruss.blend` for an editable close-up of the exported facade with separate layers for the structure, tower details, portal, masonry and stairs. Change the scripts to persist edits across rebuilds. The title artwork is rendered before this pass.

- `python tools/rebuild.py --publish` rebuilds and copies geometry, maps, lighting and collision data into your local `web/` folder. Run `npm test` afterwards.
- `python tools/rebuild.py --render-seasons` renders the spring, summer and winter title scenes in `generated/`. Add `--publish` to update the WebP files along with the other web assets.
- `python tools/rebuild.py --render-cover` also renders `generated/hero.png` with Cycles. Convert it to WebP to replace `web/hero.webp` if desired. The northern map artwork is supplied in `tools/data/north.webp`.

## Contributing

Issues and pull requests are welcome. For visual changes, include the nearest landmark, time of day and a screenshot. For route changes, check the walk from the Drillfield as well as the map shortcut.

## License and credits

Original code and artwork are available under the [MIT License](LICENSE). Campus layout © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). See [third-party notices](NOTICE.md) for the map data, font licenses and redistribution details.
