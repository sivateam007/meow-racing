# Meow Open City — Gemini Patch Procedure

This file contains the **exact step-by-step prompts** used to improve the game.
Follow the steps in order. Never ask Gemini to rewrite a whole file.

---

## Ground rules (send once at the start of every new Gemini chat)

> I am working on a GTA-style browser game called Meow Open City.
> Reply with **SURGICAL PATCHES ONLY — never whole-file rewrites**.
> Each patch must be in its own code block with a `LABEL PATCH n — file — what to do` heading above it.
> Output only the patch code: no explanation, no ellipsis (`...`), no placeholder classes.
> Before writing code, read the real structure I give you. Never invent method names, IDs, or imports.
> The game is played mostly on **phones in landscape**, so every change must stay mobile-first.
> End your reply with `=== PATCHES COMPLETE ===`.

After Gemini replies:

1. Download every code block (Gemini's **Download code** button).
2. Apply patches one at a time with a targeted edit/insert — never overwrite whole files.
3. Fix mojibake: Gemini downloads can be mis-decoded as Windows-1252. Run the repair script if needed.
4. Validate: `node --check js/<file>.js` for every changed JS file.
5. Start the server (`npm start`) and open `http://localhost:3000/?v=<unique>` to bypass cache.
6. Check the browser console for errors (`browser.console`, level `error`).
7. Commit and push only after all checks pass.

---

## Step 1 — Remove the bridges

> LABEL PATCH 1 — world.js — DELETE-ONLY.
> Remove the line `this._buildBridges();` from `buildCity()`. Keep `_buildTerrain()` and all other calls.
> Do not output whole file. Output only the exact line to delete.

**Acceptance:** no bridge decks or pillars in the 3D world; all roads stay flat and connected.

---

## Step 2 — Mobile landscape layout (buttons must never cover HUD)

> LABEL PATCH 1 — index.html — REPLACEMENT for the `.hud-top-left` block.
> Keep the minimap and the COINS/FUEL chips. After the chips row, add a flex row with the existing
> `#touch-taxi` and `#touch-shop` buttons. Use class `hud-action-row`.
>
> LABEL PATCH 2 — index.html — REPLACEMENT for the `.hud-top-right` block.
> Keep combo, health, LEVEL chip and speedometer. After `.top-speedo`, add
> `<div class="hud-action-row hud-action-row-right">` with the existing `#touch-pause` button.
>
> LABEL PATCH 3 — index.html — DELETE-ONLY: remove the old `.touch-group-actions` div from `.touch-controls`.
>
> LABEL PATCH 4 — css/style.css — ADD-ONLY: `.hud-action-row { display:flex; gap:8px; pointer-events:none; }`,
> `.hud-action-row-right { justify-content:flex-end; }`, `.hud-action-row .touch-btn { pointer-events:auto; }`.
> Also make `.minimap-card` and `.minimap` `border-radius:50%` and 132px square.
> Keep the existing landscape media queries.

**Acceptance:** buttons flow *after* their HUD groups. Follow the DOM instead of using fixed `top` values,
so they can never overlap the map, coins/fuel, or speedometer on any screen size.

---

## Step 3 — Normal driving speed

> LABEL PATCH 1 — config.js — REPLACEMENT for these CAR_CFG values only:
> `accel: 18`, `reverseAccel: 12`, `brakeDecel: 30`, `coastDecel: 9`,
> `maxSpeed: 30`, `reverseMaxSpeed: 12`, `driftMaxSpeed: 27`.
> Output only those lines. No other config changes.

**Acceptance:** one tap of GAS no longer rockets away; top speed is about 108 km/h for a sedan.

---

## Step 4 — Calm police

> LABEL PATCH 1 — world.js — REPLACEMENT inside `_spawnPolice()`:
> `targetCount = clamp(Math.floor(wantedLevel) - 1, 0, 3)` so 1 star = no cops, 2 stars = 1 cop, etc.
>
> LABEL PATCH 2 — world.js — REPLACEMENT inside `_updatePolice()` for the steering/speed lines:
> turn rate `safeDt * 2.2`, and `targetSpeed = dist > 60 ? 12 : dist > 12 ? 18 + wantedLevel : 8`,
> lerp factor `safeDt * 2`.
>
> LABEL PATCH 3 — config.js — REPLACEMENT: `wantedDecay: 0.12`.

**Acceptance:** 1 wanted star shows no police; stars decay in about 8 seconds each.

---

## Step 5 — Circular radar minimap that follows the player anywhere

> LABEL PATCH 1 — game.js — REPLACEMENT for `_updateMinimap()`.
> Requirements: canvas is a circle. Center the view on the car at all times, with `range = 170`
> world units visible in each direction. Use `toX(wx) = cx + ((wx - car.x)/(range*2))*w`,
> `toY(wz) = cy + ((wz - car.z)/(range*2))*h`. Clip drawing to a circle with `ctx.arc(...); ctx.clip()`.
> Draw in order: dark background, street grid, fuel stations (`F` squares), taxi/race route
> (animated dashed line, pulsing marker with `P`/`D`/`R`), traffic dots, player arrow fixed at center,
> circular border, and an `N` compass at top. Never clamp the car to the city square.
> Keep all existing IDs and imports. Output ONLY the complete method.

**Acceptance:** the map is a circle, follows the car outside the city, and always shows the objective.

---

## Step 6 — Persistent player profile (levels and data via local storage/cookies)

> LABEL PATCH 1 — new file js/cityStorage.js — CREATE.
> Export `CityStorage` with a versioned schema (`meowOpenCity.v1`), sanitized defaults,
> localStorage with in-memory fallback for private mode. Fields: `coins`, `ownedVehicles`,
> `currentVehicle`, `layout`, `xp`, `level`, `totalDistance`, `faresEarned`, `faresCompleted`,
> `racesWon`, `bestTimeSec`, `lastPlayed`. Methods: `get`, `save`, `reset`, `addCoins`, `addXp`,
> `unlockVehicle`, `setLayout`, `addDistance`, `addFare`. Level curve: `floor(sqrt(xp/120)) + 1`.
> Output only the file.
>
> LABEL PATCH 2 — game.js — ADD-ONLY: import `{ CityStorage } from './cityStorage.js'`.
>
> LABEL PATCH 3 — game.js — REPLACEMENT for the coin/profile lines in the constructor.
> Restore `coins`, `level`, `ownedVehicles`, `currentVehicle`, `controlLayout` from `CityStorage.get()`.
>
> LABEL PATCH 4 — game.js — REPLACEMENT for the localStorage load in `startGame()`.
> Use `CityStorage.get()` and apply `this.car.setVehicleType(this.currentVehicle)`.
>
> LABEL PATCH 5 — game.js — REPLACEMENT for the `[data-vehicle]` handler's save call.
> Use `CityStorage.unlockVehicle(vType)` instead of raw localStorage.
>
> LABEL PATCH 6 — game.js — REPLACEMENT inside `_applyLayoutPreset()` save line. Use `CityStorage.setLayout(chosen)`.
>
> LABEL PATCH 7 — game.js — REPLACEMENT inside `_endFare()` payout block.
> Use `const p = CityStorage.addFare(farePaid); this.coins = p.coins; this.level = p.level;`.
> Remove the old `this.coins += fare` line in `_loop()` so coins are not counted twice.
>
> LABEL PATCH 8 — game.js — ADD-ONLY inside `_loop()` after `this.world.update(...)`:
> accumulate distance between frames into `this._distanceAccum`; every 60 m call
> `CityStorage.addDistance(...)` and refresh `this.level`.
>
> LABEL PATCH 9 — index.html — REPLACEMENT for the LEVEL chip: `<span class="chip-label">LEVEL</span>`
> and `<span id="hud-level" class="chip-value">LV 1</span>`.
>
> LABEL PATCH 10 — game.js — ADD-ONLY in `_updateHud()`: set `#hud-level` to `LV ${this.level}`.

**Acceptance:** coins, unlocked vehicles, layout, level and XP survive a full page reload.
Private mode must not throw errors.

---

## Step 7 — Visuals and natural buildings

> LABEL PATCH 1 — world.js — ADD-ONLY method `_addStreetDetails()`.
> Along `this.streetCoords` add lamp posts with warm emissive bulbs, street trees, benches,
> bus-stop shelters with glass, trash bins and crosswalk stripes at intersections. Share materials,
> cap at ~180 objects, add to `this.cityGroup`. Also add `this._addStreetDetails();` at the end of `buildCity()`.
>
> LABEL PATCH 2 — world.js — REPLACEMENT for `_buildNaturalHomes()`.
> Varied pastel facades, gabled roofs from two rotated boxes, chimneys, porches with columns,
> fenced yards with grass and flower boxes, driveways, warm emissive windows. Up to 130 homes.
>
> LABEL PATCH 3 — world.js — REPLACEMENT for `_decorateBuildings()`.
> Balconies with railings, rooftop AC units, water tanks, antennas, neon signs, warm window strips.
>
> LABEL PATCH 4 — game.js — REPLACEMENT for the lighting section in `_initScene()`.
> Hemisphere(0xbfe3ff, 0x64748b, 1.25), sun Directional(0xfff4e0, 1.65), 2048 shadow map,
> shadow camera d=90, sun position (60,95,50). Keep `this.hemiLight` as the variable name.
>
> LABEL PATCH 5 — effects.js — REPLACEMENT for `setDayNight(t=0)`.
> Interpolate sky, fog, sun color/intensity and hemisphere intensity between day/night palettes.
>
> LABEL PATCH 6 — css/style.css — ADD-ONLY subtle `body::after` vignette and glow on `.hud-chip`.

**Acceptance:** street lamps, trees, crosswalks and bus stops visible; homes have pitched roofs,
porches and gardens; softer lighting/shadows; zero console errors; no frame-rate collapse.

---

## Step 8 — 25-vehicle free garage + missions and levels

> LABEL PATCH 1 — config.js — ADD-ONLY: 20 new `VEHICLE_TYPES` entries (hatchback, wagon,
> minivan, roadster, rally_car, drift_car, limousine, grand_tourer, suv_luxury, pickup,
> tow_truck, box_truck, ambulance, fire_truck, swat_van, cement_mixer, dump_truck,
> cruiser_bike, dirt_bike, sport_bike) and replace `SHOP.stock` with all 25 keys.
>
> LABEL PATCH 2 — index.html — REPLACEMENT for `#shop-panel-vehicles`: category tabs
> (ALL/EVERYDAY/SPORTS/LUXURY/UTILITY/EMERGENCY/HEAVY/BIKES) and scrollable rows of
> `data-vehicle` / `data-category` FREE buttons for all 25 vehicles.
>
> LABEL PATCH 3 — css/style.css — ADD-ONLY compact landscape shop strip styling.
>
> LABEL PATCH 4 — game.js — ADD-ONLY: import `VEHICLE_TYPES`, use `Object.keys(VEHICLE_TYPES)`
> for the free check, wire `[data-category]` tab filtering.
>
> LABEL PATCH 5 — config.js — ADD-ONLY: `MISSION_LIST` (12 jobs: cruise, taxi, delivery,
> survive, sprint with minLevel 1-10, rewards and XP) and `LEVEL_TITLES` array.
>
> LABEL PATCH 6 — cityStorage.js — ADD-ONLY `missionsCompleted` and `activeMission` fields.
>
> LABEL PATCH 7 — index.html — ADD-ONLY `#touch-missions` (JOB) button and `#mission-panel`
> overlay with `#mission-list` and `#mission-level`.
>
> LABEL PATCH 8 — game.js — ADD-ONLY methods `_openMissions`, `_startMission`,
> `_updateMissions`, `_completeMission`, `_missionText`, plus marker helpers. Wire button,
> HUD text and `_loop()` call. Priorities: TAXI > ACTIVE MISSION > RACE > DEFAULT.
> Fix double-count: `this.coins = CityStorage.get().coins` after rewards, never `+ reward` again.

**Acceptance:** 25 free vehicles selectable; 12 jobs across 5 types, locked by level,
replayable at reduced reward; coins/XP/missionsCompleted survive reload; zero console errors.

---

## Step 9 — GTA-SA-style graphics polish

> LABEL PATCH 1 — game.js — REPLACEMENT for renderer setup in `_initScene()`.
> Use `outputColorSpace = SRGBColorSpace`, pixel-ratio cap 1.75, `toneMappingExposure = 1.28`,
> `useLegacyLights = false` when available. Keep `WebGLRenderer`/variable names.
>
> LABEL PATCH 2 — world.js — REPLACEMENT for `_buildWindowTextures()`.
> Richer procedural facades: wall gradients, window frames/mullions, varied lit colors,
> blinds/curtains, grime strips and AC ledges. Keep 4 palettes and `_windowTextureCache`.
>
> LABEL PATCH 3 — world.js — ADD-ONLY `_buildRoadDetails()`.
> Bounded (~260) asphalt patches, cracks, manholes, parking bays, arrows, curbs. Call at end of `buildCity()`.
>
> LABEL PATCH 4 — world.js — ADD-ONLY `_buildSkyDome()`.
> Gradient sky sphere with BackSide ShaderMaterial, sun disc, 4 cloud sprites. Call at end of `buildCity()`.
>
> LABEL PATCH 5 — css/style.css — ADD-ONLY subtle `body::before` color grading (contrast/saturate),
> pointer-events none, mobile landscape safe.
>
> LABEL PATCH 6 — effects.js — small `setDayNight()` changes: fog density lerp(0.0044,0.0032,daylight)
> and emissive lerp(1.75,0.22,daylight).

**Acceptance:** visibly richer windows/road/sky, no shader or console errors, FPS stays playable.

---

## Step 10 — Pizza delivery jobs

> LABEL PATCH 1 — config.js — ADD-ONLY `PIZZA` config (shopCount 3, pickup/deliver radius 12,
> orderTime 40, tipPerSecond 0.8, minTip 3) and 3 `type:'pizza'` missions in `MISSION_LIST`
> (orders 1/3/5, minLevel 1/3/6).
>
> LABEL PATCH 2 — world.js — ADD-ONLY `_buildPizzaShops()` with 3 storefronts on **block interiors**
> (never roads), neon PIZZA sign, glowing ring, `this.pizzaShops[]`, colliders passed through
> `_clearRoadColliders()`. Call at end of `buildCity()`.
>
> LABEL PATCH 3 — game.js — ADD-ONLY `_clearPizzaMarker`, `_makePizzaMarker`, `_setPizzaTarget`,
> `_startPizzaJob`, `_pizzaText`, `_updatePizzaJob`, `_endPizzaJob`. Loop: pickup at restaurant →
> timed delivery → tip from remaining time → next order chains to nearest shop.
>
> LABEL PATCH 4 — game.js — branch `type:'pizza'` in `_startMission`, `_updateMissions` and
> `_missionText`; call `_updatePizzaJob()` from `_loop()`.
>
> LABEL PATCH 5 — index.html / css — ADD-ONLY `#pizza-hud` chip (`PICKUP 1/3 • 24s • TIP $18`).
>
> LABEL PATCH 6 — cityStorage.js — ADD-ONLY `deliveriesCompleted` and `bestPizzaRun`.

**Acceptance:** 3 pizza jobs in the panel, shops never on roads, tips decay with time,
multi-order chains work, rewards paid once, progress persists, zero console errors.

---

## Step 11 — Continuous delivery mode + night glow

> LABEL PATCH 1 — game.js — REPLACE the `#touch-delivery` handler with a toggle:
> `deliveryMode` on/off, toasts `DELIVERY MODE ON/OFF`.
>
> LABEL PATCH 2 — game.js — ADD `_startContinuousDelivery()`, `_stopContinuousDelivery()`,
> `_updateContinuousDelivery(dt,carPos)` and `_continuousText(pos)`. Endless shop → dropoff →
> next shop chain, tip from remaining time, `CityStorage.addCoins(tip)` and
> `save({deliveriesCompleted})`. Fix double-count: `this.coins = CityStorage.get().coins`.
>
> LABEL PATCH 3 — game.js — call `_updateContinuousDelivery()` from `_loop()`.
>
> LABEL PATCH 4 — game.js — in `_updateHud()`, show `_continuousText()` in `#pizza-hud`
> when `deliveryMode` is active; hide the chip when neither mode is active.
>
> LABEL PATCH 5 — world.js — ADD `_addNightGlow()` / `_updateNightGlow(dayLight)`:
> additive sprites on lamp bulbs and neon/emissive meshes, capped at 180 for mobile FPS.
> Call at end of `buildCity()` and inside `_updateDayNight()`.

**Acceptance:** DELIVERY toggles endless orders, tips and counters persist, HUD shows
`PIZZA SHOP 34m • 75s • $141`, night glow appears after dark, zero console errors.

---

## Step 12 — NOS controls + professional city look

> LABEL PATCH 1 — index.html — REPLACE `#touch-drift` with `#touch-nos` (label NOS);
> ADD-ONLY `#hud-nitro` chip.
>
> LABEL PATCH 2 — config.js — REPLACE `INPUT.drift` with `INPUT.nos = ['Space','ShiftLeft']`.
>
> LABEL PATCH 3 — game.js — rename touchInput.drift to nos, generic touchMap id `touch-nos`,
> `_readInput()` returns `nos`, idle input uses `nos:false`, `_updateHud()` writes `NOS n%`.
>
> LABEL PATCH 4 — car.js — ADD `this.nitro=100`; in `update()` drain 28/s while NOS held,
> regen 9/s, `boosting` multiplies acceleration 1.9x and top speed 1.4x. Drift disabled.
>
> LABEL PATCH 5 — config.js — `blocksPerSide:16`, `fogDensity:0.0014`,
> skyline 470–620 (outside new city).
>
> LABEL PATCH 6 — world.js — REPLACE facade palettes with realistic architectural tones
> (concrete, brick, sandstone, limestone, glass, terracotta, cream, charcoal, stone, teal).
>
> LABEL PATCH 7 — world.js — widen `_buildGreenDistricts()` suburbs and add fenced yards;
> ADD `_buildCityGardens()` and `_enhanceRoads()` with shared geometries, skip reserved
> pizza/fuel blocks, call both from `buildCity()`.
>
> LABEL PATCH 8 — css/style.css — NOS button/gauge styling and subtle cinematic grading.

**Acceptance:** NOS visibly boosts and drains/returns, HUD tracks nitro; facades look
architectural not candy-coloured; more houses/gardens; extended city with no console errors.

---

## Step 13 — Realistic materials, night windows and cinematic sky

> LABEL PATCH 1 — world.js — store `this.groundMat`, `this.cityPadMat`, `this.sidewalkMat`
> when creating those materials (declare the store AFTER `sidewalkMat`).
>
> LABEL PATCH 2 — world.js — ADD `_applySurfaceMaterials()`: procedural asphalt + pavement
> canvas textures with repeat wrapping, bump map for asphalt, assign to stored materials.
>
> LABEL PATCH 3 — world.js — building materials get `emissive:0xffffff`, `emissiveMap:tex`,
> `emissiveIntensity:0`, pushed to `this._buildingMats`; `_updateDayNight()` sets intensity
> `lerp(0.85,0,dayLight)` so windows light up at night.
>
> LABEL PATCH 4 — world.js — sky shader gets `horizonColor` and `sunDir` uniforms, three-stop
> gradient plus soft sun glow; update both colours in `_updateDayNight()`.
>
> LABEL PATCH 5 — world.js — ADD `_addGroundAO()`: capped fake contact shadows under tall
> buildings using one shared radial gradient material.
>
> LABEL PATCH 6 — css/style.css — subtle film-grain overlay via data-URI SVG noise.

**Acceptance:** textured roads/pavement, windows glow at night, horizon gradient + sun glow,
no shader errors, mobile FPS acceptable.

---

## Step 14 — Professional mobile control layout

> LABEL PATCH 1 — index.html — REPLACE `.touch-controls` with two ergonomic pods:
> `.drive-pod-left` containing `.steering-ring` with #touch-left/#touch-right (◀/▶),
> and `.drive-pod-right` containing `.pedal-cluster` with #touch-nos (pill), #touch-brake, #touch-gas.
> All IDs preserved (game.js touchMap binds by ID).
>
> LABEL PATCH 2 — css/style.css — glassmorphic pods with backdrop blur, CSS size variables,
> 78px steering buttons, 92px GAS gradient, 68px REV, NOS pill, pressed scale/glow states.
>
> LABEL PATCH 3 — css/style.css — landscape + safe-area responsive scaling, pods never overlap HUD.
>
> LABEL PATCH 4 — css/style.css — `body[data-layout]` presets scale pods via CSS variables.
>
> LABEL PATCH 5 — css/style.css — HUD action buttons get compact pill styling with category dots.
>
> LABEL PATCH 6 — index.html — add `#control-hint` to HELP panel.

**Acceptance:** left thumb steers, right thumb uses pedals/NOS; no overlap with minimap or
HUD chips; SPD label stays on one line; zero console errors.

---

## Step 15 — Slide steering and detailed vehicle models

> LABEL PATCH 1 — index.html — REPLACE `.steering-ring` with #steer-slider/#steer-knob
> plus the existing #touch-left/#touch-right buttons.
>
> LABEL PATCH 2 — game.js — ADD pointerdown/move/up slider binding in `_bindEvents()`:
> normalized x in -1..1 into `this.touchInput.steer`, knob transform, reset on release.
> `_readInput()` returns `steer` (car.js already supports numeric `input.steer`).
>
> LABEL PATCH 3 — css/style.css — slider track/knob styling, glow, safe-area/landscape rules.
>
> LABEL PATCH 4 — car.js — REPLACE generic body/cabin block in `setVehicleType()` with
> realistic car silhouette (hood, windshield, boot, bumpers, lights, grille, mirrors, arches)
> and a distinct bike silhouette (frame, fairing, seat, handlebars, rider).
>
> LABEL PATCH 5 — world.js — REPLACE the bike branch in `_createVehicleMesh()` with a
> detailed bike (tyres, frame, tank, seat, handlebars, headlight, rider, helmet).

**Acceptance:** dragging slider steers, release recenters; pods do not overlap HUD/minimap;
player car and bikes have distinct detailed silhouettes; zero console errors.

---

## Step 16 — Full map, city train loop, high-detail people and cars

> LABEL PATCH 1 — game.js — REPLACE `_updateMinimap()` with a rectangular full-city map
> (span = WORLD_CFG.gridSpan), no circular clip; draw streets, blocks, fuel/pizza/station/airport
> icons, objective dashed route, objective ring, traffic and player arrow.
>
> LABEL PATCH 2 — css/style.css — REPLACE `.minimap-card` / `.minimap` with a 12px rounded
> rectangle instead of a circle.
>
> LABEL PATCH 3 — world.js — REPLACE `_buildRailway()` to draw rails/sleepers along a
> rectangular LOOP on street coordinates; store `this.trainLoop` and `this.trainDistance`.
>
> LABEL PATCH 4 — world.js — REPLACE `_updateTrain(dt)` + ADD `_trainPointAt(distance)`:
> interpolate along the loop, orient each car by yaw, chain cars with spacing, spin wheels.
>
> LABEL PATCH 5 — world.js — REPLACE pedestrian mesh creation with detailed people
> (hair, face, jacket/collar, belt, bag, shoes, hands, varied skin/shirt colours) while keeping
> the animated limb refs.
>
> LABEL PATCH 6 — car.js — ADD realistic rims, glass tint, wipers, plates and bike mirrors.

**Acceptance:** full map shows route during delivery; train stays on roads in a loop and never
enters buildings; people/cars have distinct detailed silhouettes; zero console errors.

---

## Step 17 — Landmark tower and extra city detail

> LABEL PATCH 1 — css/style.css — DELETE the `::before` dot rules on HUD action buttons.
>
> LABEL PATCH 2 — world.js — reserve a landmark block index and add it to all builder skip checks.
>
> LABEL PATCH 3 — world.js — ADD `_buildStarkTower()`: tiered glass tower, spire/beacon,
> glowing 'A' sign, red/blue lights, plaza, `this.landmarkPosition`.
>
> LABEL PATCH 4 — game.js — ADD landmark `A` icon to the full minimap.
>
> LABEL PATCH 5 — world.js — ADD `_addCityBillboards()` (60 neon signs on tall facades).
>
> LABEL PATCH 6 — world.js — ADD `_enhanceStreetTrees()` (layered canopy + ground shadow).
>
> LABEL PATCH 7 — css/style.css — subtle glass blur/border polish on `.hud-chip`.

**Acceptance:** no dot before TAXI, tower exists on its own block, 60 billboards, map shows `A`,
zero console errors.

---

## Step 18 — Post-processing, reflections, clouds and rain

> LABEL PATCH 1 — index.html — ADD importmap entries for `three/addons/` and the
> EffectComposer/RenderPass/UnrealBloomPass modules.
>
> LABEL PATCH 2 — game.js — ADD imports, create a half-resolution EffectComposer with
> UnrealBloomPass (strength 0.35, radius 0.4, threshold 0.85) inside try/catch with
> `renderer.render` fallback; use `composer.render()` in `_loop()`.
>
> LABEL PATCH 3 — game.js — modulate bloom strength by day/night:
> `0.12 + 0.55 * (1 - dayLight)`.
>
> LABEL PATCH 4 — world.js — ADD `_addSkyClouds()` (10 drifting sprites) and call from
> `buildCity()`; drift sprites in `_updateDayNight()`.
>
> LABEL PATCH 5 — world.js — ADD `_addRainSystem()` (350 Points, visible only when
> `dayLight < 0.25`, follows the player, wraps vertically).
>
> LABEL PATCH 6 — world.js — ADD `_addEnvironmentReflections()` with a procedural
> CubeTexture assigned to building/glass and road materials.

**Acceptance:** composer active with safe fallback, night neon glows, clouds move, rain
appears at night, env reflections present, no console errors.

---

## Step 19 — Indian bikes and helicopters

> LABEL PATCH 1 — config.js — ADD 8 Indian bike keys (pulsar_bike, enfield_bike,
> splendor_bike, scooter_bike, hero_bike, mahindra_bike, honda_bike, tvs_bike) and
> 3 aircraft (helicopter, army_helicopter, mini_chopper) to VEHICLE_TYPES and SHOP.stock;
> ADD FLIGHT config.
>
> LABEL PATCH 2 — index.html — ADD INDIAN/AIR category tabs and FREE buttons for all 11.
>
> LABEL PATCH 3/4 — car.js — make all `_bike` keys use the bike silhouette with key-specific
> details; build helicopter mesh with rotors/skids/tail boom; zero wheels for helicopters,
> two wheels for bikes.
>
> LABEL PATCH 5/6 — world.js — matching Indian bike and helicopter meshes in
> `_createVehicleMesh()`.
>
> LABEL PATCH 7/8 — game.js + UI — `_toggleFlight` / `_updateFlight` / `_flightText`,
> F key and #touch-fly, altitude HUD, rotor animation, safe ground exit.

**Acceptance:** 36 shop vehicles, Indian bikes selectable with 2 wheels, helicopters with
2 rotors and 0 wheels, flight toggles and climbs, zero console errors.

---

## Step 20 — Real bike models, NOS boost, professional buildings and flight missions

> LABEL PATCH 1/2 — config.js + index.html — ADD 20 real-world bike keys from Gemini's
> popular-bike list (Hero Splendor, Honda Shine/Activa, Bajaj Pulsar NS200/220F, RE Classic/Bullet,
> TVS Raider/Jupiter/Ntorq, Yamaha R15/MT15, KTM Duke, Jawa, Suzuki Access, XPulse, Himalayan,
> Kawasaki ZX-10R) with realistic dimensions/colours, SHOP.stock entries and INDIAN buttons.
>
> LABEL PATCH 3/4 — car.js + world.js — category-specific silhouettes: scooter step-through,
> sports fairing, cruiser tank/seat, adventure windscreen; two wheels for all bikes.
>
> LABEL PATCH 5/6/7 — config.js + car.js + game.js — NOS uses Shift/N key (Space reserved for
> flight climb); GAS+NOS gives 2x acceleration and 1.45x speed cap while nitro drains 26/s;
> HUD chip shows active boost.
>
> LABEL PATCH 1/2 (second prompt) — world.js — professional fuel station (canopy, pumps,
> store, price board, floodlights) and pizza restaurant (glass front, awning, neon, seating).
>
> LABEL PATCH 3-8 (second prompt) — config.js + game.js + UI — 3 flight missions, proper
> helicopter controls (throttle/yaw/climb/descend/boost), #touch-up/#touch-down buttons,
> flight mission tracking/rewards.

**Acceptance:** 63 vehicle types / 56 shop buttons, NOS+gas boost verified (<nitro 100%),
fuel/pizza storefronts upgraded, flight climbs and mission progress increments, UP/DOWN
buttons below pedals clear of HUD, zero console errors.

---

## Step 21 — Helicopter controls and rooftop helipads

> LABEL PATCH 1 — car.js — reset `this.rotors = []` at the start of `setVehicleType()`.
>
> LABEL PATCH 2 — game.js — on non-helicopter selection, force flightMode off, altitude 0,
> clear rotors and reset chassis Y/rotation.
>
> LABEL PATCH 3 — game.js — rewrite `_updateFlight` with GAS/REV as climb/descend + thrust,
> steering yaw, NOS boost, inertia, camera and ground clamp (no up/down buttons).
>
> LABEL PATCH 4 — game.js — `_updateVehicleButtons()` hides FLY/ALT chip unless a helicopter
> is selected.
>
> LABEL PATCH 5 — world.js — `_addHelipads()` on ~18 rooftops plus airport/hospital pads.
>
> LABEL PATCH 6 — game.js — draw H icons on minimap and route flight missions to helipads.

**Acceptance:** no flicker on switching, FLY hidden for cars/bikes, GAS climbs / REV descends,
20 helipads, zero console errors.

---

## Step 22 — Phase 2 polish: on-foot, enemies, stores and wanted escalation

> LABEL PATCH 1 — game.js — fix `_enterFoot()` to use `this.car.getPosition()` world coords.
> LABEL PATCH 2 — game.js — fix `_exitFoot()` to set `this.car.group` world position/heading.
> LABEL PATCH 3 — game.js — fix `_updateFoot()` collider check to use AABB `minX/maxX/minZ/maxZ`.
> LABEL PATCH 4 — game.js — spawn enemies near the player with collider avoidance.
> LABEL PATCH 5 — game.js — add close buttons to gun/garage panels and bind them.
> LABEL PATCH 6 — game.js — wanted escalation when shooting and when enemies attack; police spawn via `World.update()`.
> LABEL PATCH 7 — game.js — HUD weapon chip and minimap player marker when on foot.
> LABEL PATCH 8 — css/style.css — side-panel styling and close buttons.

**Acceptance:** enter/exit vehicle works, on-foot movement and shooting work, enemies spawn nearby
and chase, wanted level rises, gun/garage panels close cleanly, minimap follows on-foot player.

---

## Step 23 — Professional city districts and surfaces

> LABEL PATCH 1 — config.js — `blocksPerSide: 20`, `fogDensity: 0.0012`,
> skyline 650–850 (outside city).
>
> LABEL PATCH 2 — world.js — REPLACE facade palettes with realistic architectural tones
> (concrete, brick, sandstone, limestone, glass, terracotta, charcoal, olive, teal, cream).
>
> LABEL PATCH 3 — world.js — REPLACEMENT for the main building block loop: district-aware
> layouts (downtown glass towers, mid-rise brick/limestone, suburban houses with gabled roofs,
> industrial warehouses) with varied heights/widths and valid colliders.
>
> LABEL PATCH 4 — world.js — ADD `_buildProfessionalRoads()`: asphalt texture, centre/edge
> lines, stop lines, zebra crosswalks, manholes, curbs, arrows.
>
> LABEL PATCH 5 — world.js — ADD `_buildStreetFurniture()`: benches, bus stops, bollards,
> signs, lamps, bins, planters, shrubs, cacti, cargo containers.
>
> LABEL PATCH 6 — css/style.css — cinematic grading and vignette.

**Acceptance:** 20x20 city, realistic facades, enhanced roads, street furniture, zero console errors.

---

## Step 24 — Circular foot control and improved on-foot player mesh

> LABEL PATCH 1 — index.html — REPLACE the on-foot left/right buttons with a
> circular `#foot-dial` containing `#foot-knob`.
>
> LABEL PATCH 2 — game.js — ADD pointerdown/move/up binding for the dial, mapping
> horizontal drag to `this.touchInput.footSteer`; toggle dial visibility by `this.onFoot`.
>
> LABEL PATCH 3 — game.js — USE `footSteer` in `_updateFoot()` steering, clamped.
>
> LABEL PATCH 4 — game.js — REPLACE `_ensurePlayerMesh()` with a detailed on-foot
> character: torso, belt, backpack, head, hair, nose, arms/hands, legs/shoes, plus
> walk-cycle animation in `_updateFoot()`.

**Acceptance:** on-foot player has visible arms/legs and walks with animation; circular
dial steers on touch; dial hides when driving; zero console errors.

---

## Step 25 — Vehicle steering with LEFT / RIGHT buttons only (Gemini plan)

> Ask Gemini: "Give a proper numbered PLAN first, then LABELED SURGICAL PATCHES only.
> Vehicles must use on-screen LEFT and RIGHT buttons only (plus GAS/REV/NOS). Remove the
> circular vehicle steering dial. Keep the on-foot circular WALK dial. Keyboard arrows must
> still work. Do not touch graphics, missions or other systems. Preserve all IDs/methods.
> Target Moto G34 5G landscape."

**Gemini's 6-step plan:**
1. Replace `#steer-dial` with `#touch-left` / `#touch-right` in `.steering-ring` (HTML).
2. Add both ids to `touchMap` in game.js so `touchInput.left/right` update on pointer events.
3. Delete the legacy `#steer-dial` pointer listener block; do not touch the foot dial block.
4. Update `_updateVehicleButtons()` to show the steering buttons while driving and hide them on foot.
5. Replace dial CSS with thumb-friendly `.steer-buttons` / `.steer-btn` landscape styles; keep `.steer-center` and `.foot-dial`.
6. Validate with `node --check` and browser tests for L/R, GAS/REV/NOS, keyboard, foot dial.

**Applied patches:**
- PATCH 1 — index.html: `#steer-buttons` with `#touch-left` (◀) and `#touch-right` (▶); foot dial preserved.
- PATCH 2 — game.js: prepended `{id:'touch-left',key:'left'}` and `{id:'touch-right',key:'right'}` to `touchMap`.
- PATCH 3 — game.js: removed the full `steerDial` pointerdown/move/up/cancel block (1,887 chars); foot dial untouched.
- PATCH 4 — game.js: `_updateVehicleButtons()` toggles `#steer-buttons` hidden on `this.onFoot`; renamed `ids` → `heliIds`.
- PATCH 5 — css/style.css: replaced `.steer-dial`/`.steer-knob` with `.steer-buttons`/`.steer-btn` (76px, 66px in short landscape); removed dead `.steer-slider`/`.steer-buttons-row` rules; kept `.steer-center` and `.foot-dial`.

**Acceptance:** LEFT held with GAS changed heading +1.43 rad; RIGHT held changed it −1.69 rad; both reset on release; on-foot hides steer buttons and shows the WALK dial (steer 0.7, resets); keyboard arrows unaffected; zero console errors at `http://localhost:3000/`.

---

## Step 26 — Foot dial moves the player, visible crowds with hands and legs (Gemini)

> Ask Gemini: "Fix on-foot controls: the circular WALK dial only steers, the player never
> moves. Make drag UP = forward and drag DOWN = backward while keeping GAS/REV as alternates.
> Also make more people in the city with hands and legs - diagnose why current pedestrians
> are not visible. Give a plan then labeled surgical patches."

**Gemini's diagnosis and plan:**
- Foot dial wrote only `touchInput.footSteer`; no `footMove` existed, so `_updateFoot` got `moveDir = 0`.
- `world.js buildPedestrians()` never called `root.add(bodyPivot)`, so every pedestrian was an empty group.
- `bodyPivot.position.y` also double-counted `WORLD_CFG.sidewalkHeight`, floating the meshes.

**Applied patches:**
- PATCH A1 — game.js: added `footMove: 0` to `touchInput` init and the window blur reset.
- PATCH A2 — game.js: `updateFootDial()` now maps clamped 2D drag to `footSteer` (nx) and `footMove` (-ny, drag up = forward) with small deadzones; `resetFootDial()` clears both.
- PATCH A3 — game.js: `_updateFoot()` combines GAS/REV with `footMove` and clamps to -1..1.
- PATCH B1 — world.js: added `root.add(bodyPivot);` before `this.pedGroup.add(root);`.
- PATCH B2 — world.js: `bodyPivot.position.y = Math.abs(Math.cos(ped.phase)) * 0.05;` only.
- PATCH B3 — config.js: PED_CFG `poolSize: 140`, `spawnMinDist: 14`, `spawnMaxDist: 130`, `recycleDist: 170`; speeds unchanged.

**Acceptance:** 140/140 pedestrian roots visible with 1,470 limb/body meshes; on-foot dial drag moved the player 3.41 units in 0.7 s (`footMove` 1, `footSteer` 0, both reset on release); zero console errors at `http://localhost:3000/`.

---

## Step 27 — Correct foot dial direction and slow on-foot police response (Gemini)

> Ask Gemini: "The foot controls are inverted and cops arrive very quickly on foot.
> Diagnose both and give a plan then labeled surgical patches."

**Gemini's diagnosis:**
- `footSteer` was not negated; dragging right increased heading and moved the player toward +X, which is screen-left from the chase camera.
- Enemy attacks added `+0.25` wanted every 1.1 s per enemy (5 enemies), and shooting added `+0.12` per shot, so wanted hit max in seconds.
- Cops spawned only 34–48 units away with speed up to 23 while a walker moves at 6.2.

**Applied patches:**
- PATCH 1 — game.js: `footSteer = Math.abs(nx) < 0.12 ? 0 : -nx` (drag right = screen right); `footMove` unchanged.
- PATCH 2 — game.js: enemy attack wanted gain `0.25 → 0.03`; shooting gain `0.12 → 0.04`.
- PATCH 3 — game.js/world.js: `world.update(dt, carPos, wanted, Boolean(this.onFoot))` → `update(..., onFoot = false)` → `_updatePolice(..., onFoot)` → `_spawnPolice(..., onFoot)`.
- PATCH 4 — world.js: on-foot spawn distance `92 + idx*10` (vehicle mode keeps `34 + idx*7`).
- PATCH 5 — world.js: on-foot police `targetSpeed = Math.min(baseSpeed, Math.min(10, 8 + wanted*0.5))`; spawn speed `onFoot ? 10 : 26`. Vehicle-mode behavior unchanged.

**Acceptance:** measured drag-right gives heading −0.59 and dx −0.44 (screen right); on-foot cops spawn 85–111 units away at speed 10 and are still 65–91 units away after 3 s; zero console errors.

---

## Step 28 — GTA-style on-foot camera and enter any nearby vehicle (Gemini)

> Ask Gemini: "On foot the view is only on the car; make it GTA-like so we can take any
> vehicle and do anything. Diagnose the real camera and vehicle-entry code, give a plan,
> then labeled surgical patches."

**Gemini's diagnosis:**
- `_updateCamera()` always used `this.car.getPosition()`/`getHeading()` and was called every frame after `_updateFoot()` had set a foot camera, so the on-foot view snapped back to the car.
- `_exitFoot()` only searched `world.trafficPool` within 7.5 units and never changed the driven vehicle type.

**Applied patches:**
- PATCH 1 — game.js: `_updateCamera()` starts with an on-foot third-person shoulder camera (6.8 behind, 0.9 to the side, y 3.6, look 4 ahead at 1.4) and returns before any car camera code.
- PATCH 2 — game.js: removed the duplicate camera lerp block from `_updateFoot()`.
- PATCH 3 — game.js: `_exitFoot()` now searches within 11 units via `world.findNearestEnterableVehicle()`, switches `car.setVehicleType(typeKey)`, updates `currentVehicle`/`typeKey`/`vehicleType`, hides the world vehicle, stores it in `_enteredVehicle`, toasts `ENTERED <TYPE>`, and keeps the old fallback.
- PATCH 4 — game.js: `_enterFoot()` restores/respawns `_enteredVehicle` before stepping out.
- PATCH 5 — world.js: added `findNearestEnterableVehicle(x, z, maxDist = 11)` scanning `trafficPool` and `policePool`.

**Acceptance:** camera stayed 6.9 units from the player and 165.6 from the car after moving the player 120 units away; entering a traffic car hid it and changed the vehicle type; entering a police car set `currentVehicle = 'police'`; exiting restored the world vehicle (`visible = true`); zero console errors.

---

## Step 29 — Hide GUN/GARAGE HUD buttons and AIR vehicles in shop

> User requested: "hide the gun and garage and in shop hide the air vehicle".

**Applied (manual surgical edits):**
- index.html: added `hidden` to `#touch-gun` and `#touch-garage`.
- index.html: added `hidden` to the `AIR` shop tab and to the three `data-category="air"` vehicle buttons (`helicopter`, `army_helicopter`, `mini_chopper`). `.hidden` uses `display:none !important`, so the shop's category filter cannot reveal them.

**Acceptance:** GUN/GARAGE not visible; shop panel opens with 53 visible vehicles and no AIR tab or air vehicles; zero console errors.

---

## Step 30 — DeepSeek (Gemini limit): orderly sidewalk crowds + professional Indian bikes

> Gemini was rate-limited, so the same workflow was used with DeepSeek. The prompt included a
> deep game brief: architecture (config/world/game/car), exact city geometry (pitch 58,
> streetCoords -580+58i, block centers street+29, roadWidth 14, sidewalkWidth 2.6), PED_CFG
> values, current pedestrian bugs (random respawn into roads, no corner turning), all Indian
> bike type keys and the current boxy bike mesh branch, mobile performance budget, and a
> demand for a numbered plan plus labeled surgical patches.

**DeepSeek's plan:** add sidewalk fields to PED_CFG; snap respawns to sidewalk lanes; advance
along one axis and turn at intersections; rewrite the bike branch per family.

**Applied with corrections:**
- config.js: PED_CFG poolSize 160, `sidewalkLaneCount:2`, `slotSpacing:2.6`, `turnProbability:0.75`.
- world.js `_respawnPedestrian()`: replaced random-around-player respawn with nearest-street
  sidewalk snapping, quantized slots, keep-right direction and lane offsets; fixed Y to
  `WORLD_CFG.sidewalkHeight`.
- world.js `_updatePedestrians()`: replaced with axis-based sidewalk walking, cross-axis clamp,
  dodge, turn cooldown, and a **fixed corner turn** (DeepSeek's original trigger never fired
  because peds stop 7.4 units from the street centre). Corrected `this.pedestrians` → `this.pedPool`.
- world.js `_createVehicleMesh()` bike branch: replaced with DeepSeek's per-family design
  (scooter / cruiser / sports / adventure / commuter) with rims, fairings, silencers, screens,
  crash guards and family-specific rider posture. Replaced undefined `this._mat*` helpers with
  local materials.
- car.js (player bike, which DeepSeek did not know about): added rim discs, knobby tyre rings,
  spherical cruiser/generic/adventure tanks, scooter mudguard + headlight pod, adventure high
  fender + crash bar, dark rider jacket and helmet visor.

**Acceptance:** 160/160 peds on sidewalk strips; 30/30 sampled peds moved and 15 turned corners
in 3 s; player and traffic bikes built with 17-21 meshes and 2 wheels; zero console errors.

---

## Step 31 — Red tail lights on every vehicle

> User requested: "add redlight to every vehicle".

**Applied:**
- world.js `_createVehicleMesh()`: added a shared red `tailMat`; two red rear lamps on all
  cars/trucks/vans, one red tail lamp on every bike, and a red tail beacon on helicopters.
- car.js `setVehicleType()`: two red rear lamps on all cars (already present), one on every
  bike, a red tail beacon on helicopters; stored the material as `this.brakeLightMat`.
- car.js `update()`: brake lights brighten from `ef4444` to `ff2020` while REV/backward is held.

**Acceptance:** player sedan 2 red lamps, bike 1, helicopter 1; traffic car 2, traffic bike 1;
brake material changed to `ff2020` while held and restored on release; zero console errors.

---

## Step 32 — Next-level pack: audio, bike handling/camera, street races

User selected all three upgrades.

**Sound pack (new `js/audio.js`):** procedural WebAudio only, no assets. Engine oscillators
(idle/rev per vehicle type), police siren tied to wanted, ambient traffic hum, tyre skid,
gunshot, footsteps, horn. Hooks: `GO` starts/resumes context, `M` or the new `SND` HUD button
toggles sound, `H` sounds the horn, `_shoot()` fires gunshot, `_updateFoot()` feeds step state,
`_loop()` updates engine/siren/skid parameters.

**Bike handling + camera:** car.js detects bike type in `update()`; sport bikes steer harder,
all bikes lean with speed-scaled roll and pitch their nose up on acceleration; game.js
`_updateCamera()` uses a closer/lower bike chase camera (7.2 back, 3.2 high, 9 ahead).

**Street races:** three new race missions in config.js (`r1_street_duel`, `r2_night_racers`,
`r3_king_of_roads`) with rivals, checkpoints and timers. game.js adds `_clearRaceRivals()` and
`_updateRaceRivals()`, spawns rival cars at race start, updates them toward each checkpoint,
fails the race if a rival finishes first, and cleans up rivals on completion/failure.

**Acceptance:** AudioContext running with master 0.55 and engine node; bike roll −0.24 and
camera 7.4 units behind while riding; race mission started with 2 rivals/3 checkpoints and
completed with 0 rivals left; SND button toggles on mobile; zero console errors.

---

## Step 33 — Pedestrian crosswalks with traffic-rule compliance

> User asked: "people walking and auto hiding near roads why use crosswalk proper traffic rules".

**Applied:**
- config.js: PED_CFG `crossProbability: 0.4`.
- world.js `_updatePedestrians()`: added a crossing state branch that moves peds across the
  marked crosswalk at 1.6× walk speed, animates limbs, and exits when the opposite curb is reached.
- world.js corner logic: at an intersection, a ped first checks the nearest traffic light;
  crossing is allowed only when the traffic they would cross is RED (`nsState==='red'` for
  X-walkers, `ewState==='red'` for Z-walkers). Otherwise they wait/turn as before. Traffic
  vehicles already stop on red, so peds and cars now share the same rule.

**Acceptance:** peak 50 peds crossing simultaneously, 1,464 red-light-safe crossing samples,
0 illegal crossings; zero console errors.

**Remaining improvement ideas:** rain/wet-night reflections; bus stops with waiting crowds;
peds reacting to horns/sirens; traffic tickets for running red lights; mobile quality toggle;
heist/bounty mission chains; in-car radio; garage customization UI.

---

## Step 34 — Bus stops, traffic tickets, heist/bounty chain, crowd reactions

User picked improvements 2, 3, 4 and 6.

**Bus stops:** world.js added `busStops` (7 shelters beside lanes) plus 14 waiting peds; buses
stop for 2.5 s at a stop, release waiting peds via `scatterPeds`, and resume afterwards.

**Traffic rules / penalties:** game.js detects pedestrian collisions (wanted +0.35, $40 fine,
peds scatter) and red-light running (`_checkTrafficViolations`, wanted +0.55, $120 fine,
10 s cooldown). Both use existing wanted/coins/HUD systems.

**Missions:** config.js added 2 race variants (`r4_coastal_dash`, `r5_final_lap`) and a 3-mission
heist chain (`h1_first_score`, `h2_bank_run`, `h3_big_score`). game.js handles `heist` as a
two-stage mission: collect package (raises wanted), then escape to dropoff (lowers wanted).

**Crowd reactions:** world.js added `scatterPeds(x,z,radius,strength)`; peds scatter from horn
(`H`), police sirens when wanted >= 2, pedestrian hits and crashes.

**Acceptance:** 7 bus stops / 14 waiting peds; bus arriving set 2.5 s timer and released 2 waiting
peds; red-light ticket changed coins 5260→5140 and wanted 0→0.55; ped hit changed wanted
0.544→0.894 and scattered 24 peds; heist started with 2 stages and completed; horn scattered a
ped (timer 1.4); zero console errors.

---

## Step 35 — Bus stops on minimap and public transport riding

> User asked: "add bus stop in maps and also use public transport also ok next level improvement?"

**Applied:**
- game.js `_updateMinimap()`: draws blue `B` markers for every `world.busStops` entry.
- game.js `_tryRide()`: now also finds buses in `trafficPool` within 16 units and enters public
  transport mode; works from on-foot player position. `_updateRide()` follows the bus agent
  automatically; `_exitRide()` drops the player beside it.
- index.html: contextual `#touch-ride` button (hidden by default). game.js toggles it when a
  bus/train/plane is nearby or a ride is active, and binds it to `_tryRide()`; `E` key still works.

**Acceptance:** minimap shows B markers; near a bus the RIDE button appeared, `_tryRide()` set
`rideMode='bus'` and hid the player car, clicking RIDE again exited (`rideMode=null`, car visible);
zero console errors.

**Next improvement ideas:** rain/wet-night reflections + mobile quality toggle; bus route HUD with
next-stop timer; ped boarding animation into buses; traffic tickets for bus lane misuse; garage
customisation UI; bounty targets with police convoys.

---

## Step 36 — Route HUD, boarding, garage parts, bounties, parking/bus-lane tickets

User picked ideas 2, 3, 4, 5 and 6.

- **Bus route HUD:** new `#bus-hud` chip shows `BUS: NEXT STOP Ns` while riding a bus.
- **Boarding animation:** waiting peds walk to the bus door, hide for 3.2 s, then respawn elsewhere.
- **Garage customisation:** garage panel gained colour swatches and SPOILER / BULL BAR /
  UNDERGLOW toggles; `Car.setPart()` builds/removes the meshes; `G` key opens the panel;
  flags persist in `CityStorage`.
- **Bounties:** three missions (`b1_first_bounty`, `b2_convoy_hunter`, `b3_city_most_wanted`);
  a marked traffic car is rammed N times while wanted brings police convoys.
- **More tickets:** bus-lane misuse ($80 + 0.2 wanted after 2.5 s) and illegal parking
  ($50 + 0.15 wanted after 8 s on a road).

**Acceptance:** bus HUD text `BUS: NEXT STOP 15s` while riding; garage G key opened panel and
fitted spoiler (`_part_spoiler` present); bus-lane ticket 5710→5630 coins and wanted 0→0.2;
parking ticket 5630→5580 and wanted 0.2→0.35; bounty started with target/marker/wanted 3 and
completed after rams; 2 peds entered boarding state; zero console errors.

**Next ideas:** rain/night reflections + quality toggle; taxi meter upgrades; police pursuit
chase missions; pedestrian dialogue; dynamic billboards; controller/gamepad mapping.

---

## Step 37 — Taxi upgrades, pursuit chases, ped dialogue, billboards, gamepad

User picked ideas 2, 3, 4, 5 and 6.

- **Taxi meter upgrades:** new shop button `data-upgrade=taxi` costs $400 per level; fares get
  +15% per level plus a 20% night bonus; HUD shows `TAXI ... LVn`; saved in `CityStorage`.
- **Pursuit missions:** `c1_police_chase`, `c2_high_speed_escape`, `c3_city_siege` — survive
  under wanted 3/4/5 for 60/85/110 s; wanted is cleared on success.
- **Pedestrian dialogue:** `world.showPedSpeech(ped,text)` draws a canvas sprite bubble above a
  ped; horn and periodic nearby chatter trigger phrases; `_updateSpeech()` disposes sprites.
- **Dynamic billboards:** 8 roadside canvas-textured boards cycle six messages every 3 s via
  `_buildDynamicBillboards()` / `_updateBillboards()`.
- **Gamepad mapping:** `navigator.getGamepads()` polling maps left stick to L/R, RT/LT to
  gas/brake, RB to NOS; A/B/X/Y/A+buttons handle FOOT/FIRE/HORN/RIDE/PAUSE with edge detection.

**Acceptance:** meter upgrade 6210→5810 coins and LV1; pursuit started wanted 3 / target 60 s;
8 billboards advanced their message index after 3.1 s; speech sprite added and removed after 3 s;
simulated gamepad axes/buttons produced correct `padInput`; zero console errors.

---

## Step 38 — On-foot minimap heading and stop enemy swarm in free roam

> User: "on foot the map is not working by walking on foot and many people comes to me and
> reduce the health".

- game.js `_updateMinimap()`: player arrow now uses `this.player.heading` when `onFoot`
  (previously it always used the car heading, so the arrow did not turn while walking).
- game.js `_enterFoot()`: no longer auto-spawns 5 enemies; free-roam on foot is peaceful.
- game.js `_updateEnemies()`: only auto-spawns when a combat mission is active; added a global
  `_playerHitCooldown` of 1.5 s so only one enemy can damage the player at a time; per-enemy
  cooldown raised to 2.2 s.
- config.js ENEMIES: damage 8→4, speed 3.2→2.6, attackRange 10→3.5, spawnCount 5→2.

**Acceptance:** free-roam on foot kept 0 enemies and health 200 after 3 s; combat mission still
spawns enemies with reduced damage/cooldowns; zero console errors.

---

## Step 39 — Damage/repairs, story & daily jobs, smarter traffic

User picked vehicle damage + repairs, story + daily jobs, and smarter traffic AI.

- **Damage:** `Car.addDamage()`, `repairVehicle()`, `_applyDamageVisual()` — body darkens,
  dent meshes appear above 35% damage, speed/accel reduced up to 28%; HUD `DMG` chip shows
  damage; crashes add 9 damage; garage `REPAIR - $200` button restores the car.
- **Story/daily jobs:** `_checkLevelUp()` toasts level titles on distance/fare/XP level-ups;
  three `daily:true` missions (Cruise/Fare/Drop Bonus) pay 1.5× and show `DAILY` in the HUD.
- **Traffic:** blocked cars shift lanes to overtake after 1.6 s, snap back to lanes faster, and
  honk (`world.onHorn`) after 3 s blocked, which also scatters nearby peds.

**Acceptance:** 60 damage gave damageMul 0.832 / 2 dents / HUD visible, repair reset to 0;
level-up toast `LEVEL UP! LV 3 - Block Runner`; daily cruise paid 5610→5880 with `DAILY` tag;
traffic changed lane -112.6→-114.3 and horn fired when blocked; zero console errors.

---

## Step 40 — Hidden packages and mobile control polish

User picked collectibles + hidden packages and mobile control polish.

- **Collectibles:** world.js builds 24 glowing briefcases across blocks; `updateCollectibles()`
  bobs/spins them and collects within 3.6 units using the active player/car position.
  game.js `_collectPackage()` saves indices via `CityStorage.save({packages})`, pays $75
  ($300 bonus at 5/10/20), and shows a `PKG n/24` HUD chip. Already-collected packages are
  hidden on load via `world.setCollectedPackages()`.
- The main loop now passes the on-foot player position to `world.update()` so pickups work
  while walking too.
- **Control polish:** L/R buttons gained arrow + letter labels; sizes now use `--steer-size`;
  new `XL THUMB` preset (104px steer / 122px gas) added to Settings and `_applyLayoutPreset()`.

**Acceptance:** 24 packages built; collecting one hid it, changed HUD 0/24→1/24 and coins
5880→5955; XL preset changed L button width 58→104px; zero console errors.

---

## Step 41 — Ordered outskirts and routes linking back to the city

> User: "outside the city the houses are in improper order make it proper order and add map
> routes also link to the city too and did u have any idea to expand the city".

- world.js `_buildOpenWorld()`: replaced random circular scatter with a fixed grid — 160 props,
  40 per side (east/west/north/south), 30-unit rows and 32-unit radial columns; houses face the
  radial route and use uniform 0.9–1.15 scale; no random rotation for houses.
- world.js `_buildOutsideRoutes()`: 8 asphalt segments — 4 radial roads from the city street
  edges (x/z = ±(halfSpan-7)) out 260 units, plus a square ring road at radius edge+210, with
  dashed centre lines. `_updateOpenWorld()` no longer recycles props, so the neighbourhood stays
  in order.
- game.js `_updateMinimap()`: draws `world.outsideRoutes` as grey lines, so the outskirts are
  linked to the city on the map.

**Acceptance:** 160 props, exactly 40 per side, 40 unique house plots, 8 routes; outside minimap
shows the connecting roads; zero console errors.

**City expansion ideas:** add a second island across a bridge; harbour/docks with cargo ships;
suburban cul-de-sac districts; metro rail line with stations; industrial refinery zone; more
interior shops; dynamic events (races, convoys) between districts. Pick any to build.

---

## Step 42 — Full city expansion: island, harbour, suburbs, metro, refinery, interiors, events

User picked all seven expansion ideas.

- **Island:** new `world.island` at z=-980 with 320×260 landmass, grid of 18 buildings, road and
  a bridge linking the city's north route (z=-840) to the island.
- **Harbour:** `world.harbour` south at z≈930 with water, 3 docks, 3 cargo ships and an animated
  rotating crane (`world.harbourCrane`).
- **Cul-de-sacs:** 4 suburban loops with stems and ring ends in the outskirts.
- **Metro:** 4 stations (`world.metroStations`); `N` key or contextual METRO button teleports to
  the next station for $10; minimap marks them with `M`.
- **Refinery:** tank farm and stacks outside the ring road; minimap `R`.
- **Shop interiors:** 3 enterable rooms (`world.shopInteriors`) with doors; `I` key or ENTER
  button moves the on-foot player into a furnished room at y=-40 and back out.
- **District events:** every 150 s a convoy (wanted), package drop (ring + $150) or race hint fires.
- Minimap now draws island bridge, harbour `H`, refinery `R`, metro `M` and existing routes.

**Acceptance:** island/harbour/crane/refinery present, 4 cul-de-sacs, 4 metro stations, 3 interiors;
metro moved player -116→-116 next station and charged $10; shop enter moved player to y=-40 and
exit restored y=0; district event created a target; zero console errors.

---

## Step 43 — Professional acts, mission ranks and NPC story dialogues

User asked for "professional game levels mission" and NPC story dialogues.

- **Acts:** config.js exports `ACTS` (5 chapters) and `STORY_NPCS` (4 named characters).
  Starting the first mission of an act shows `ACT n: NAME` and the mission panel still gates by level.
- **Mission ranks:** completion computes 1–3 stars from remaining time or vehicle damage, saves the
  best rank in `CityStorage.missionRanks`, shows stars in the toast and in the JOB list.
- **Level-up screen:** `_checkLevelUp()` now opens a proper `LEVEL UP` overlay with level title and
  CONTINUE button (pauses until dismissed) instead of only a toast.
- **NPC dialogues:** world.js builds 4 story NPCs with golden markers; `Y` key or contextual TALK
  button opens a dialogue panel, NEXT advances lines, finishing pays a reward and hides the marker.

**Acceptance:** 4 NPCs; talking to MEERA advanced 3 lines, paid 5620→5740 and marked done; level
overlay shown + paused, CONTINUE resumed; mission completion toast `★★★ +390 +165XP`; zero errors.

---

## Step 44 — Ambulance and fire-truck emergency jobs

User asked for emergency jobs: reach the scene, complete the task, get paid.

- config.js MISSION_LIST: 4 emergency missions — `e1_first_response`, `e2_city_rescue`
  (ambulance), `e3_fire_call`, `e4_blaze_control` (fire), each with `work` seconds and time limits.
- game.js `_startMission()` auto-switches the player into the correct emergency vehicle, creates
  a marker and an incident scene via `_createIncident()` (red cross or flames/smoke).
- `_updateMissions()` emergency branch: on arrival, hold position inside 28 units; work accrues
  2.2× real time (car speed forced to 0); leaving the scene drains progress; completion fires the
  toast and cleans up the scene. `_missionText()` shows distance or treatment progress.
- `_clearMissionMarker()` removes the incident scene on completion/failure.

**Acceptance:** ambulance mission switched vehicle to `ambulance`, created scene and HUD text
`REACH PATIENT (522m) • 100s`; on-scene work advanced and mission completed with cleanup; fire
mission switched to `fire_truck` with flame/smoke scene; zero console errors.

---

## Step 45 — Vertical city, new districts, city life and more Indian vehicles

User picked all four expansion ideas.

- **Vertical city:** `world.verticalCity` — two elevated flyover decks at y=9 with pillars,
  two 4-level parking structures with ramps, 8 taller downtown towers with rooftop helipads
  and colliders.
- **Districts:** 4 new districts (University U, Hospital H, Stadium T, Shopping Mall C) with
  buildings, connector roads and minimap letters.
- **City life:** 2 school zones and 1 market zone where traffic slows to 55%; market crowd
  figures, a periodic 8-person parade, and shop signs that glow brighter at night.
- **Vehicles:** 5 new VEHICLE_TYPES (auto_rickshaw, tempo_truck, delivery_van,
  hero_honda_bike, yamaha_bike) with matching meshes in car.js/world.js and shop buttons.

**Acceptance:** vertical city present, 4 districts, 2 school zones, 1 market zone, 2 signs, parade
object, 160 outskirts props; all 5 new vehicle types built without errors (bikes 2 wheels, others
4); zero console errors.

---

## Step 46 — Drivable flyovers and bridges

User asked to "make drive over flyover and bridges".

- world.js `_buildVerticalCity()` now exposes `world.elevatedSurfaces` (7 segments): east/west
  ramps 0→9 and 9→0, an east-west deck at y=9, north/south ramps and deck, plus the island bridge.
  Visual ramp meshes were added for each sloped segment.
- car.js gained `_surfaceHeightAt(x,z)` and follows the surface height in `update()`;
  `this.car.elevatedSurfaces` is assigned from the world in game.js.
- game.js `_resolveCollisions()` skips building/traffic/ped collisions while `car.position.y > 3`,
  so the flyover passes cleanly above the city.

**Acceptance:** 7 surfaces shared with the car; surface heights 0→3→6→9 across the ramp and
9→6→3→0 on the exit; driving up the ramp raised the car y from 0 to 2.8 smoothly; zero errors.

---

## Step 47 — Traffic-free ramps, rain/weather and quality settings

User picked traffic-free flyover lanes and rain + quality toggle.

- **Traffic-free ramps:** `_updateTraffic()` now detects agents inside any sloped elevated surface
  (with a 3-unit margin) and respawns them away, so ramp entrances stay clear.
- **Rain/weather:** `world.weather` cycles every 95–55 s; 700 falling `THREE.Points` follow the
  player, a wet-road overlay fades in to 0.24 opacity, and occasional lightning flashes boost
  sun intensity. Toggleable internally via `world.weather.raining`.
- **Quality settings:** Settings panel gained LOW/MED/HIGH buttons calling `_setQuality()`.
  LOW = pixel ratio 1, shadows off, bloom off, 1/3 of peds; MED = 1.25 DPR, 0.35 bloom, 1/2
  peds; HIGH = full. Saved in `CityStorage.quality`, applied on startup (silent).

**Acceptance:** 0 traffic agents on any of 4 ramps after an update; rain points/overlay visible
with opacity 0.06 after 0.5 s; low quality gave pixelRatio 1, shadows off, 54 ped meshes shown vs
160 on high; zero console errors.

---

## Step 48 — Professional flyover: slopes, barriers, signals, traffic and missions

User asked for a proper professional flyover/bridge with travel above and below, safe slopes,
side barriers, traffic signals and a flyover mission.

- world.js `_buildVerticalCity()`: ramps now use a computed slope angle
  `atan2(|rise|, groundLen)` with full-length sloped meshes, lane dashes and guardrails on both
  sides; decks have guardrails, pillars and dashed centre lines; 4 ground approach roads lead into
  the ramps so the route is continuous.
- 5 traffic signals (4 ramp entries + upper junction) with alternating red/green bulbs;
  6 dedicated flyover traffic vehicles driving the upper deck at y=9.2 and stopping at red signals.
- Island bridge gained side rails and dashed centre markings.
- game.js `_updateMissions()` handles new `flyover` missions: enter west ramp → reach upper deck
  (requires car y > 6) → descend east ramp; config adds `v1_flyover_run`, `v2_sky_circuit`.

**Acceptance:** 5 signals, 6 upper-deck vehicles at y=9.2, signal bulbs cycling; flyover mission
progress advanced 1 → 2 → 3 and completed; zero console errors.

---

## Step 49 — Flyover tolls, night lighting, rooftop races, emergency priority

User picked tolls/night lighting, rooftop races and emergency priority.

- **Tolls:** 4 booths at ramp approaches; `_checkToll()` charges $15 on entry with an 8 s
  cooldown (no ticket system — just the toll).
- **Night lighting:** 18 lamp posts with glowing bulbs along the flyover decks; bulb emissive
  intensity rises automatically as daylight fades.
- **Rooftop races:** new `rooftop` missions (`t1_rooftop_sprint`, `t2_skyline_duel`) with 3–4
  checkpoints along the upper deck, requiring the car to stay above y=6.
- **Emergency priority:** when driving ambulance/fire truck, nearby traffic slows to 25% and
  shifts lanes; flyover signals near the emergency vehicle turn green.

**Acceptance:** 4 booths, 18 lights, 5 signals, 6 upper-deck vehicles; toll charged 7022→7007 with
8 s cooldown; rooftop mission progressed 1→2→3 and completed; emergency slowed nearby traffic;
zero console errors.

---

## Step 50 — Layer-safe flyover, elevated police, sky metro and flyover taxi

User asked to drive above AND below the flyover without being pulled up, prevent falls, add police
chase above, proper signals/lights/pillars, a flyover taxi mission and a metro on the flyover.

- **Layer fix:** `car._surfaceHeightAt(x,z,currentY)` only snaps to an elevated layer when the car
  is within 3.2 units of it. Verified: under deck at (0,0) returns height 0; from y=9 returns 9,
  and a car parked under the deck stayed at y=0.
- **Fall prevention:** `_clampToElevated()` pushes the car back inside the deck width (limit 5.8)
  when it drifts past the guardrails, with a distance guard so far-away ramps are ignored.
- **Signals/lights:** 9 signals (4 ramps, 4 deck junctions, centre) and 52 lamp bulbs on both axes.
- **Flyover police:** 3 police cars on the deck, visible only when wanted >= 2 and player y > 3;
  they drive toward the player and use the existing siren audio.
- **Sky metro:** `SKYDECK` station at (0,0,y=9) added to `metroStations`; `_useMetro()` now carries
  the destination y so travel to/from the elevated platform works.
- **Flyover taxi:** `ft1_flyover_fare`, `ft2_sky_cab` — pickup at west ramp, drop at east ramp,
  with fare earnings and HUD text.

**Acceptance:** below=0 / above=9 surface heights, edge clamp z=7.4→5.8, 3 police visible and
moving toward player, SKYDECK station present, taxi mission progress 1→2 completed; zero errors.

---

## Step 51 — Bug fixes plus garages, monorail, breakdown and drone jobs

User reported that traffic below the flyover stopped the car on top and asked to fix all layer bugs,
plus four more systems.

- **Bug fixes:** `_resolveCollisions()` now skips collisions whenever car y > 0.8 (not just >3),
  so ground traffic under the deck cannot block elevated driving. `_surfaceHeightAt()` uses the
  car's current y to choose a layer, and `_clampToElevated()` ignores far-away surfaces.
  Under-deck at (0,0) returns 0; on-deck returns 9.
- **Drive-up garages:** 4 new elevated surfaces give each parking structure a ramp 0→14 and a
  top deck; parking fee $5 at both entries. Heights verified 0 → 7.6 → 14.
- **Monorail:** elevated track at y=16 with 3 platforms and a moving 3-car train; `K` key or
  contextual MONO button teleports between platforms, preserving y=16.
- **Breakdown jobs:** 2 missions placing a stalled car on the deck; stay near it at y>6 until the
  clear timer finishes, then it is removed.
- **Drone jobs:** 2 missions — reach the Sky Metro platform, launch a drone that flies to a drop
  point automatically and completes the delivery.

**Acceptance:** 12 elevated surfaces, 2 parking entries, 3 monorail stations, train present;
monorail travel set y=16; garage ramp heights 0/7.6/14; breakdown and drone missions started and
progressed; zero console errors.

---

## Step 52 — Performance pass, taxi company, heist chains and events calendar

User picked all four after the code audit.

- **Performance:** precomputed intersection keys (no per-frame `toFixed`), collider AABB culling,
  distance-based visibility for outskirts props/collectibles/billboards, rain draw-range by quality,
  and a toggleable FPS counter chip (`FPS COUNTER` button in Settings).
- **Taxi company:** buy garages ($2000) and hire up to 8 drivers ($800); passive income on launch
  = floor(awaySeconds/30) × (drivers×3 + garages×5), capped at 8 h; HUD shows `G/D`.
- **Heist chains:** `hc1_first_heist`, `hc2_big_job` with 4 stages (plan → break in → escape →
  launder), rising wanted at stages 1–2, cleared on success.
- **Events calendar:** rotating 5-event schedule (Market Festival, Police Convoy, Package Drop,
  Street Race, School Run) every 150 s with district names and a countdown HUD chip.

**Acceptance:** FPS toggle works, garage/driver purchase charged $800 and raised driver count to 1,
heist progressed 1→2→3→4 and completed, event HUD showed `MARKET FESTIVAL 1s`, zero console errors.

---

## Step 53 — Fix ramp entrances that would not climb

User reported that some flyover/ramp starts could not be driven up.

Root causes found and fixed:
- `_clampToElevated()` treated ramp endpoints as side edges and repeatedly braked the car at the
  ramp→deck transition (east ramp stalled at speed 3). Endpoints of normal surfaces are now skipped;
  the neighbouring deck takes over.
- Parking deck surfaces lacked end walls, so the car drove off the roof and fell.
- The layer tolerance was too tight for steep parking ramps (0→14 in 22 units), so the car was
  dropped back to y=0 halfway up. Raised to 5 units (still below the 9-unit deck height, so driving
  under the flyover stays at y=0).
- Added `closed: true` parking decks with end clamping and a proximity guard so one garage's deck
  cannot grab a car in another garage.

**Acceptance:** all 6 tested ramps reached their top (4 flyover ramps y=9 at full speed 42; both
garage ramps y=14 and stopped safely at deck ends); under-deck driving stayed y=0; zero errors.

---

## Step 54 — Pet cat companion and property economy

User picked pet cat and property/economy.

- **Pet cat:** on-foot companion mesh (body, head, ears, eyes, tail) that follows the player,
  darts around when enemies are near, and hides while driving. `C` key or PET button heals +15
  health with a 20 s cooldown (button shows countdown).
- **Property economy:** buy Apartments ($3000), Corner Stores ($5000) and Car Parks ($4000) in the
  shop. Each level pays 12/20/15 coins per minute of absence (capped 8 h) at launch; HUD shows
  `PROP $rate/wk`; purchased properties light up on the minimap with `V`.

**Acceptance:** cat mesh spawned and visible on foot, petting raised health 100→115 and set 20 s
cooldown; store purchase cost 20000→15000, HUD showed `$20/wk`, one property marker visible; zero errors.

---

## Step 55 — Gang territories, combat upgrades and graphics polish

User picked gang territories + combat/weapons upgrade and asked for graphics improvement.

- **Territories:** 5 zones with ring markers; 3 turf missions (`tf1_downtown_turf`,
  `tf2_harbour_turf`, `tf3_industrial_turf`) — clear rivals to claim a zone; owned zones pay
  income each launch; rival-attack district event spawns a crew; HUD `TURF n/5`, minimap rings.
- **Combat:** body armour $600 (+50, absorbs damage before health), reserve ammo + `R` reload
  (1.2 s), `Z` aim-down-sights with 42° FOV and crosshair, ammo refill $200 in gun store; HUD
  shows magazine/reserve/armour.
- **Graphics:** 20 additive street-lamp light pools that brighten at night and two night-only
  headlight beam cones on the player car.

**Acceptance:** 5 territories, 20 glows, 2 beams; turf mission claimed Downtown and set owner
`player`; armour purchase gave 50, reload refilled 3→12 with reserve 60→51, HUD showed
`WEAPON: PISTOL • 12+51 • ARM 50`; aiming toggled crosshair; zero console errors.

---

## Step 56 — Hide clutter HUD, no peds on foot, crosshair fix

User asked to hide PKG / EVENT / DMG / the default mission banner, to have no people when they
leave the vehicle ("only vehicle, no people, for me only"), and asked why a "+" showed in the middle.

- index.html: `hud-packages`, `hud-event`, `hud-mission`, `hud-damage` now start hidden and stay
  hidden until meaningful content exists; mission banner text is empty instead of the tutorial line.
- game.js: damage chip forced hidden; mission chip only shown when a taxi job or mission has text;
  crosshair only visible when `aiming && onFoot` and forced hidden on exiting the vehicle; `Z` only
  toggles aim while on foot.
- world.js: `pedGroup`, story NPCs and parade are hidden while `onFoot` and restored when driving.

**Acceptance:** all five HUD elements hidden at start; peds/NPCs visible while driving, hidden on
foot, restored after exiting; crosshair hidden while driving and after exit, visible only when aiming
on foot; zero console errors.

---

## Step 57 — Fix sideways traffic and complete garage customisation

User reported road cars moving left/right instead of forward and picked vehicle customisation.

- **Traffic bug:** `_respawnTrafficAgent()` gave z-axis cars heading `0` for `dir > 0`, but the
  car model faces -Z at heading 0, while the agent moved +Z. Fixed to `Math.PI` for `dir > 0` and
  `0` for `dir < 0`; the axis→z turn heading was reversed too and is now consistent.
- **Garage UI:** garage panel now shows the current vehicle/level, includes ALLOY RIMS and a
  FINISH button cycling GLOSS → MATTE → METALLIC. `Car.setPart('rims')` attaches metallic rims to
  all wheels; `Car.setFinish()` changes body roughness/metalness. Saved in `CityStorage`.

**Acceptance:** z-axis traffic agent heading 3.14 with z increasing 93.09→94.1 and x unchanged;
rims button ON created 2 rim meshes; finish cycled to matte with roughness 0.88; garage label
showed `BIKE • LV2`; zero console errors.

---

## Step 58 — Full code audit and logic fixes

Full audit: all JS files pass `node --check`, no duplicate HTML IDs, no missing `getElementById`
targets, no duplicate method definitions, and 43 runtime paths (all 22 mission types, transport,
garage, combat, quality, weather, flyover, minimap) executed with zero console errors.

Logic bugs found and fixed:
- `_playerHitCooldown` was decremented once per enemy per frame — now decremented once per frame.
- Combat missions used absolute `combatKills` as progress, so a player with prior kills finished
  them instantly — now uses `baseKills` offset (turf already did this).
- `Car.setVehicleType()` rebuilt the chassis but dropped saved finish and parts — now reapplies
  `setFinish()` and all enabled `setPart()` flags, including rims.

**Acceptance:** combat mission with 50 prior kills started at progress 0 and advanced to 1 after one
kill; hit cooldown drained 1.5→1.45 with two enemies; vehicle switch preserved metallic finish
(roughness 0.2) and 4 rims; zero console errors.

---

## Step 59 — Mobile layout, taxi route and helicopter controls

User asked to remove keyboard hints on mobile, fix FOOT/FIRE overlapping NOS/REV, show the taxi
route on the minimap, and improve helicopter controls.

- `#desktop-hints` is now hidden globally.
- `body.on-foot` is toggled in `_updateHud`; while on foot the right drive pod (GAS/REV/NOS) is
  hidden and FOOT/FIRE move to the bottom-right, above the pedals while driving.
- Taxi minimap route now uses `taxiTarget || taxiPickupPoint` (previously read a non-existent
  `taxiPassenger.pos`, so no route was drawn).
- Helicopter controls: `INPUT.flyUp` (Space) and `INPUT.flyDown` (Q/Ctrl) were added to `_readInput`;
  `_updateFlight()` uses manual lift when pressed, overriding throttle-level climb. UP/DOWN touch
  buttons appear only in flight mode.

**Acceptance:** keyboard hints display none; on-foot pod hidden and FOOT bottom 18px vs 112px while
driving; minimap drew taxi route; flyUp read true and altitude increased 16.8→17.0; zero errors.

---

## Step 60 — Chopper control verification and camera altitude fix

Checked helicopter controls end-to-end. UP/DOWN buttons appear in flight; Space/Q work; left/right
yaw and nose-relative forward were correct, but the **camera stayed at ground level** because the
car group's y never rose — only the chassis did.

- `_updateFlight()` now also sets `car.group.position.y = flightAltitude`, so `_updateCamera()`
  follows the helicopter upward.
- All three places that end flight (vehicle switch, auto non-heli, FLY toggle) now reset
  `car.group.position.y = 0` alongside the chassis.

**Acceptance:** climb raised altitude 0→19.5 and camera 5.7→25.8; left yaw +1.8, right yaw −1.7;
forward at heading 0 moved z 0→−63.2; FLY toggle reset group/chassis y to 0; zero errors.

---

## Step 61 — Chopper centering, remove UP/DOWN buttons, stop stationary slide

User asked the chopper to align to centre when turning, to keep only the FLY button (no UP/DOWN),
and reported parked/stopped vehicles sliding sideways.

- Removed `touch-up` / `touch-down` buttons from HTML, `touchMap` and `heliIds`; keyboard Space/Q
  still control climb/descend.
- `_updateCamera()` uses a much faster lerp (16 vs 8.5) while flying, so the chase camera re-centres
  behind the nose immediately after turning; existing bank auto-level remains.
- `_updateTraffic()` only lerps a car toward its lane when `currentSpeed > 0.4`, so stopped cars no
  longer drift sideways.

**Acceptance:** UP/DOWN elements absent, FLY still present; stopped traffic x 120.197→120.2 (no
drift); camera after heading π/2 sat exactly at expected (10.2, 0) behind the nose; zero errors.

---

## Step 62 — Helicopter nose alignment (no double rotation)

User said the chopper should keep its front body facing forward like a car, and that turning left
was shifting the body the wrong way.

Root cause: `_updateFlight()` applied yaw to **both** `chassis.rotation.y` and `group.rotation.y`,
so the visible nose rotated twice as far as the travel heading.

- `car.heading` is now the single authoritative yaw; `chassis.rotation.y` stays 0 and only the group
  rotates, matching `Car.update()` behaviour for cars.
- Movement direction uses `car.heading`, so the nose and travel direction always agree.

**Acceptance:** after left turn heading 2.76, group rotation 2.76, chassis 0; forward from that
heading moved x −14.5 / z +43.8, exactly along the nose; zero console errors.

---

## Step 63 — Air shop, helicopter building avoidance and air jobs

User asked to open AIR in the shop, stop helicopters flying inside buildings/flyovers, and allow
taxi/pizza jobs from the air.

- Shop AIR tab and all 3 air vehicles are now visible/selectable; selecting one enters flight mode.
- `_flightBlocked(x,z,alt)` checks normalized world colliders (both `{minX,...}` and
  `{x,halfW,...}` formats) and elevated surfaces. Below a collider's height (+2) or a deck's top
  (+2.5), movement is cancelled and forward speed dampened; above it, flight passes freely.
- Takeoff toast now confirms taxi and pizza jobs work from the air; taxi/pizza logic already used
  x/z only, so both remain active in flight mode.

**Acceptance:** AIR tab and helicopter button visible; selecting helicopter set flight mode; low-altitude
flight stopped at x −571.4 before building minX −568.8, high-altitude flight passed through to −544.8;
taxi + pizza active while flying; zero console errors.

---

## Step 64 — Heli visibility/rooftops and lag reduction

User reported lag, helicopters vanishing in flight, and no stopping on rooftops.

- **Double altitude fixed:** previously both chassis and group were raised to `flightAltitude`, so
  the model rendered at 2× altitude, above the chase camera. Now the group carries altitude and the
  chassis stays at y=0 (world y verified 20 with camera at 25.4).
- **Rooftop landing:** building colliders now store their real `height`; `_buildingTopAt()` finds the
  roof under the chopper and clamps descent to `height + 1.2` with speed/lift zeroed.
- **Performance:** minimap static background (400 blocks + 21 streets) is cached to an offscreen
  canvas while inside the city; traffic intersection checks now use a 9-cell grid lookup instead
  of scanning all 441 intersections per car per frame.

**Acceptance:** heli world y 20 / camera 25.4; roof clamp 30.82→32.0 as expected; minimap cache
ready after first draw; traffic grid turn worked; headless FPS improved 6→14; zero console errors.

---

## Step 64 — Resume: chopper visibility, view, rooftop landing and lag

After the server restart, resumed the chopper work and verified the full flight loop.

- Heli model was fine; the earlier "invisible" view was a leftover descent state plus a camera that
  looked too far ahead. Selecting any vehicle now forces `car.group.visible = true`, and FLY does too.
- Flight camera changed to a proper 3/4 chase view: side offset 6, height 8, distance 13, looking
  only 2 units ahead. The whole helicopter is now framed in view.
- Rooftop landing: `flightAltitude` clamps to `_buildingTopAt(x,z) + 1.2`, so the chopper stops on
  top of a building instead of entering it; takeoff begins at roof height when over a building.
- Lag: default quality is now MED (auto-downgrades to LOW if FPS < 22 once per session), rain
  particles 700→420, outskirts props 160→110.

**Acceptance:** screenshot confirmed blue helicopter with rotors fully visible at altitude 20;
rooftop test clamped altitude to building height 27.08 + 1.2 = 28.3; low quality showed 55 peds;
zero console errors.

---

## Step 65 — Level flight camera at altitude

User reported that above buildings the chopper view pointed down and the sky was not visible.

- `_updateCamera()` now scales the flight camera by altitude: `level = clamp(alt/45, 0, 1)`.
  Height offset falls 8 → 3, look-ahead rises 2 → 13, and look target rises +0.8 → +5.3.
- At high altitude the view is nearly level (measured camera direction y = 0.09), showing sky and
  horizon; at low altitude it still frames the chopper from a slightly raised 3/4 angle.

**Acceptance:** at altitude 70 the screenshot showed sky, horizon and the full blue helicopter;
zero console errors.

---

## Step 66 — Flight view levels from 30 m and keeps chopper centered

User reported that above 30 m the view showed only road and not the helicopter properly.

- Flight camera `level` now ramps over 0–30 m instead of 0–45 m; height offset 5 → 3, look-ahead
  stays at 3 (so the chopper remains centered), and look target rises +1.2 → +2.7.
- At 35 m the camera direction was essentially level (dirY −0.02), with the full blue helicopter
  projected near screen centre and sky/horizon visible.

**Acceptance:** screenshot at ALT 35 m showed sky, horizon and the whole chopper; zero console errors.

---

## Step 67 — Gemini advisory for high-altitude chopper view

User asked to use Gemini for a proper idea about the chopper view issue. Gemini advised normalizing
altitude over the full 120 m ceiling instead of a 30 m cutoff, lowering the camera toward the rotor
plane, raising the look target and extending look-ahead so the view pitches upward with altitude.

Applied surgically in `_updateCamera()`, preserving bike offsets:
- `level = clamp(alt / FLIGHT.maxAltitude, 0, 1)`
- `offX 2.2`, `offY 4.8 → 1.2`, `offZ 13.5 → 16`, `lookAhead 10 → 16`, `lookY +1.5 → +4.5`
- flight lerp 12

**Acceptance:** at ALT 35 m the screenshot showed sky, horizon and the full blue helicopter centered
slightly low in frame; zero console errors.

---

## Step 68 — Real root cause of "after rise only road, no chopper"

Analysis: `_updateFlight()` contains its own camera block that runs **after** `_updateCamera()` every
frame and overwrites it. It read `wy = chassis.position.y`, but the chassis is intentionally held at
0 (altitude lives on `car.group.y`), so the camera stayed at street level while the helicopter
climbed — showing only the road.

- Camera block now reads altitude from `groupPos.y`; `wy` correctly tracks flight altitude.
- Applied Gemini's formula in this authoritative block: `level = wy / maxAltitude`, camera distance
  13.5→16, height 4.8→1.2, look-ahead 10→16, look target +1.5→+4.5, lerp 12.
- Kept rooftop collision backdrop logic; FOV/NOS effects unchanged.

**Acceptance:** real climb at HIGH throttle to ALT 85 m showed the full blue helicopter centered with
sky and skyline; camera y 79.1 tracked group y 76.9; zero console errors.

---

## Step 69 — Physical job interactions and altitude-aware markers

Implemented Gemini's #2 priority from the full briefing.

- Added `_nearJobTarget(pos,target,radius,maxVertical=4.5)` and applied it to every job marker check
  in `_updateMissions()` plus `_updatePizzaJob()` and the taxi loop. Ground jobs require y < 3;
  rooftop/flyover jobs keep their y > 6 checks. A chopper at 40 m no longer triggers ground jobs.
- Reused the existing ped boarding states: `_startJobBoarding()` walks a taxi/ambulance passenger
  to the vehicle; `_finalizeTaxiPickup()` runs after `boardTimer` elapses via `_updateJobProps()`.
- Pizza now uses `_spawnJobProp()` for a visible box moving shop → car and car → customer.
- Fire jobs emit blue water particles from `effects._spawnParticle()` while working.
- `_clearJobActors()` restores boarding peds and removes job props; called from
  `_clearMissionMarker()`, `_endFare()`, `_endPizzaJob()` and taxi-off paths.

**Acceptance:** altitude test at y=40 did not advance parcel mission; taxi boarding produced a
passenger/dropoff; pizza handoff prop created; ambulance boarding worked with a nearby ped; zero errors.

---

## Step 70 — Better spawn, flyover turning and no frozen traffic

User asked for a nicer start location, ability to turn on the flyover, and fewer stationary vehicles.

- Spawn moved from (0,0) under the flyover to the open intersection (116,116), heading −π/2;
  crash respawn uses the same `spawnPoint`.
- `_clampToElevated()` now chooses the surface aligned with the car's heading, so at the upper
  junction a left/right turn switches from the X deck to the Z deck. Rail clamping no longer damps
  forward speed, so the car keeps moving while steering.
- Traffic vehicles that remain below 0.5 speed for 9 s are recycled, eliminating permanent jams.

**Acceptance:** spawn (116,116) heading −1.57; flyover turn from (−20,0) moved to x −5.8 / z −20.3 on
the perpendicular deck with speed preserved; traffic stopped count 0; zero console errors.

---

## Step 71 — Gemini shooting mini-missions, map icons and safe house

Implemented the two cheapest ideas from Gemini's GTA SA mini-mission plan plus the requested map/safe-house work.

- **Range challenge:** 5 pooled target boards slide across 3 lanes near the gun store; 60 s timer;
  bullseye +100, outer +40, combo up to 4×, unlimited range ammo; Bronze/Silver/Gold at 800/1500/2400
  points; failure if timer expires or player leaves the 14 m zone. Reuses `_shoot()` cone math and
  effects particles. Max 5 temporary meshes.
- **Turf waves:** 3 waves (4→6→8 enemies) from the existing enemy pool, 45 s per wave, must stay
  inside the claimed territory; green pickup between waves restores +50 health/armour; fails on
  timeout, death or leaving the zone >6 s.
- **Map:** range marker `G`, turf-wave marker `W`, safe house `S`, plus the existing route line via
  `checkpointTarget`.
- **Safe house:** buyable for $1500, visible 3D house, on arrival restores health/armour/fuel, repairs
  the car and clears wanted; becomes the crash/respawn point; saved in CityStorage.

**Acceptance:** range created 5 targets and scored 100 with combo 1; turf mission spawned 4 enemies and
advanced to wave 1 with a pickup; safe-house purchase set ownership and restored health 20→200,
armour 0→100, wanted 4→0; zero console errors.

---

## Step 72 — Gemini-generated vehicle graphics upgrade (Step 1)

Used Gemini for code generation. Applied 5 surgical patches:
- Module-level `VEHICLE_SHARED` cache in car.js: shared tire/rim/lamp/mirror/grille/wedge geometries and
  opaque dark reflective glass, chrome, rubber, emissive head/tail lens materials. No textures.
- `Car._applyVehicleDetailUpgrade()`: hood wedge, dark glass cabin, front grille, 2 mirrors, shaped
  headlight and taillight bars, exhaust tip. Added at most 8 meshes (cap = base count + 8, max 40);
  skipped for bikes/helicopters. Corrected Gemini's Z directions to match this game's -Z forward.
- Called at the end of `setVehicleType()` before `_applyDamageVisual()`.
- `Car.setWetLook(wet)` lowers body roughness/raises metalness at night or in rain, preserving finish.
- game.js calls `setWetLook()` from the day/night phase block.

**Acceptance:** supercar chassis 31→39 meshes with headlight at z −2.24 and taillight at +2.24;
wet look roughness 0.28→0.16, metalness 0.4→0.55; zero console errors.

---

## Step 73 — Gemini-generated traffic detail + LOD (Step 2)

- Exported `VEHICLE_SHARED` from car.js and imported it into world.js.
- Added `World._applyTrafficDetailUpgrade()` using shared cache: glass cabin, grille, mirror pair,
  headlight bar and taillight bar (tagged `userData.trafficDetail`, max 5 meshes, ≤14 children).
  Corrected Gemini's Z directions to match -Z forward.
- Called at the end of `_createVehicleMesh()` generic path.
- Added `_applyTrafficLOD()` called from `_updateTraffic()` — hides detail meshes beyond 75 m or when
  `world._gameQuality === 'low'`. Game `_setQuality()` now syncs that field.

**Acceptance:** traffic car had 4 detail meshes; visible near (20 m), hidden far (200 m) and on LOW;
quality sync worked; zero console errors.

---

## Step 74 — Gemini-generated Step 3 city expansion

Applied four ADD-ONLY methods in world.js from Gemini:
- `_buildCityLandmarks()`: 6 instanced/merged meshes — stepped observation spire + beacon ring,
  cable-stayed bridge pylons/stays, coastal Ferris-wheel/pier frame. No shadows, no textures.
- `_buildRooftopHelipads()`: registered pads with `y = roofHeight + 1.2`; skipped when the world
  already had 6+ helipads and when a pad was within 12 m of an existing one, avoiding duplicates.
- `_buildOpenFrontInteriors()`: open U-shaped bays near the gun store and safe house with 3 props
  and back/left/right-only colliders so the front stays enterable.
- `_buildPeripheralHighway()`: outer ring roads and a lit emissive tunnel with a height-bounded
  roof collider (minY 5.5, maxY 8.5); no dynamic lights.
- Calls added in buildCity() at the correct points (interiors after the gun store exists).

**Acceptance:** city objects ~21k, 20 helipads (original set preserved, no duplicates), zero console errors.

---

## Step 75 — Direct-authored bug-fix batch (no Gemini)

Five planned fixes plus three defects found during validation. All patches written
from a code audit of this repo; no generated code.

**Planned fixes:**
1. **Y-aware colliders.** Height-bounded spans (tunnel roof, skybridges) no longer read
   as walls: `_resolveCollisions()` skips a box when `carTop <= minY` or `pos.y >= maxY`
   (car height from `VEHICLE_TYPES`/`CAR_CFG` + 0.35 margin); `_flightBlocked()` skips
   wholly-below (`alt < baseY - 0.5`) and cleared-above (`alt >= topY + 2`) spans;
   `_buildingTopAt(x, z, alt)` only treats a raised span as landing surface when the
   aircraft is at/above its base. All Y-unaware consumers made height-aware too: foot
   movement blocked-check (`feetY + 1.8 <= minY` passes under), flight-camera lift
   (dodges only when the camera sits inside the span), ground enemy spawns (spawns
   beneath raised spans are fine).
2. **Double flight camera.** `_updateCamera()` early-returns when `flightMode`
   (`_updateFlight()` is the single camera writer); sun tracking extracted to
   `_followSun(x, z)` so the light still follows the player in flight.
3. **Foot exit height.** `_enterFoot()` uses `car._surfaceHeightAt(exitX, exitZ, pos.y)`
   instead of `y = 0` (stepping out on a flyover deck no longer drops you to the street);
   `_exitShop()` stores/restores `y` in `_shopReturn`.
4. **Auto-quality override.** `_setQuality(level, silent)` sets `_qualityManual = true`
   on non-silent (settings-button) calls; the auto-downgrade probe in `_loop` skips when
   manual. Silent/initial calls still allow the probe.
5. **Minimap declutter.** New `poiNear(wx, wz, range)` helper gates POI letters by
   proximity (T/A/F/I/H/R/M/V/G/S, district shorts: 420 m; B/P job entry: 320 m).
   Territory rings, active objective line/ring and the player arrow are never filtered.

**Extra defects found and fixed during validation:**
- **A.** `_clearRoadColliders()` was stripping the Step-3 tunnel roof collider (its
  X-range crosses the x=0 street) — the roof was dead collision code. Filter now
  preserves elevated spans: `if (typeof c.minY === 'number' && c.minY > 0.5) return true;`
- **B.** `_buildPeripheralHighway()` used `ringOff = halfSpan - 20 = 567`, running the
  ring road straight through the outer block row (blocks span 529..573) — 83 buildings
  sat on the road and blocked the tunnel entrance. Now aligned to the outermost street
  centerline: `halfSpan - roadWidth * 0.5 = 580` (scan showed 0 conflicts there).
- **C.** `.touch-foot-btn { right: 18px }` ("MOBILE LAYOUT FIXES" block) placed the FOOT
  button exactly on the REV brake pedal of the right-side pedal cluster — tapping brake
  exited the car instead. Car-mode FOOT moved to `right: 146px` (left of FIRE at 82);
  on-foot positions unchanged.

**Acceptance:** `node --check` clean on config/car/world/game; car drove the full bore
(x -70 → +49, y = 0, zero errors); `_flightBlocked` false/true/false under/in/above the
roof; foot exit on deck y = 9 and walking works; settings HIGH stays HIGH after a forced
low-FPS probe (manual flag); minimap draws 4 letters at spawn, F/M reappear near POIs,
none in the outskirts; 1600×720 mobile-landscape layout audited in a true-viewport
iframe (0 overlaps, 0 out-of-bounds, 44px+ targets, elementFromPoint hits REV/FOOT/
FIRE/GAS individually) and the 800×574 window audit is clean; zero console errors.

---

## Step 76 — Direct-authored city expansion (no Gemini)

Six-block reservation + six new builders in world.js; no generated code, no per-frame
geometry/material creation (shared geometries/materials, one-time build at city init),
no external assets. New meshes are ~+250 on top of ~21k; no mesh caps.

**Infrastructure:** `this.reservedBlockKeys` (park 189, civic 190→index math bx*20+bz,
market 170, construction 190→…, beach 216/236; exact keys: 9*20+9, 10*20+9, 8*20+10,
9*20+10, 10*20+16, 11*20+16) skips generic building/decor loops: main building loop,
`_buildCityGardens`, `_buildGreenDistricts`, natural-homes loop, balcony/AC loop.
(Block index = bx * blocksPerSide + bz.)

**Features (called in buildCity before _addNightGlow; colliders use existing box format;
elevated spans get minY/maxY which Step-75 collision already honors):**
1. **`_buildCentralPark()`** — block (9,9), center (-29,-29): 41×41 lawn, crossing
   gravel paths, stone-rimmed pond, 10 trees (shared geo), 4 benches, 6-post gazebo.
2. **`_buildCivicCenter()`** — block (10,9), center (29,-29): civic plaza, 26×11×15
   hall (collider), dome (upper hemisphere), 6-column portico + entablature (collider),
   flag pole + flag, 2 flower beds.
3. **`_buildConstructionSite()`** — block (9,10), center (-29,29): dirt lot, 3×2 steel
   frame with two partial slabs (collider), animated tower crane (mast + slewing
   jib/counterweight/hook; `this.constructionCrane`, slowly slews in `update()`,
   collider), striped safety barriers (colliders; 8 m gap on south entrance), pallets,
   stacked pipes.
4. **`_buildNightMarket()`** — block (8,10), center (-87,29): dark plaza, 2 stall rows
   (counters + colliders, shelves, posts, striped canopies, neon strips, goods),
   catenary string-lights with shared `nightMarketBulbMat`, 4 poles, food cart
   (collider), crates, neon sign. `nightMarketBulbMat.emissiveIntensity` ramps with
   daylight in `update()`.
5. **`_buildBeachPlaza()`** — blocks (10,16)/(11,16), centers (29,377)/(87,377): sand
   on both, volleyball court + net, 6 umbrellas + loungers, 2 beach huts (colliders),
   lifeguard tower on posts (collider + roof + ladder), coolers.
6. **`_buildSkybridges()`** — runtime scan of street-level building colliders
   (height ≥9.5, footprint ≥6, no minY): deterministic scan across inner streets,
   picks facing pairs (gap >=5, street crossing clearance 6.5, span 6-46,
   deckY = min(hA,hB) - 1.5 >= 7.5, no shared buildings, max 6 bridges, alternating
   orientation): glass deck + steel underside + 2 rails; elevated collider
   {minY, maxY = deckY+0.5, height = deckY+0.5, skybridge: true}. Step-75 logic then
   passes cars under, blocks the span, allows flight over/under, roof-landing.

**Validation:** node --check clean; zero console errors; reserved blocks contain no
building colliders; no NaN/zero-scale; world-space Box3 audit no sunk meshes; no
collider-vs-collider clipping from bridges; 6 skybridges + Step-75 tunnel intact;
flight/car checks on a live bridge pass; night-market emissive ramps (~0.86 at night);
crane slews; construction entrance gap open; Step-75 tunnel drive-through unaffected;
steady ~21 FPS at auto-LOW on desktop (same as baseline; sanity only, no caps).
Mobile-landscape HUD unaffected (no JS layout changes).

---

## Step 77 — Direct-authored four new missions (no Gemini)

Four missions added to `MISSION_LIST` (config.js) + game.js mission wiring; no
generated code, no per-frame allocations, temporary mission scenes cleaned up.
Step 76 city left untouched.

**FINDING:** `car.js` has **no ballistic airtime** — vertical position always lerps
toward `groundY` (`position.y += (groundY - position.y) * …`), no gravity/airborne
state. So "Stunt Jumps" cannot use real air; it is implemented as ramp→landing
(ramp-to-platform) on temporary elevated surfaces. (True air-stunts would need a
gravity/airborne change in `car.js` — flagged as a separate post-plan step, not
silently claimed.)

**Missions (Step-77 ids; type; minLevel; reward/xp; time; target):**
1. **Stunt Jumps** `s77_stunt_jumps` / `stunt` / 3 / 500 + 240xp / 120s / 3 —
   `_pickStuntLocation()` picks a clear inner-street mid-block (east street of a
   non-reserved block, avoids flyover corridors ±560); `_buildStuntScene()` builds
   a temporary stunt park `_missionScene` + 3 `world.elevatedSurfaces` entries
   (car already shares the array): launch wedge y0→5 over 6 m, 12 m landing at y=5
   + kerbs, down-ramp y5→0; scoring re-armable; `_wedgeMesh()` BufferGeometry
   (no new per-frame geometry); surfaces removed in `_clearMissionMarker()`.
   Completes on 3 landings on the elevated pad. Verified with REAL driving
   (car rose to 4.89 m, scored).
2. **Vigilante** `s77_vigilante` / `vigilante` / 4 / 550 + 260xp / ∞ / 6 —
   `_enterFoot()`, `_spawnEnemies(max(4,target))`; progress = `combatKills -
   baseKills`. `_killEnemy` updates `combatKills` regardless; this type reads it
   in `_updateMissions` (separate branch, `_killEnemy`'s own combat hook unaffected).
   Verified with real `_killEnemy()` calls.
3. **Bus Route** `s77_bus_route` / `bus` / 2 / 450 + 200xp / 150s / 4 — switches
   vehicle to `bus` (`VEHICLE_TYPES.bus`, `car.setVehicleType('bus')`); 4 chained
   `_pickMissionStreetPoint` stops (returns intersections); ring per stop moved to
   next on arrival (radius 11); progress per stop. (Vehicle is not restored on
   completion — matches existing ambulance/fire behavior.)
4. **Cat Rescue** `s77_cat_rescue` / `cat_rescue` / 1 / 400 + 180xp / 120s / 3 —
   N stray-cat meshes (shared geo/mat; simple box/head/ears/tail + orange rescue
   ring) in a `_missionScene` group; chained scattered locations; proximity rescue
   (radius 5, car **or** on-foot player); cat hidden + removed with scene; works
   on foot (checks `this.player` too) even though `_updateMissions` is passed
   carPos.

**Wiring:** `_startMission` branches before the checkpoint fallthrough; `_updateMissions`
`else if` branches before `delivery/sprint/race`; generic `progress >= target →
_completeMission()`; `_missionText` generic fallback; `_clearMissionMarker` cleans
mission scene + temp surfaces. No `_killEnemy` change needed. `minLevel`, reward,
XP, timeLimit reused by `_completeMission` incl. replay scaling + rank.

**Validation:** node --check clean; zero console errors; all4 ids in `MISSION_LIST`;
start fields correct; synthetic progression completes; REAL stunt drive scores;
REAL vigilante kills complete; stunt surfaces added(3)/cleaned; scene removed;
cat done count3. `_missionText` safe. Mobile-landscape unaffected (no layout change).

---

## Step 78 — Direct-authored mission structure (no Gemini)

Structural hardening on top of Step 77; no generated code, no behavior changes to
existing missions.

1. **Per-type HUD** (`_missionText`): `STUNT JUMPS cur/tgt`, `VIGILANTE cur/tgt`,
   `BUS ROUTE cur/tgt`, `CAT RESCUE cur/tgt` + shared `• Xs` timer; safe generic
   fallback otherwise. (Mission panel `_openMissions` already renders every
   `MISSION_LIST` entry: name, minLevel, description, reward/replay payout
   (`max(40, reward*0.45)` when completed), XP, rank stars, START/REPLAY/LV-gate,
   wired to `_startMission(id)`.)
2. **`_validateMissionList(missions?)`**: non-throwing registry check — unique
   string `id`, required `name`/`type`/`description`, `minLevel >= 1`, `reward >= 0`,
   `xp >= 0`, `timeLimit > 0|null`; returns issues `[{id, msg}]`. Run once in the
   constructor (`this._missionListIssues`); `console.warn` on issues, never throws.
   Current list + Step-77 four: **0 issues**.
3. **`_cancelMission(toastMsg='MISSION CANCELLED')`**: full teardown —
   `_clearMissionMarker()` (removes marker + `_missionScene` + temp stunt
   elevatedSurfaces + drone + job actors + range targets + wave pickup +
   `_clearRaceRivals`), `activeMission = null`, `CityStorage.save({activeMission:
   null})`, `_updateHud()`, toast; returns false if none active. `_startMission`
   already cancels an active mission first (`_clearMissionMarker`); time-up
   (`timeLeft <= 0`) and `mState.failed` paths use the same teardown; completion
   uses `_completeMission` → `_clearMissionMarker`. No mission scene/surface leaks
   (verified scene+surfaces removed).

**Validation:** node --check clean; zero console errors; registry issues = 0;
panel shows Step-77 four (64 rows); HUD strings correct; cancel cleans scene;
Step-77 missions still complete (Step-77 tests re-run clean).

---

## Step 79 — Direct-authored full regression sweep (no Gemini)

No code changes; verification of Steps 75-78 on a fresh profile (localStorage
cleared). node --check clean on config/car/world/game; zero console errors; only
pre-existing THREE `useLegacyLights` deprecation warning.

**Step 75 re-verified:** tunnel roof collider alive (z=580); `_flightBlocked`
under=false/in=true; plain wall blocks; foot exit on deck y=9; `_qualityManual`
flag; `_followSun` fn; (Step-75 Fix #5 minimap `poiNear` confirmed as a local
inside `_updateMinimap`, not a `gm` method — gating re-verified in Step 75);
full tunnel drive-through + heli + quality tests already green in Step 75.

**Step 76 re-verified:** reservedBlockKeys=6; mySkybridges=6 (+tunnel =7 elevated);
nightMarketBulbMat; constructionCrane; feature meshes park71/civic54/market139/
construction86/beach46; totalMeshes 23601; colliders correct; nothing sunk;
no NaN; no bridge clipping.

**Step 77 re-verified (fresh profile, real loop + synthetic progress):** all four
ids in MISSION_LIST; each starts; each COMPLETES; saved `missionsCompleted`
contains s77_stunt_jumps + s77_bus_route + s77_cat_rescue + s77_vigilante in
`localStorage meowOpenCity.v1`; reward/XP applied; no scene/surface leaks;
(teardown scene=false surfaces=0 activeMission=false).

**Step 78 re-verified:** `_missionListIssues`=0; `_validateMissionList` fn;
`_cancelMission` fn + clean cancel; per-type HUD strings; panel renders Step-77
four (64 rows); REPLAY payout `max(40, reward*0.45)` on completed.

**Mobile-landscape regression (real play, fresh state):** layout 0 overlaps,
0 out-of-bounds, 44px+ targets; FOOT/REV split; minimap clean; no NaN; no
console errors; fps ~21 at auto-LOW on this environment (sanity only, no caps);
single flight camera; no per-frame geometry/material creation added in any step;
no external assets; nothing outside 100%-client-side hobby-VPS budget.

---

## Step 80 — Ballistic airtime in car.js (direct-authored, no Gemini; user-requested "proceed")

After Steps 75-79 (and Step-77 note that car.js had NO gravity/airborne state), added
real ballistic airtime while keeping grounded behavior identical. `node --check`
clean; zero console errors; all Step 75-79 regressions re-verified green; no
per-frame allocations; car.js only.

**New car state:** `_airborne`, `_vertVel`, `_slopeVel`, `_prevGroundY`, `_risingPeak`
(initialized in constructor). `GRAVITY = 24` (m/s^2).

**Model (replaces `position.y += (groundY - y) * min(1, dt*6)` only when airborne):**
- **Grounded** (default): original smooth follow toward `groundY` (+ snap <0.02);
  `_clampToElevated` unchanged; runs only when `!_airborne`.
- **Slope tracking** while supported: `slopeVel = clamp((groundY - prevGroundY)/dt, -40, 40)`;
  `_slopeVel` smoothed; `_risingPeak` = peak rising slope while supported (NOT decayed
  by `_surfaceHeightAt`'s width-clamped ground extension past a ramp end; reset when
  unsupported / after launch).
- **Launch:** `supportGone` (groundY < y - 0.12) && `moving` (|speed| > 6) && `y > 0.25`
  && `_risingPeak > 1.5` -> `_airborne = true`, `_vertVel = clamp(_risingPeak, 2, 14)`.
- **Airborne:** `_vertVel -= GRAVITY*dt`; `y += _vertVel*dt`; when `newY <= groundY` ->
  snap to `groundY`, `_airborne=false`, `_vertVel=0`. `groundY` from `_surfaceHeightAt`
  (street=0 + elevatedSurfaces: flyover, my Step-77 stunt pad, flyover ramps).
- **`_clampToElevated`** skipped while airborne (no mid-air clamping); applied on
  grounded frames. Game `_resolveCollisions` unchanged (still skips when y>0.8 ->
  airborne cars aren't horizontally blocked mid-arc, as before).

**Verified:** flat street no-airtime (y=0); synthetic launch off a temporary up-ramp
(`_airborne=true`, `_vertVel` -> 14, rises, lands); **landing on real flyover y=9**;
**flyover driving unchanged** (y=9 across deck, no spurious airtime, no drift);
**Step-77 Stunt Jumps still completes** (synthetic AND real-physics drive; scene +
elevated-surface teardown intact); tunnel + Y-aware collision; my 6 skybridges; Step
76 features; Step 78 registry=0 + cancel; fps ~23 sanity. GTA-style stunt jumps now
work (launch off ramp crest at speed, air, land).

---

## Step 81 — Pause-menu full package (direct-authored, no Gemini)

The deferred pause upgrade. index.html + game.js + style.css; no generated code, no
per-frame allocations. Existing `P` toggle preserved (now routed through `_togglePause`).

**Package:**
1. **`_togglePause(force?)`** single pause API (replaces ad-hoc `this.paused = !this.paused`
   at touchPause / KeyP / resume). No-op unless `state==='play'`. Shows/hides
   `#pause-overlay`, resets two-tap quit, refreshes stats. `this.paused` initialized
   in constructor.
2. **FREEZE:** in `_loop`, when `paused && state==='play'`, render current scene only
   and skip ALL simulation (car, foot, flight, world, traffic, missions, pizza/taxi,
   fuel, effects, camera/sun, timers). `_readInput()` returns empty while paused.
   Verified car pos + speed + `elapsedTime` + `world.time` frozen. Rendering + HUD +
   minimap still run.
3. **AUTO-PAUSE:** `document.visibilitychange` (hidden) + `window.blur` ->
   `_togglePause(true)`; guarded to `state==='play'`; does not auto-resume.
4. **ESC:** `keydown` `e.code==='Escape' || e.key==='Escape'` -> `_togglePause()`
   (`preventDefault`), in addition to `P`. (Robust to inputs that set `key` not `code`.)
5. **STATS:** `_updatePauseStats()` -> `#pause-stats` grid (6 cells): LEVEL, COINS,
   MISSIONS (missionsCompleted), KILLS, DISTANCE, VEHICLE; safe fallbacks; refreshed
   on pause. CSS `.pause-stats`.
6. **HOME:** `#pause-home` -> `_goHome()`: cancel active mission + teardown, clear
   pizza/taxi/flight/foot, `_clearMissionMarker`, `_pauseQuitArmed=false`, unpause,
   hide pause, `state='menu'`, show `#menu-overlay`, `_updateHud`. (New `_quitToHome`.)
7. **TWO-TAP QUIT:** `#pause-quit` -> `_requestQuit()`: first tap arms
   (`TAP AGAIN TO QUIT`, `_pauseQuitArmed`, 2 s auto-rearm), second tap within 2 s ->
   `_quitToHome()` -> `_goHome()`. Reset on pause open. 
8. **Pause UI:** pause-overlay rebuilt (RESUME / HOME / QUIT TO HOME + hint); mobile
   styling; RESUME -> `_togglePause(false)`.

**Validation:** node --check; zero console errors; freeze verified; overlay + 6 stats;
ESC/P; HOME->menu; two-tap quit; auto-pause on hidden; menu guard; Step 75-80
regressions re-verified; mission completes unpaused + blocked paused. `paused`
field added to constructor.

---

## Step 82 — Restore previous vehicle on mission end (direct-authored, no Gemini)

Small UX hardening; no generated code; no physics change; honest correction of the
Step-77 note ("vehicle not restored" - now it is).

**Snapshot + restore:** `_snapshotMissionVehicle()` remembers `currentVehicle`
(fallback `car.vehicleType`/`typeKey`, default `hatchback`) once (`_missionVehicleRestore`);
`_restoreMissionVehicle()` restores it via `car.setVehicleType(want)` +
`currentVehicle`, `_updateHud`, no-op when nothing saved / id unknown
(`VEHICLE_TYPES[want]` check) / already matching; clears snapshot. Safe re-entrant.

**Triggers (snapshot before forcing; restore in `_clearMissionMarker`, which every
teardown calls):**
- **Step-77 Bus Route** (`type:'bus'`, forces `bus`)
- **existing ambulance** (`ambulance`) + **fire** (`fire_truck`)
- restore on `_completeMission`, `_cancelMission`, `_goHome`, `timeLeft`-up,
  `mState.failed`, and cancel-on-new-mission (`_startMission` -> `_clearMissionMarker`
  restores previous + clears, then re-snapshots for the new mission - chaining safe).
- **Non-forcing missions** (cruise/taxi/Stunt/Vigilante/Cat Rescue/etc.) neither
  snapshot nor change vehicle; nothing restored.
- `setVehicleType` rebuilds meshes but does NOT touch `car.elevatedSurfaces`
  (re-assigned once; unaffected).

**Validation:** node --check; zero errors; bus->bus->restore; ambulance->restore;
fire_truck->restore; cat-rescue no-op; snapshot shown/cleared; noop safe; pre-Step82
regressions intact.

---

## Step 83 — Close airborne-collision gap (Step-80 follow-up; direct-authored, no Gemini)

Small isolated hardening; no generated code; no change to grounded collision,
flyover, or `_clampToElevated`. Corrects my Step-80 scope note.

**The gap (empirically confirmed):** `_resolveCollisions` early-returned on
`pos.y > 0.8`, and `_surfaceHeightAt` doesn't read building colliders - so a
**ballistic airborne car could fly through a building mid-arc and land inside a
footprint** (interleaved test: `insideEver: true`; airborne inside + falling ->
pushed-out case relied only on grounded fallback).

**Fix (`_resolveCollisions` + new `_resolveAirborneWalls`, game.js):**
- `if (pos.y > 0.8 && this.car._airborne) { this._resolveAirborneWalls(pos, radius, carH); return; }`
  before the `pos.y > 0.8 return`.
- `_resolveAirborneWalls(pos, radius, carH)`: per collider, compute `minY` (0) and
  `maxY` (`maxY ?? minY + height ?? Infinity`); **skip if `pos.y >= maxY - 0.02`
  (above span - overhead flight OK) or `carTop <= minY + 0.02` (below span - under
  tunnel/bridge OK)**; then horizontal-overlap test; push out on the shallowest
  horizontal penetration axis toward the side the car is on. **Horizontal only -
  no new vertical logic; doesn't set `_airborne`.**
- Landing safety rides on this: inside-footprint + falling can't end inside
  (`insideXZ:false`); `_airborne` resets, `_vertVel=0`, `y=0`. Grounded
  (`_airborne=false`) `pos.y>0.8`-return path byte-identical.
- **No reordering effect:** `radius/carH/carTop` computed before the `pos.y` gate.

**Validation:** node --check; zero console errors; test A (fly into wall) ->
blocked, `insideEver:false`; test B -> not inside; test C (overhead, no movement)
-> `movedThrough:true`; settle `_airborne:false`; **flyover y=9 unaffected +
not airborne; flat driving clean; Step-75 tunnel + Step-76 6 bridges + Step-77
Stunt + Step-78 registry + Step-80/81/82 intact.**

---

## Step 84 — car._surfaceHeightAt reads building tops (Step-80/rooftop landing; direct-authored, no Gemini)

Small isolated physics addition; no generated code; no change to `_resolveCollisions`,
`_clampToElevated`, `_flightBlocked`, grounded/flyover paths.

**Finding:** `car._surfaceHeightAt` read ONLY `elevatedSurfaces`, while
`game._buildingTopAt` (helicopter roof-landing) reads building colliders - cars
couldn't park on or land on rooftops, and Step-80 airtime only landed on
street/elevated surfaces. Empirically confirmed + my Step-83 concern verified NOT
an issue.

**Change (car.js + one line game.js):**
- `game.js`: `this.car.world = this.world;` next to `car.elevatedSurfaces = ...`
  (setVehicleType doesn't clear it).
- `_surfaceHeightAt`: after the elevatedSurfaces scan, also scan
  `world.getColliders()` (fallback `world.colliders`); consider only **street-level
  buildings** (`typeof height==='number'`, no `minY`; elevated spans already handled),
  `c.height > best`, car inside footprint; `top > 1 && |currentY - top| > 5 -> skip`
  (same snap rule); `best = max`. 
- **Safe ordering:** grounded car at y0 inside any >=10 m building has `|0 - top| > 5`
  -> NOT lifted -> `_resolveCollisions` pushes it out horizontally; **never lowers**
  ground-level cars; rooftop parked car stays at `top`.
- **Step-83 intact:** test B (airborne inside + falling -> not inside, not stuck,
  `_airborne=false`, `_vertVel=0`, y=0) and test C (overhead not blocked) re-verified;
  **Step-80 rooftop landing now works** (airborne over a building inside footprint ->
  `_airborne=false`, `y=H`, `onRoof`, not inside, not pushed out).

**Validation:** node --check; zero console errors; `_surfaceHeightAt` inside=0/atRoof=H/
above=H; grounded-inside pushed out; roof-landing; Step-75 tunnel; Step-76 6 bridges;
Step-77 stunt; Step-78 registry=0; Step-81 pause; Step-82 restore; Step-83 A/B/C;
flyover y=9; flat; full Step-79 re-run.

---

## Step 85 — Rooftop World layer (direct-authored, no Gemini)

City expansion on top of Step 84; no generated code; no new colliders; no per-frame
work; nothing outside existing budgets.

**`_buildRooftopWorld()` (world.js, called in buildCity after `_buildSkybridges`,
before `_addNightGlow`, after `_addHelipads`/`_buildRooftopHelipads`):**
- scans `world.colliders` for street-level buildings (`height >= 12`, no `minY`,
  footprint >= 8x8), picks up to **10** spread across the city (`step = len/10`);
- **skips roofs with a rooftop helipad** (`this.helipads` within `max(w,d)/2 + 4`);
- per roof adds a `THREE.Group` at `(cx, height, cz)` with: inset grass pad
  (`BoxGeometry w x 0.12 x d`, `w,d <= 12`, `w,d >= 5`), low 4-side fence ring,
  3 trees (trunk + crown, shared geo/mat), 2 flower pots, 1 bench;
- **no colliders added** -> collider count unchanged (1402); roof stays drivable
  via Step-84 `_surfaceHeightAt`; rooftop pad sits `y=height+0.06`.
- **Step-83 push-out unaffected** (pad inset, no collider); **Step-80 rooftop
  landing still works**; helipad roofs skipped.

**Validation:** node --check; zero console errors; **roofPads=10** at roof tops;
colliders 1402 unchanged; meshes +~132; Step-75/76/77/78 + Step-84 rooftop landing
intact. 

**Honest scope:** drivable skybridges + multi-level parking decks NOT added in this
step (Step-76 skybridges remain pedestrian; parking-on-roof already works via
Step-84 without new geometry). 

---

## Step 86 — Wet-weather physics (rain -> grip/braking; direct-authored, no Gemini)

Rain was VISUAL only. Found existing infra: `world.weather.raining`, `_updateRain`
(toggles; `w.flash` lightning + sun flash, `wetOverlay` wet roads), `car.setWetLook`.
Added physics; no generated code; dry behavior byte-identical; no new geometry.

**Keyed to ACTUAL rain, NOT night.** `setWetLook` fires `dayLightNow<0.45 || raining`
(night-wet visual) - physics separately uses `car._wetRoad`, which `game._loop` sets
`Boolean(world.weather.raining)`. Verified night-dry `_wetRoad=false`, `setWetLook`
visual independent. 

**car.js:** `_wetness` smoothed `lerp(_wetness, _wetRoad?1:0, dt*2)`, `_wetRoad` init;
`wetMul = lerp(1,0.62,_wetness)` applied to **grip** (`gripNormal/gripDrift * wetMul`
-> slower lateral bleed = slippery); `brakeMul = lerp(1,0.78,_wetness)` applied to
**braking** (`brakeDecel * brakeMul` -> longer stopping); both =1 when dry. 
`_wetRoad`/`_wetness` don't touch airtime, `_clampToElevated`, `_surfaceHeightAt`,
`_resolveCollisions`. Lightning + wet-road overlay unchanged. 

**Validation:** node --check; zero errors; dry baseline IDENTICAL (`grip`/`brake`);
wet slips more + longer braking (metric re-read); real-loop `_wetRoad` tracks
`weather.raining`; `_wetness` rises/decays; Step-75/76/77/78/80/81/82/83/84/85 intact;
`w.weather.raining` reset.

**Honest scope:** no new weather types (snow/ice), no surface-specific friction zones,
no steering reduction; `_wetness` shared.

**Note:** "open Gemini and use it" - Gemini web opened in a tab, but no `gemini` CLI
and no `GEMINI_API_KEY` in this environment and no auto-submit/auth, so this step was
authored directly; the project's manual paste-and-verify Gemini workflow remains for
when credentials are present.

---

## Step 87 — Snow/ice weather tier (on Step-86 wet physics; direct-authored, no Gemini)

No generated code; dry + Step-86 wet behavior unchanged; no new geometry/per-frame
allocations; snow reuses rain infra.

**world.js:** `weather.snowing:false` added. `_updateRain` reworked (conservative):
`precipitating = raining||snowing`; mutually-exclusive toggle (clear 40% snow / 60%
rain; lightning `flash` only when raining); slower fall `dt*5` vs `dt*26`; reuse
`rainPoints` (color `0xffffff` snow / `0x93c5fd` rain) + `wetOverlay` (visible when
precipitating; `0xe2e8f0` snow / `0x0c4a6e` rain; opacity 0.30 snow / 0.24 rain).
**car.js:** `_iceRoad`, `_ice` smoothed; `iceMul=lerp(1,0.45,_ice)`;
`iceBrakeMul=lerp(1,0.7,_ice)`; **`grip *= min(wetMul, iceMul)`**; **brake
`min(brakeMul, iceBrakeMul)`**. **game.js:** `car._iceRoad=weather.snowing`;
`setWetLook` + `_wetRoad` (Step-86) unchanged; `_wetRoad`=raining, `_iceRoad`=snowing.
**Order verified: dry < wet < ice** (`0.795 < 1.664 < 2.278` slip test). Real-loop
keyed correctly (clean timing test). 

**Validation:** node --check; zero errors; Step-75/76/78/80/86 intact; night-dry
unaffected; mutually-exclusive weather. **Honest scope:** no snow accumulation,
wind, footstep sound, per-surface friction, steering reduction; snow auto-toggle
reuses rain timer.

---

## Step 88 — Multi-level parking garage (vertical city; direct-authored, no Gemini)

**Reassessment (honest):**
- **Drivable skybridges:** my Step-76 skybridges connect **building-to-building**
  across streets (ends embedded 2 m in each building, no street-level ramp space);
  `_surfaceHeightAt` `|curY-y|<=5` snap + `_clampToElevated`. Not a safe one-turn
  add; deferred (not faked).
- **Subway / underground:** `_surfaceHeightAt` uses `let best=0; ... if (y>best)`,
  so **`y<0` is unsupported** - a car below y=0 is pulled up to groundY=0. Subway
  needs a `_surfaceHeightAt` underground change first; deferred (not faked).
- **`_surfaceHeightAt` `|curY-y|<=5` snap** would lift a street car under a low
  elevated deck -> parking levels must be **>=6 m** (`|0-L|<=5` skip; flyover uses9).

**`_buildParkingGarage()` (world.js, called in buildCity; standalone outside ring
`halfSpan+150, z=0`):** 2-level garage L1=6 / L2=12, `W=16`, `rampLen=8`; adds
`world.elevatedSurfaces`: entry ramp `0->L1`, L1 deck, ramp `L1->L2`, L2 deck, exit
`L2->L1`; geometry group (flat decks, 3 tilted-box ramps, 8 pillars, L1 parking
lines, low edge rails); **pillar colliders only** (decks use elevatedSurface;
`_clampToElevated` keeps cars on; minY-preserve not needed); no under-deck snapping.

**Validation:** node --check; zero console errors; `_surfaceHeightAt` L1=6/L2=12,
ramps->L, `under:0`; 5 parking elevatedSurfaces added (total 12->17); real drive up
ramp1 to L1 (`_clampToElevated` holds); no NaN; Step-75 `_clearRoadColliders`
not stripping (outside grid + minY). 

**Honest scope:** not full drivable-skybridge + subway yet (reasons above); parking
has no fencing; exit ramp goes L2->L1 not to street.

---

## Step 89 — Underground physics (subway groundwork; direct-authored, no Gemini)

**Prerequisite physics change, verified, no regressions.** Previously
`car._surfaceHeightAt` used `let best=0; ... if (y>best)` -> **`y<0` unsupported**;
`_clampToElevated` also `if (y<=3) return null`. 

**car.js:**
- `let best = -Infinity;`; `return best === -Infinity ? 0 : best;` (flat ground
  still 0; **underground layers keep `y<0`**). Building-top scan (Step-84) unaffected
  (`top >= 1`, `|currentY-top|<=5`, `c.height<=best`).
- `_clampToElevated`: `if (y <= 3 && y >= -1) return null;`. NOTE: `_clampToElevated`
  is called in car.update only `if (!_airborne && position.y > 3)`, so ground cars
  already weren't clamped; this is safe. Underground track-edge holding not added.

**Validation:** node --check; zero console errors; test underground `elevatedSurface`
`y=-4` on a street -> `_surfaceHeightAt=-4`, **car sits `y=-4`, not pulled up, not
pushed out, `insideXZ`**; flat street still `0`; **Step-84 rooftop intact; Step-75
tunnel; Step-76 6 bridges; Step-78 registry; Step-88 parking (1402 colliders) intact.**

**Honest scope:** `_surfaceHeightAt` underground enabled; NOT building a subway city
yet. `_resolveCollisions` + `_clampToElevated` re-checked; **subway track-edge
holding + station/track + ramp-down `y0->y1<0`** are the next step. (Drivable
skybridge still deferred.) 

---

## Step 90 — Underground subway (on Step-89 physics; direct-authored, no Gemini)

No generated code; no track colliders; no per-frame allocations. 

**`_buildSubway()` (world.js, called in buildCity after `_buildParkingGarage`):**
- picks a **clear inner street** `S` (`|s|>60`, `|s|<540`, avoiding flyover/ring
  corridors at x=0/z=0/±560); `z0 = streetCoords[mid] + pitch/2`;
- `DEPTH=-4`, `RL=8`, `TL=60`, `W=4`; **`elevatedSurface`s:** down-ramp `0->-4`,
  underground track `-4`, up-ramp `-4->0`; `_surfaceHeightAt` -> `-4`; 
- underground `scene` group: track box + 2 rails + 2 tilted ramps + station platform.
- **No track colliders** (subway under a clear street); Step-89 underground
  `_surfaceHeightAt`. (`_clampToElevated` not called when `y<=3`, so no underground
  track-edge holding - car can't fall out only because `_surfaceHeightAt` holds it
  on the track; noted.)

**Validation:** node --check; zero console errors; scratch chain + real **drive down
the ramp to `y=-4`** (`wentUnderground`, no pull-up, no push-out); 3 subway
surfaces; `_surfaceHeightAt=-4`; Step-75/76/78 + Step-84 rooftop + Step-88 parking
+ Step-89 underground intact (1402 colliders + elevated count). 

**Honest scope:** not full drivable-skybridges; subway = track + station + ramps
(minimal), no trains-in-subway, no station colliders, no underground `_clampToElevated`
edge-holding, no automatic flyover exclusion beyond picking a clear street.

---

## Step 91 — On-foot combat: replace pet with gun + shooting (direct-authored, no Gemini)

User-requested; no generated code; no physics breakage; no per-frame allocations.

**Replace pet:** `_updateCat` always hides `catMesh` + returns (pet cat no longer
follows on foot); `_petCat` no-op ("NO PET - CARRY A GUN"); **PET button
(`touch-pet`) hidden** (was toggling PET on foot); `_updateHud` pet section
updated. (Ambiguity note: interpreted "replace pet" as replace-with-gun; could
instead hide-only/replace-with-companion - flagged.)

**On-foot gun:** `_createGunMesh()` (group `onFootGun`: body+grip+barrel, shared
mats); `_updateGun(dt)` (`_loop`, after `_updateCat`): only `onFoot`, attaches
gun to `player.mesh`, hand offset, **visible only when `weapon!=='fists'`**,
hidden off foot. Crosshair NOT double-managed (existing `_updateHud`
`crossEl.toggle('hidden', !(aiming && onFoot))`, Step-56 `Z` aim-down-sights).

**Shooting intact:** `_shoot` (`onFoot`, `_reloadTimer`, `_fireCooldown`,
`WEAPONS`, ammo + auto-fallback fists, `_damageEnemy`/`_killEnemy`, `_spawnEnemies`,
`_shoot`->`touch-fire`, wanted+, `aiming`, `_updateHud` ammo). **`_killEnemy`
`combatKills`** unaffected. 

**Validation:** node --check; zero console errors; cat hidden; pet noop; pet
button hidden; gun shown armed/hidden fists/off-foot; attached; `_shoot` fires +
ammo -1; crosshair `aiming&&onFoot`; Step-75-90 intact. 

**Honest scope:** replace-pet-with-gun interpretation; no new weapon mesh per
WEAPONS type; no ammo-shop; no reload added; no aim-assist change; no pet-key
removal. 

---

## Step 92 — On-foot combat mission pack ("many missions"; direct-authored, no Gemini)

**6 new missions** appended to `MISSION_LIST` (config.js; no generated code; uses
existing infra; `_validateMissionList` still 0 issues; total **64 -> 70**):
- `s92_street_clear` "Street Clear II" combat LV2 t5 420/190
- `s92_alley_sweep` "Alley Sweep" combat LV3 t8 520/240
- `s92_turf_defense` "Turf Defense" combat LV4 t10 600/280
- `s92_gun_run` "Gun Run II" combat LV5 t12 750/350
- `s92_vigilante_ii` "Vigilante II" **vigilante** LV6 t10 800/380
- `s92_city_sweep` "City Sweep" combat LV8 t15 1100/520

**Why safe:** `type:'combat'` uses `_startMission` combat (`_enterFoot` +
`_spawnEnemies(max(4,target))`); `_killEnemy` auto-updates `combatKills ->
activeMission.progress` + `_completeMission` for `def.type==='combat'`;
`type:'vigilante'` uses my Step-77 branch. **Step-91 on-foot gun** feeds them. 
Validation: node --check; zero errors; 6 added; total70; registry0; on-foot combat
round-trip **started + completed**; replay scaling + rank via `_completeMission`.

---

## Step 95 — GTA-style shooting missions (person + vehicle + pack; direct-authored, no Gemini)

**Conservative defaults chosen** (user said proceed; my Part-2 plan): person = marked
hostile + kill (reuse `_killEnemy`, already) AND existing `combat`/`vigilante`;
**vehicle = NEW `_destroyVehicle` shoot-to-destroy**, `bounty` ram unchanged;
**separate** person + vehicle missions. Honest finding preserved.

**Shooting core:**
- `_destroyVehicle(agent)`: `_destroyed=true`, `group.visible=false`, stays removed.
- `_shoot`: added **traffic** check **gated `def.type==='shoot_vehicle'`** +
  `wKey!=='fists'`, range + aimed cone, **marked `vehicleTarget`**, `_destroyVehicle`;
  enemy `_killEnemy` unchanged; ammo unaffected for enemies. 
- `_resolveCollisions` (game) + world `_updateTraffic`: **`if (agent._destroyed) continue`**
  (no collide/re-show/respawn).

**`shoot_vehicle` mission type** (`_startMission`): picks `trafficPool` target
(`_createMissionRing`, tracks it), `target:1`, `timeLimit`; `_updateMissions` branch
`progress=target` when `vehicleTarget._destroyed` (+ no-target no-softlock).

**GTA shooting pack (+5 missions; total 70→75; registry still 0):**
`s95_shoot_vehicle` Vehicle Revenge (shoot_vehicle LV3 t90 500/240), `s95_drive_by`
(combat LV4 t8 550/260), `s95_rampage` (combat LV5 t12 700/340), `s95_assassinate`
(combat LV4 t1 600/300), `s95_shootout` (vigilante LV6 t10 800/380).

**Validation:** node --check; zero errors; `_shoot` destroys marked vehicle
(ammo→98, hidden, not re-collided); `shoot_vehicle` completes; `_missionText` safe
(no `toUpperCase` on missing name; `def.name`); **person shooting intact**; Steps 75/76/78/80/83/91/93/94 intact. (A prior `_missionText` error was a stale
console + broken manual test, re-confirmed clean on fresh reload.)

---

## Final validation checklist (run after every step)

```powershell
# 1. Syntax
foreach($f in @('js\config.js','js\car.js','js\world.js','js\game.js','js\effects.js','js\cityStorage.js')) {
  $t = "$env:TEMP\chk_$([IO.Path]::GetFileName($f))"
  [IO.File]::WriteAllText($t, [IO.File]::ReadAllText($f, [Text.Encoding]::UTF8), [Text.Encoding]::UTF8)
  node --check $t
}

# 2. Start and open with a cache-busting query
npm start
# open http://localhost:3000/?v=<unique>

# 3. In browser: zero console errors, HUD boxes do not overlap,
#    reload page and confirm profile data persists.

# 4. Commit only when green
git add -A
git commit -m "<step description>"
git push origin main
```

---

## Notes for the next Gemini session

- Gemini replies are downloaded as UTF-8 but PowerShell can mis-decode them as Windows-1252,
  producing `â€¢` / `Ã¢â‚¬Â¢`. Repair before saving.
- Never accept a patch that invents classes such as `GameEngine`, `PlayerController`, or methods
  that do not exist in the structure shown above.
- Always keep patches small and verify one step at a time.

---

## Jar-analysis + Gemini Phase 1 — Gangstar 2: Kings of L.A. flavour (direct-authored from Gemini plan)

**Jar analysis (completed):** extracted `gangstar2k_ZieM2Rze.jar` (630 KB, Gameloft 2008,
J2ME MIDP-2.0/CLDC-1.1, MIDlet 1.1.5) and decoded its resource/string tables. Captured:
- Story/cast: Juan, L.C./Luis, Tia Carla, Little T., El Toro, T-Diller, Abuelita, B-Boy, Tiny Pin,
  Angelita, Vince Foxx/The Prince, Tim Boat, Alexis Parcell, El Cerrajod; prologue at the Mexican
  border, ending "king of L.A.".
- Mission/beats: FIND A PHONE BOOTH, GET LITTLE T. AT THE BEACH, STEAL A CAR, ROB THE BANK,
  AVENGE JUAN, DRIVE TO THE SECRET HOSPITAL, CLEAR THE DOCKS, BLOW UP DA BOAT, plus ~100 more
  titles (Beach Boyz, LA Drag, bank heist, movie studio, harbor war, morgue van, prisoner on boat).
- Sea/beach/boating: COAST, HARBOR, Ocean Road, South Bay, Pacific County, pier, docks, crane,
  MS Virginia, MS Prairie Dog; boats are playable vehicles, not scenery.
- Ammu/hospital/map/services: WEAPON SHOP + AMMO (double uzis, sniper, bazooka, grenade, RPG),
  SECRET HOSPITAL, SERVICES = MAP/OBJECTIVE/TAXI/WEAPONS E-SHOP/CAR RENTAL/CORRUPTION/MOVIE
  REPORT/CALL CONTACT; wanted level, bribe, radar filter, area change COAST/SUBURBS/BEVERLY
  HILLS/DOWNTOWN/HIGHWAY.

**Told Gemini** (logged-in browser chat, not API): full jar findings above + our current game state
+ real-identifier whitelist; asked for (A) phased plan and (B) Phase-1 surgical patches.

**Gemini reply:** gave a 3-phase plan and one patch that added 8 missions, but used invalid fields
(`title`, `objectiveText`) missing `name`/`description`, omitted `xp`/`target`, and would have
produced 16 registry issues. Not applied as-is.

**Direct-authored correction (Phase 1):** appended 8 jar-flavoured missions to `MISSION_LIST` in
`js/config.js` using the real schema (`id`, `name`, `type`, `act`, `minLevel`, `reward`, `xp`,
`target`, `timeLimit`, `description`) and safe existing types only: `s_story_g2_phone` (delivery),
`s_story_g2_beach` (cat_rescue), `s_story_g2_wheels` (shoot_vehicle), `s_story_g2_bank` (heist),
`s_story_g2_avenge` (combat), `s_story_g2_hospital` (delivery), `s_story_g2_docks` (vigilante),
`s_story_g2_boat` (shoot_vehicle).

**Validation:** `node --check js/config.js` OK; fresh load `?v=g2phase1` zero console errors;
`_missionListIssues` = 0; `_startMission('s_story_g2_beach')` starts and shows
"GET LITTLE T. AT THE BEACH"; zero console errors after start. No browser files or other modules
changed.

---

## Gemini code generation — Phase 2 harbor/boat/coast (applied as generated)

**Prompt sent (logged-in browser chat):** asked Gemini for exactly 2 surgical patches, with real
mission schema, safe type list, existing `s_boat_1..4` config lines, VEHICLE_TYPES.boat, and the
real `_buildCoastalBeach()` material/dock/water/POI snippets from `js/world.js`. No invented
identifiers allowed.

**Gemini output (valid this time; applied nearly verbatim with a short comment header only):**
- PATCH 1 — `js/config.js`: appended 4 jar-flavoured harbor/boat missions after `s_boat_4`:
  `s_g2_crane` CLEAR THE CRANE (combat t6), `s_g2_prisoner` FIND THE PRISONER ON THE BOAT
  (cat_rescue t1), `s_g2_harbor_smuggle` HARBOR SMUGGLE (delivery t90), `s_g2_blow_docks`
  BLOW THE DOCKS (shoot_vehicle t1 t90). Real schema: id/name/type/minLevel/reward/xp/target/
  timeLimit/act/description.
- PATCH 2 — `js/world.js`: inside `_buildCoastalBeach()`, after the dock mesh, added a crane
  (BoxGeometry mast + rotated CylinderGeometry boom), two simple BoxGeometry boat hulls in the
  water, and extra POI `{ x: X+40, z: Z+34, letter:'H', color:'#38bdf8' }`. Build-time only,
  no colliders, no new methods.

**Validation:** `node --check js/config.js` + `js/world.js` OK; fresh load `?v=g2phase2` zero console
errors; `_missionListIssues` = 0; harbor POI present at x=40,z=771 with color #38bdf8;
waterAreas = 2; `_startMission('s_g2_prisoner')` starts and shows
`FIND THE PRISONER ON THE BOAT`; zero console errors after start.

---

## Gemini code generation — Phase 3 services / bribe / map objective (applied as generated)

**Prompt sent:** asked Gemini for exactly 5 surgical patches, giving real snippets for the
fullmap button binding, `_toast`, `_updateHud` wanted block, `_openFullMap` innerHTML, and the
`hud-action-row` in `index.html`; real identifiers only.

**Gemini output (valid; applied verbatim):**
- PATCH 1 — `js/game.js`: new `_bribeCops()` before `_toast()` — no wanted → toast and false;
  cost = 500 * ceil(wanted); insufficient coins → toast and false; otherwise deduct coins,
  reduce wanted by 1, toast `BRIBED - WANTED DOWN`, `_updateHud()`, return true.
- PATCH 2 — `index.html`: added `#touch-bribe` button after `#touch-fullmap`.
- PATCH 3 — `js/game.js`: bound `#touch-bribe` click to `_bribeCops()` after the fullmap binding.
- PATCH 4 — `js/game.js`: `_updateHud` shows/hides `#touch-bribe` from wanted level and labels
  it `BRIBE $<cost>`.
- PATCH 5 — `js/game.js`: full-map overlay gained `#fullmap-objective` showing the active
  mission name + description, or `FREE ROAM`.

**Validation:** `node --check js/game.js` OK; fresh load `?v=g2phase3` zero console errors;
`_missionListIssues` = 0; bribe button hidden at wanted 0, visible with `BRIBE $1500` at wanted 3;
`_bribeCops()` changed wanted 3→2 and coins 5000→3500; full-map objective showed
`BLOW THE DOCKS - Blast the marked dockside target before rivals regroup.` with an active mission
and `FREE ROAM` without; zero console errors after all interactions.

---

## Gemini code generation — Phase 4 SERVICES menu in full-map overlay (applied as generated)

**Prompt sent:** asked Gemini for exactly 2 surgical patches, giving the exact current
`_openFullMap()` code and the real HUD button IDs (touch-taxi, touch-shop, touch-weapon,
touch-missions, touch-bribe); no new methods/CSS/state.

**Gemini output (valid; applied verbatim):**
- PATCH 1 — `js/game.js`: inserted a SERVICES row into the full-map overlay between objective and
  CLOSE: TAXI, CAR RENTAL, WEAPONS, JOBS, BRIBE buttons with `data-service` attributes.
- PATCH 2 — `js/game.js`: in the overlay creation block, mapped each `data-service` to the real
  button ID and bound click → `target.click()` then hides the map overlay.

**Validation:** `node --check js/game.js` OK; fresh load `?v=g2phase4` zero console errors; services
row present with all 5 actions; clicking CAR RENTAL hid the map and toggled `shop-panel-vehicles`;
WEAPONS opened `gun-store-panel`; JOBS, TAXI and BRIBE all closed the overlay and dispatched to
their real buttons; taxiMode toggled true; zero console errors after all interactions.

---

## Gemini code generation — Phase 5: 24 jar mission levels LV1-LV10 (applied as generated)

**Prompt sent:** asked Gemini for exactly 1 patch appending 24 new missions after `s_story_g2_boat`
in `MISSION_LIST`, giving the real schema, safe type list, the existing end-of-list block, and the
unused jar title/beat list from the JAR analysis; required `s_g2_lv<N>_` ids, rising reward/xp,
minLevel spread LV1..LV10 with 4 extras.

**Gemini output (valid; applied verbatim):** `// Gemini Phase 5: Jar mission levels LV1-LV10`
plus 24 entries: AN OLD COUSIN, GO TO THE PIER, SPY ON THE RIVAL GANG, SELL THE GOODS AT THE
BEACH, B-BALL SHOOTOUT, PROTECT THE VAN, WHEELS OF FIRE, LA DRAG, RACE B-BOY, BEAT DOWN TINY PIN,
SAVING ANGELITA, STEAL JUNIOR'S WEAPON STASH, PICK UP THE ROCKET LAUNCHER, TAKE DOWN THE RAT,
AGAINST ALL ODDS, DRIVING MISSY, LIGHTS CAMERA ACTION, STEAL DOCUMENTS, MASTER OF CHAOS,
WINNING IT ALL, ESCORT A ROBBERY, SCARE THE TRAITOR, STEAL A LAUNDRY VAN, HIJACK THE MORGUE VAN.
All use real fields (id/name/type/minLevel/reward/xp/target?/timeLimit?/act?/description) and
existing safe types only.

**Validation:** `node --check js/config.js` OK; fresh load `?v=g2phase5` zero console errors;
`_missionListIssues` = 0; JOB panel rendered 127 mission items; direct `_startMission` on LV1 and
LV10 jar missions all set the correct active mission and cancelled cleanly (pre-existing: UI shows
LV gating but `_startMission` does not enforce it).

---

## Gemini code generation — Phase 6: all level environments + richer coast (applied as generated)

**Prompt sent:** asked Gemini for exactly 5 surgical patches with real snippets for the config
import, `LEVEL_TITLES` (12 levels), `_updateHud` level block, `hud-top-right` HTML, and the current
harbor scenery block in `_buildCoastalBeach`; real identifiers only.

**Gemini output (valid; applied verbatim):**
- PATCH 1 — `js/config.js`: new `LEVEL_AREAS` export, 12 entries mapping LV1..LV12 to
  DOWNTOWN, SUBURBS, BEACH, HARBOR, HIGHWAY, NIGHT MARKET, ROOFTOPS, SUBWAY, COAST BOAT,
  DOWNTOWN HEIST, FLYOVER, CITY KING with short desc.
- PATCH 2 — `js/game.js`: added `LEVEL_AREAS` to the config import.
- PATCH 3 — `js/game.js`: `_updateHud` fills `#hud-area` with `AREA - level name` and title/aria from desc.
- PATCH 4 — `index.html`: added `#hud-area` AREA chip after the LEVEL chip.
- PATCH 5 — `js/world.js`: added a lighthouse (tower + roof), two extra boat hulls and an `L` POI
  to the coastal harbor, build-time only, no colliders.

**Validation:** `node --check js/config.js`, `js/game.js`, `js/world.js` OK; fresh load `?v=g2phase6`
zero console errors; mission registry 0 issues; HUD area chip changed correctly for LV1 DOWNTOWN,
LV3 BEACH, LV4 HARBOR, LV9 COAST BOAT, LV12 CITY KING; lighthouse POI present at x=20,z=783;
landscape screenshot showed the AREA chip clear of LEVEL and speedo; zero console errors after
interaction.

---

## Gemini code generation — Phase 7: traffic reverse-lane fix + jar-style map labels

**Prompt sent:** gave Gemini the exact `_respawnTrafficAgent` laneCoord line, the turning branch,
wheel-spin loop and `_openFullMap` draw block; asked for 2 patches. Audit finding: z-axis lanes are
on the consistent (left-hand) side, but x-axis lanes used `+dir` instead of `-dir`, so east-west
traffic drove on the opposite side and looked like it was coming/reversing head-on; wheels also
always spun one way.

**Gemini output (valid; applied):**
- PATCH 1 — `js/world.js`: (a) respawn lane `street + (axis === 'z' ? dir : -dir) * laneOffset`;
  (b) turn-to-x lane `node.iz - turnDir * laneOffset`; (c) wheel spin
  `w.rotation.x -= wheelRot * agent.dir`.
- PATCH 2 — `js/game.js`: full-map canvas now draws jar-style AREA labels (DOWNTOWN, SUBURBS,
  BEVERLY HILLS, HIGHWAY, COAST, HARBOR) as dark translucent boxes with white text.
- FOLLOW-UP PATCH — `js/game.js`: clamped projected label centres into the canvas so COAST/HARBOR
  (outside the city grid) remain visible at the bottom edge.

**Validation:** `node --check js/world.js` and `js/game.js` OK; fresh loads `?v=g2phase7` and
`?v=g2phase7b` zero console errors; checked 40 traffic agents — lane side now matches
`axis==='z' ? dir : -dir` for all 40 (0 mismatches); full-map screenshot shows DOWNTOWN, SUBURBS,
BEVERLY HILLS, HIGHWAY and HARBOR labels; zero console errors after opening the map.

---

## Gemini code generation — Phase 8: all essential POIs on full map (ammu/fuel/bus/pizza/beach)

**Finding:** the small minimap proximity-gates POIs (`poiNear` 200/320/420), so the full-map copy
looked empty away from the player — ammu (G), fuel (F), bus (B), pizza (P), hospital, metro and
beach markers were missing. The world data already exists (`gunStorePos`, `fuelStations`,
`busStops`, `pizzaShops`, `hospitalPos`, `metroStations`, `extraPois`).

**Prompt sent:** gave Gemini the exact `_openFullMap` map block and the real world data fields;
asked for one patch drawing every essential pin unconditionally on the full-map canvas.

**Gemini output (valid; applied verbatim):** `js/game.js` — inside the full-map block, after the
AREA labels, a local `drawPin(wx,wz,label,color)` helper clamps coordinates into the canvas, draws
a colored circle with a dark letter, then draws: gunStorePos G (`#f472b6`, ammu), up to 8 fuel
F, up to 14 bus B, up to 8 pizza P, hospital H, up to 6 metro M, and every `extraPois` entry with
its own letter/colour (park K, civic C, construction X, night market N, beach B, parking P,
subway U, harbor H, lighthouse L).

**Validation:** `node --check js/game.js` OK; fresh load `?v=g2phase8` zero console errors; world
data present (gun 1, fuel 4, bus 7, pizza 7, hospital 1, metro 5, extra POIs 13); full-map
screenshot shows all pin types including beach/harbor markers at the bottom edge; zero console
errors after opening the map.

---

## Gemini code generation — Phase 9: full-map POI filter (ALL / SERVICES / TRAVEL / PLACES)

**Prompt sent:** asked Gemini for 2 patches adding a filter row to the full-map overlay and gating
the Phase-8 POI pins by category, with exact snippets of the services row, service binding loop and
POI draw block. User asked for auto-processing without further confirmation.

**Gemini output (valid; applied verbatim):**
- PATCH 1 — `js/game.js`: added `data-mapfilter` buttons ALL FILTERS / SERVICES / TRAVEL / PLACES
  to the overlay, with outline sync from `this._mapFilter` and click → set filter, sync outlines,
  `this._openFullMap()` redraw (overlay stays open).
- PATCH 2 — `js/game.js`: added `showServices`/`showTravel`/`showPlaces` booleans (`all` shows all)
  and gated the existing drawPin calls; SERVICES = gun/fuel/pizza/hospital, TRAVEL = bus/metro,
  PLACES = extraPois (park/civic/construction/night market/beach/parking/subway/harbor/lighthouse).

**Validation:** `node --check js/game.js` OK; fresh load `?v=g2phase9` zero console errors; all 4
filter buttons present with active yellow outline; canvas colored-pin pixels changed
ALL 18787 → SERVICES 14197 → TRAVEL 13506 → PLACES 13377, confirming categories actually toggle;
map stays open and redraws; zero console errors after all clicks.

---

## Gemini code generation — Phase 10: POI legend on the full map

**Prompt sent:** asked Gemini for 1 patch inserting a legend line under the Phase-9 filter row,
listing every map letter (G ammu, F fuel, B bus/beach, P pizza/park, H hospital/harbor, M metro,
K park, C civic, X site, N market, U subway, L lighthouse), inline styles only.

**Gemini output (valid; applied verbatim):** `js/game.js` innerHTML legend div with spans between
the filter row and the CLOSE action; no logic, IDs, imports or CSS changes.

**Validation:** `node --check js/game.js` OK; fresh load `?v=g2phase10` zero console errors; full
map overlay contains the legend (G AMMU … L LIGHTHOUSE), still 4 filter buttons and 5 service
buttons; zero console errors after opening the map.

---

## Gemini code generation — Phase 11: enforce mission level gating in _startMission

**Finding:** the JOB panel disables missions above the player's level, but `_startMission(id)` did
not check `minLevel`, so any direct start bypassed the level system.

**Prompt sent:** gave Gemini the exact `_startMission` opening block and the JOB-panel gating
formula (`curLevel = prof.level || this.level || 1`), asked for one patch inserting the check
after `isReplay` and before the ACT toast.

**Gemini output (valid; applied verbatim):**
```
const minLv = def.minLevel || 1;
const curLv = prof.level || this.level || 1;
if (curLv < minLv) {
  if (typeof this._toast === 'function') this._toast('NEED LEVEL ' + minLv, 1600);
  return;
}
```

**Validation:** `node --check js/game.js` OK; fresh load `?v=g2phase11` zero console errors; at
profile LV1 `s_g2_lv10_master_of_chaos` is refused (no active mission) and `s_g2_lv1_old_cousin`
starts; with profile LV12 the LV10 mission starts; profile level restored to 1 afterwards; zero
console errors.

---

## Step 12 (direct-authored) — boat access from the vehicle shop

**Finding:** `VEHICLE_TYPES.boat`, the coastal beach, ocean and boat float physics all exist, but
there was no way for a free-roam player to obtain a boat: `index.html` had no `data-vehicle="boat"`
button, so the beach/boat content was unreachable.

**Change (`index.html` only):** added
`<button type="button" data-vehicle="boat" data-category="utility">BOAT - FREE (DOCK)</button>`
next to DELIVERY VAN. The existing shop handler already accepts any `VEHICLE_TYPES` key
(`boat` included) and calls `car.setVehicleType(vType)`.

**Validation:** fresh load `?v=boat-access` zero console errors; clicking the new button set
`meowGame.currentVehicle = 'boat'`, `car.vehicleType = 'boat'` with 0 wheels, and `ownedVehicles`
now includes boat; `car._isWater(0,1040)` true on the ocean and false on a street; zero console
errors after the click.

---

## Step 13 (direct-authored) — 17-act story campaign (jar-style long story)

**Finding:** the story was only 8 acts, while the jar game has a long mission campaign. All the
pieces already existed as missions (`s_story_1..8` plus the jar story pack), so no new engine or
mission types were needed.

**Change (`js/config.js`):** expanded `ACTS` from 8 to **17 acts**, chaining existing, unique
missions in narrative order:
1 WELCOME TO MEOW CITY · 2 AN OLD COUSIN · 3 LITTLE T. AT THE BEACH · 4 EARN YOUR STRIPES ·
5 RIVAL GANGS · 6 SPY ON THE RIVAL GANG · 7 GET EL TORO'S WHEELS · 8 BIG JOB · 9 ROB THE BANK ·
10 BETRAYAL · 11 COUSIN KILLED · 12 THE SECRET HOSPITAL · 13 REVENGE · 14 AVENGE JUAN ·
15 GANG WAR IN THE HARBOR · 16 BLOW UP DA BOAT · 17 THE FINAL SHOWDOWN.

`_isStoryUnlocked` already gates act N on act N-1 completion, so the longer chain works with no
code changes.

**Validation:** `node --check js/config.js` OK; all 17 act mission ids exist in `MISSION_LIST`
with no duplicates; fresh load `?v=story17` zero console errors; mission registry 0 issues;
JOB panel shows 127 items with 17 STORY tags; gating checked by swapping `missionsCompleted` in
localStorage: act 2 locked with no progress, unlocked after `s_story_1`, act 3 still locked until
act 2 is done (profile restored afterwards).

---

## Step 14 (direct-authored) — JOB panel starts with STORY only

**Request:** "make start by story only".

**Change:**
- `index.html`: added a `#mission-filter` row with `STORY` and `ALL` buttons above the mission list.
- `js/game.js`: constructor sets `this._missionFilter = 'story'`; `_openMissions()` filters the list
  to `_isStoryMission(m)` missions when the filter is STORY (default), highlights the active button
  with a yellow outline, and rebinds both buttons on each open (STORY → ALL → STORY).
  Nothing else changed; the full 127-mission list is one tap away under ALL.

**Validation:** `node --check js/game.js` OK; fresh load `?v=storyfirst` zero console errors; JOB
panel opens with **17 story missions only**, ALL shows **127**, switching back shows 17 again;
active outline follows the selection; zero console errors after all clicks.

---

## Analysis: our game vs Gangstar 2 (JAR) + Gemini plan (no code change)

**Prompt sent to Gemini:** full jar feature inventory, our current feature list, my 9-item gap
list (arrest/jail + bribe-to-keep-weapons, combat depth cover/crouch/dodge/drive-by, radio, photo
& movie studio, shop economy, stealth/climb, phone-booth contacts, dual weapons, morgue/laundry/
escort/studio), real-identifier whitelist, and a request for (A) gap validation, (B) P0/P1/P2
priority, (C) 3-5 line sketches using real systems, (D) the single next code-generation item with
files/functions to send snippets from.

**Gemini reply (summary):**
- Validated all 9 gaps. Corrections: the jar story is a linear sequence of ~50-60 beats (not
  ~100), and its map "area change" is a radar/area view, not teleportation; our 127-mission
  17-act structure already exceeds the jar's breadth.
- Added: (10) vehicle sell/repair quick actions, (11) named jar vessels/landmarks as POIs
  (MS Virginia, MS Prairie Dog, crane docks, West Block, Beverly Hills, Movie Studios, Secret
  Hospital), (12) map remaining jar beats (STEALTH, FOLLOW THE GIRL, TAKE PICTURES, ESCORT MODE)
  onto existing mission types before inventing engines.
- Priority: P0 arrest/jail+bribe, drive-by+dodge/crouch, phone booth contacts; P1 radio, dual
  weapons, repair/sell + candy/movie trading, photo/studio/escort beats; P2 stealth cones +
  climb/jump, cover system + named props.
- Recommended next: **#1 arrest/jail + bribe-to-keep-weapons**, snippets needed from `js/game.js`
  wanted/health update loop, `_updateHud`, `_toast`, respawn/weapon reset, and `index.html` only if
  an overlay container is needed.

**Status:** no game code changed; next code-generation step queued.

---

## Gemini code generation — Phase 12: arrest / BUSTED flow with bribe choice (applied + corrected)

**Prompt sent:** the full jar roadmap as context, then this step only, with exact snippets of
`_bribeCops`, `_readInput`, the wanted-decay block, the `carPos`/`activePos`/`world.update` lines,
the police unit shape and the real player/weapon fields. Asked for 3 surgical patches.

**Gemini output (applied):**
- PATCH 1 — `js/game.js`: new `_arrestPlayer()` (BUSTED overlay with BRIBE $cost or GO TO JAIL)
  and `_closeArrestPrompt(bribed)` (bribe clears wanted and keeps weapons; jail clears wanted,
  resets weapon to fists and ammo/reserve to 0, restores health and teleports to the hospital).
- PATCH 2 — `js/game.js`: `_readInput` returns neutral input while paused or the arrest prompt
  is open.
- PATCH 3 — `js/game.js`: arrest trigger (wanted 3+, police within 9 m, slow/on foot for 1.2 s).

**Corrections needed after testing (direct-authored):**
- The wanted check used `wanted >= 3` but wanted decays 0.12/s, so it dropped below 3 before the
  1.2 s timer could fill; changed to `Math.round(wanted) >= 3` (matches the HUD stars).
- Gemini placed the trigger in the early play block before `activePos` is declared (TDZ), which
  would have thrown on the first played frame; moved the block after `world.update`/`_checkToll`.

**Validation:** `node --check js/game.js` OK; fresh load `?v=arrest3` zero console errors; drove 30
manual frames with a police unit at the player and wanted 3 → BUSTED overlay shown. BRIBE:
coins 5000 → 3500, wanted → 0, weapons kept. JAIL (coins 0, bribe disabled): weapon → fists,
ammo/reserve → 0, health → max, wanted → 0, car teleported to the hospital (distance 0).
Test profile restored; zero console errors throughout.

---

## Gemini code generation — Phase 13: drive-by shooting (applied as generated)

**Prompt sent:** roadmap context + exact `_shoot` snippets (guard, cone, facing, enemy loop,
shoot_vehicle loop, range-challenge loop) + real conventions (car forward is
`(-sin(heading), -cos(heading))`), asking for 2 patches.

**Gemini output (applied verbatim):**
- PATCH 1 — `js/game.js`: drive-by-aware guard (`inVehicle = !onFoot && car && !flightMode &&
  !rideMode`), wider vehicle cone (0.5 vs on-foot 0.65 + recoil), and `origin`/`heading`/`fx`/`fz`
  chosen from player or car.
- PATCH 2 — `js/game.js`: target loops use `origin.x/origin.z`; head-mesh headshot volume check is
  gated to on-foot only.

**Validation:** `node --check js/game.js` OK; fresh load `?v=driveby` zero console errors;
in the car with a pistol and an enemy placed 12 m ahead: enemy HP 60 → 36, ammo 12 → 11;
on-foot regression with an enemy 10 m ahead: HP 60 → 36, ammo 12 → 11; zero console errors.

---

## Gemini code generation — Phase 14: evasive dodge + crouch shot (applied as generated)

**Prompt sent:** roadmap context + exact `_updateFoot` movement lines, enemy attack condition,
`_shoot` cone line, fire-button binding, `_updateHud` weapon-button block and the on-foot button
HTML; asked for 6 patches.

**Gemini output (applied verbatim):**
- PATCH 1 — `index.html`: DODGE button (inline-positioned above FIRE, amber style, shown on foot).
- PATCH 2 — `js/game.js`: `_tryDodge(dirKey)` before `_updateFoot`; direction from forward/back/
  left/right or from the foot dial/steer when no key; 0.25 s dodge, 1.5 s cooldown, toast.
- PATCH 3 — `js/game.js`: `_updateFoot` decrements the dodge cooldown, detects a same-direction
  double-tap within 0.35 s (keyboard), applies 16 m/s dodge displacement inside the existing
  blocked check.
- PATCH 4 — `js/game.js`: enemies cannot land a hit while `_dodgeTimer > 0`.
- PATCH 5 — `js/game.js`: tighter shot cone (0.4) during a dodge = crouch shot.
- PATCH 6 — `js/game.js`: DODGE click binding and HUD visibility toggle by `onFoot`.

**Validation:** `node --check js/game.js` OK; fresh load `?v=dodge` zero console errors; DODGE
visible on foot, hidden in a car; one dodge frame moved the player 0.8 m at 16 m/s, second dodge
blocked by cooldown; enemy hit dealt 0 damage during dodge and 4 after it; a target at cone dot 0.5
was hit during the dodge (HP 60 → 36) and missed normally (HP 60); zero console errors.

---

## Phase 15: phone-booth contact menu (Gemini round stalled; implemented directly)

**Gemini attempt:** sent a detailed 4-patch prompt (world booth builder + POI, `_openContacts`
overlay, `_talkNearestNpc` fallback, HUD TALK visibility) with exact snippets. The message
submitted but no answer arrived; after a reload the message was gone from the chat history, so the
round produced no code.

**Direct implementation (same design):**
- `js/world.js`: `_buildPhoneBooths()` builds 4 booths (safehouse + downtown + 2 boardwalk),
  pushes `this.phoneBooths` and `☎` POIs; called after `_buildHospital()`.
- `js/game.js`: `_openContacts()` overlay (TAXI / JOBS / WEAPONS / CAR RENTAL / BRIBE / HANG UP)
  dispatching to the real HUD buttons; `_talkNearestNpc()` opens it when near a booth; the TALK
  button now appears near booths as well as story NPCs.

**Validation:** `node --check` world+game OK; fresh load `?v=phonebooth` zero console errors;
4 booths and 4 phone POIs; TALK visible at a booth; contacts overlay opened with 5 contact buttons;
TAXI contact toggled taxi mode and closed the overlay; zero console errors.

---

## Phase 16: radio stations (direct-authored; Gemini chat was unreliable)

**Change:**
- `js/config.js`: `RADIO_STATIONS` (MEOW FM 98.7, CAT ROCK 101.3, LATIN HEAT 104.5, G-FUNK
  106.1, EL TORO RADIO 107.9) with tone/colour per station.
- `js/audio.js`: `radioJingle(baseFreq)` - short two-note procedural jingle, no external audio.
- `js/game.js`: imported the stations, `radioStation` state, `_cycleRadio()` (station → jingle
  → toast `NAME freq FM` → HUD), `#` / Digit3 key, RADIO HUD button (car only, hidden on foot).
- `index.html`: RADIO button in the HUD action row.

**Validation:** `node --check` config/game/audio OK; fresh load `?v=radio` zero console errors;
RADIO visible in car and hidden on foot; button click cycled station 0 → 1 (`RADIO 2`) and the
`#` key 1 → 2 (`RADIO 3`); zero console errors.

---

## Phase 17: dual wield weapon upgrade (direct-authored)

**Change:**
- `index.html`: `DUAL WIELD — $1500` button in the ammu panel.
- `js/cityStorage.js`: `dualWield` in the default profile and sanitizer (so it persists).
- `js/game.js`: `this.dualWield` from the profile; purchase handler ($1500, saved to profile);
  `_shoot` now uses `dual` for non-fist weapons: 40% faster fire (cooldown ×0.6), ×1.6 damage,
  and 2 ammo per shot when at least 2 rounds remain; HUD shows `WEAPON: X DUAL`.

**Validation:** `node --check` game + cityStorage OK; fresh load `?v=dual` zero console errors;
buying with 5000 coins set dual true, coins 3500 and persisted `dualWield: true`; a dual pistol shot
took an enemy from 100 → 61.6 HP (38.4 damage), ammo 12 → 10, cooldown 0.15, HUD contained DUAL;
profile restored afterwards; zero console errors.

---

## Phase 18: vehicle sell + candy/movie trading economy (direct-authored)

**Change:**
- `index.html`: `SELL VEHICLE` button in the garage panel.
- `js/game.js`: sell handler pays 40% of the vehicle's `SHOP.prices` value (min $100), removes it
  from `ownedVehicles`, switches to sedan and saves the profile.
- `js/cityStorage.js`: persisted `candyQty`, `candyAvg`, `movieOwned`, `moviePromo`.
- `js/game.js`: `_candyPrice()` (market price swings with time), `_openTrade()` overlay reachable
  from the phone-booth CONTACTS menu: buy candy ($100, tracked average price), sell all at market
  price with profit readout, buy a movie ($500), promote it ($200 per level). A movie pays
  `$25 × (1 + promo)` every 30 s of play in `_loop`.

**Validation:** `node --check` game + cityStorage OK; fresh load `?v=trade` zero console errors;
bought 2 candy (coins 1000 → 800, avg $100), sold at $100 (coins → 1000, stock 0), bought movie
and 1 promo (coins → 300); movie income paid +$50 after 30 s and reset its timer; selling a bus
paid +$720 and switched to sedan with the bus removed from the garage; profile restored; zero
console errors.

---

## Phase 19: photo / paparazzi missions (direct-authored)

**Change:**
- `js/config.js`: two photo missions - `s_photo_1` SNAP HAPPY (LV2, 3 targets, 120 s) and
  `s_photo_2` THE PRESS (LV5, 4 targets, 140 s).
- `js/audio.js`: `shutter()` camera sound.
- `js/game.js`: new `photo` mission type - `_startMission` spawns N celebrity figures (cylinder
  body + sphere head) on street points inside `_missionScene`; `_createPhotoTarget` builds them
  once at start (no per-frame geometry); FIRE during a photo mission calls `_takePhoto()`
  (no ammo, no wanted increase): a subject within 45 m and inside the facing cone is marked and
  hidden, progress updates, and the mission completes when all are shot; HUD text `PHOTOS x/N`.

**Validation:** `node --check` config/game/audio OK; fresh load `?v=photo` zero console errors;
mission registry 0 issues; `s_photo_1` started with 3 targets and HUD `PHOTOS 0/3 • 120s`;
photographing all 3 completed it (+$350, scene cleared); a shot facing away made no progress;
zero console errors.

---

## Phase 20: BUSTED choice countdown timer (direct-authored)

**Change (`js/game.js`):** `_arrestPlayer()` now sets an 8 s `_arrestChoiceTimer` and renders a
red `JAIL IN 8s` line in the BUSTED overlay. `_loop` counts it down while the prompt is open
(updating the DOM only when the displayed second changes) and auto-calls
`_closeArrestPrompt(false)` at zero, so the player is jailed if they don't choose. Choosing
bribe or jail clears the timer.

**Validation:** `node --check js/game.js` OK; fresh load `?v=arrest-timer` zero console errors;
timer started at `JAIL IN 8s`, showed `JAIL IN 6s` after 3 s, prompt still open; after 9 s it
auto-jailed (overlay hidden, weapon fists, wanted 0). With $5000, clicking BRIBE at 3 stars
deducted $1500, kept the SMG and no jail happened after the timer window; zero console errors.

---

## Phase 21: on-foot jump + low-obstacle hop (direct-authored)

**Change:**
- `index.html`: JUMP button (green, above AIM) on foot.
- `js/game.js`: `_tryJump()` (0.45 s hop, 0.8 s cooldown); `_updateFoot` counts the jump and
  cooldown down, skips colliders with `height <= 1.1` while airborne (you can hop low walls but
  not tall buildings), and lifts the player mesh by a `sin` arc up to 0.9 m without changing the
  physics ground height. Bound to the JUMP button, Space on foot, and shown/hidden with onFoot.

**Validation:** `node --check js/game.js` OK; fresh load `?v=jump` zero console errors; against a
0.8 m-high test collider the player stopped at z=0.31 walking but passed to z=1.86 while jumping
(mesh hop 0.78 m); a 2.0 m collider still blocked at z=0.31 during the jump; JUMP visible on foot
and hidden in a car; test colliders removed; zero console errors.

---

## Phase 22: JAILED sentence timer (direct-authored)

**Change (`js/game.js`):** choosing JAIL (or the 8 s BUSTED timer expiring) no longer teleports
instantly. It applies the penalties (weapons/ammo lost, wanted 0, health full), sets
`_jailed = true` with a 5 s `_jailTimer`, and shows a JAILED overlay with `RELEASED IN Ns`.
`_loop` counts it down, keeps the car stopped, blocks input via `_readInput`, and at zero calls
`_releaseFromJail()` (teleport to the hospital, hide the overlay, toast). `_arrestPlayer` cannot
retrigger while jailed.

**Validation:** `node --check js/game.js` OK; fresh load `?v=jailtimer` zero console errors;
choosing JAIL showed `RELEASED IN 5s`, still jailed at 2 s (`RELEASED IN 4s`), released after
5 s with the overlay hidden and the car at the hospital (distance 0); profile restored; zero
console errors.

---

## Phase 23: stealth guard vision cones (direct-authored)

**Change:**
- `js/config.js`: `s_stealth_1` INFILTRATION (LV3, 4 guards, 150 s) and `s_stealth_2` QUIET NIGHT
  (LV6, 6 guards, 180 s), type `stealth`.
- `js/game.js`: `_startMission` stealth branch enters foot and spawns guards via `_spawnEnemies`,
  then `_makeStealthGuard` marks each with a patrol angle and a translucent yellow cone mesh
  (built once, child of the guard). `_updateEnemies` makes unalerted guards slowly patrol and
  checks the player against their cone (16 m, dot > 0.45): 0.8 s of exposure sets `alerted`,
  turns the cone red and toasts DETECTED; alerted guards chase normally. `_killEnemy` advances
  stealth progress and completes the mission; `_missionText` shows `STEALTH x/N`.

**Validation:** `node --check` config + game OK; fresh load `?v=stealth` zero console errors;
`s_stealth_1` spawned 4 guards each with a cone, HUD `STEALTH 0/4 • 150s`; a guard facing the
player alerted after 0.8 s with its cone turned red (0xef4444), while a guard facing away stayed
unalerted (seeTimer 0); killing all 4 completed the mission (+$705) with the registry at 0 issues;
profile restored; zero console errors.
