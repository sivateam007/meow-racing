import * as THREE from 'three';
import {
  WORLD_CFG,
  TRAFFIC_CFG,
  PED_CFG,
  VEHICLE_TYPES,
  SURVIVAL,
  TERRAIN,
  FUEL,
  PIZZA,
  TRAIN,
  COLORS,
  STORY_NPCS,
  TERRITORIES,
  SAFEHOUSE,
  clamp,
  lerp,
  randRange
} from './config.js';
import { VEHICLE_SHARED } from './car.js';

export class World {
  constructor(scene, sunLight = null) {
    this.scene = scene;
    this.sunLight = sunLight;
    this.time = 0;
    this.lightPhase = 0;

    this.cityGroup = new THREE.Group();
    this.trafficGroup = new THREE.Group();
    this.pedGroup = new THREE.Group();

    this.scene.add(this.cityGroup);
    this.scene.add(this.trafficGroup);
    this.scene.add(this.pedGroup);
    this.extraPois = [];   // Part C: extra map markers for city features
    this.waterAreas = [];  // boat water physics: ocean/lake regions

    this.streetCoords = [];
    this.blockCenters = [];
    this.colliders = [];
    this.trafficLights = [];
    this.trafficPool = [];
    this.pedPool = [];
    this._gameQuality = 'high';
    this.busStops = [];
    this.collectibles = [];
    this.weather = { raining: false, snowing: false, timer: 0, flash: 0 };
    this._baseSunIntensity = sunLight ? sunLight.intensity : 1;

    this._windowTextureCache = [];
    this._buildWindowTextures();
    this.buildCity();
    this.buildTraffic();
    this.buildPedestrians();
  }

_buildWindowTextures() {
const palettes = [
      { wallTop: '#64748b', wallBot: '#475569', frame: '#1e293b', lit: ['#fde68a', '#fef3c7', '#cbd5e1'], dark: '#1e293b', blind: '#475569' },
      { wallTop: '#9a3412', wallBot: '#7c2d12', frame: '#27272a', lit: ['#fde68a', '#fef3c7', '#cbd5e1'], dark: '#0f172a', blind: '#57534e' },
      { wallTop: '#d6c7a1', wallBot: '#b8a67c', frame: '#3f3f46', lit: ['#fef3c7', '#fde68a', '#cbd5e1'], dark: '#1e293b', blind: '#78716c' },
      { wallTop: '#cbd5e1', wallBot: '#94a3b8', frame: '#1e293b', lit: ['#fde68a', '#fef3c7', '#cbd5e1'], dark: '#0f172a', blind: '#64748b' },
      { wallTop: '#475569', wallBot: '#334155', frame: '#0f172a', lit: ['#cbd5e1', '#fef3c7', '#fde68a'], dark: '#0f172a', blind: '#334155' },
      { wallTop: '#c2593f', wallBot: '#9a3f29', frame: '#1e293b', lit: ['#fde68a', '#fef3c7', '#cbd5e1'], dark: '#1e293b', blind: '#64748b' },
      { wallTop: '#e7dcc8', wallBot: '#cbbba0', frame: '#334155', lit: ['#fef3c7', '#fde68a', '#cbd5e1'], dark: '#0f172a', blind: '#78716c' },
      { wallTop: '#3f3f46', wallBot: '#27272a', frame: '#09090b', lit: ['#fde68a', '#fef3c7', '#cbd5e1'], dark: '#0f172a', blind: '#52525b' },
      { wallTop: '#6b705c', wallBot: '#525646', frame: '#1e293b', lit: ['#fef3c7', '#fde68a', '#cbd5e1'], dark: '#0f172a', blind: '#57534e' },
      { wallTop: '#3b6e75', wallBot: '#2b5359', frame: '#0f172a', lit: ['#fde68a', '#fef3c7', '#cbd5e1'], dark: '#1e293b', blind: '#475569' }
    ];

    this._windowTextureCache = palettes.map((pal, pIdx) => {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');

      const grad = ctx.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0, pal.wallTop);
      grad.addColorStop(1, pal.wallBot);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);

      // Subtle vertical grime streaks
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      for (let gx = 6 + ((pIdx * 19) % 24); gx < 124; gx += 28) {
        ctx.fillRect(gx, 0, 3, 128);
      }

      const cols = 4;
      const rows = 8;
      const cellW = 128 / cols;
      const cellH = 128 / rows;
      const winW = 18;
      const winH = 9;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const wx = Math.round(c * cellW + (cellW - winW) * 0.5);
          const wy = Math.round(r * cellH + (cellH - winH) * 0.5);
          const hash = (r * 7 + c * 13 + pIdx * 5) % 11;

          // Window frame
          ctx.fillStyle = pal.frame;
          ctx.fillRect(wx - 1, wy - 1, winW + 2, winH + 2);

          if (hash < 4) {
            ctx.fillStyle = pal.lit[(r + c + pIdx) % pal.lit.length];
            ctx.fillRect(wx, wy, winW, winH);
            // Half blind / curtain on select lit panes
            if (hash === 1) {
              ctx.fillStyle = pal.blind;
              ctx.fillRect(wx, wy, winW, Math.round(winH * 0.42));
            }
          } else {
            ctx.fillStyle = pal.dark;
            ctx.fillRect(wx, wy, winW, winH);
          }

          // Center mullion
          ctx.fillStyle = pal.frame;
          ctx.fillRect(wx + Math.floor(winW * 0.5), wy, 1, winH);

          // Small AC ledge under select windows
          if (hash === 3 && c % 2 === 1) {
            ctx.fillStyle = 'rgba(203, 213, 225, 0.45)';
            ctx.fillRect(wx + 2, wy + winH + 1, winW - 4, 2);
          }
        }
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    });

    return this._windowTextureCache;
  }

  buildCity() {
    this.cityGroup.clear();
    this.streetCoords.length = 0;
    this.blockCenters.length = 0;
    this.colliders.length = 0;
    if (this.extraPois) this.extraPois.length = 0;   // reset city-feature markers
    this.trafficLights.length = 0;

    const pitch = WORLD_CFG.blockSize + WORLD_CFG.roadWidth;
    const totalStreets = WORLD_CFG.blocksPerSide + 1;
    const startCoord = -WORLD_CFG.halfSpan + WORLD_CFG.roadWidth * 0.5;

    for (let i = 0; i < totalStreets; i++) {
      this.streetCoords.push(startCoord + i * pitch);
    }
    this.streetStart = startCoord;
    this.streetPitch = pitch;
    this.intersectionGrid = [];
    for (let i = 0; i < totalStreets; i++) {
      this.intersectionGrid[i] = [];
      for (let j = 0; j < totalStreets; j++) {
        const ix = this.streetCoords[i];
        const iz = this.streetCoords[j];
        this.intersectionGrid[i][j] = { ix, iz, key: `${ix.toFixed(1)},${iz.toFixed(1)}` };
      }
    }

    for (let bx = 0; bx < WORLD_CFG.blocksPerSide; bx++) {
      for (let bz = 0; bz < WORLD_CFG.blocksPerSide; bz++) {
        const cx = startCoord + WORLD_CFG.roadWidth * 0.5 + WORLD_CFG.blockSize * 0.5 + bx * pitch;
        const cz = startCoord + WORLD_CFG.roadWidth * 0.5 + WORLD_CFG.blockSize * 0.5 + bz * pitch;
        this.blockCenters.push({ x: cx, z: cz, bx, bz });
      }
    }

    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x4b7a3f,
      roughness: 0.94,
      metalness: 0.02
    });
    const groundMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(20000, 20000),
      groundMat
    );
    groundMesh.rotation.x = -Math.PI * 0.5;
    groundMesh.position.y = -0.5;
    groundMesh.receiveShadow = true;
    this.cityGroup.add(groundMesh);
    this.groundMat = groundMat;

    const cityPad = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_CFG.gridSpan + 40, WORLD_CFG.gridSpan + 40),
      new THREE.MeshStandardMaterial({ color: COLORS.asphalt, roughness: 0.88, metalness: 0.06 })
    );
    cityPad.rotation.x = -Math.PI * 0.5;
    cityPad.position.y = 0;
    cityPad.receiveShadow = true;
    this.cityGroup.add(cityPad);
    this.cityPadMat = cityPad.material;

    const stripeMat = new THREE.MeshBasicMaterial({ color: COLORS.laneLine });
    const edgeMat = new THREE.MeshBasicMaterial({ color: COLORS.roadEdge });
    const crosswalkMat = new THREE.MeshBasicMaterial({ color: COLORS.crosswalk });
    const sidewalkMat = new THREE.MeshStandardMaterial({
      color: COLORS.sidewalk,
      roughness: 0.82,
      metalness: 0.05
    });
    this.sidewalkMat = sidewalkMat;

    const dashGeo = new THREE.PlaneGeometry(0.22, 4.2);
    dashGeo.rotateX(-Math.PI * 0.5);
    const edgeGeoX = new THREE.PlaneGeometry(WORLD_CFG.gridSpan, 0.24);
    edgeGeoX.rotateX(-Math.PI * 0.5);
    const edgeGeoZ = new THREE.PlaneGeometry(0.24, WORLD_CFG.gridSpan);
    edgeGeoZ.rotateX(-Math.PI * 0.5);
    const cwStripeGeo = new THREE.PlaneGeometry(0.65, 2.8);
    cwStripeGeo.rotateX(-Math.PI * 0.5);

    for (const sCoord of this.streetCoords) {
      const edgeNorth = new THREE.Mesh(edgeGeoX, edgeMat);
      edgeNorth.position.set(0, 0.02, sCoord - WORLD_CFG.roadWidth * 0.5 + 0.16);
      this.cityGroup.add(edgeNorth);

      const edgeSouth = new THREE.Mesh(edgeGeoX, edgeMat);
      edgeSouth.position.set(0, 0.02, sCoord + WORLD_CFG.roadWidth * 0.5 - 0.16);
      this.cityGroup.add(edgeSouth);

      const edgeWest = new THREE.Mesh(edgeGeoZ, edgeMat);
      edgeWest.position.set(sCoord - WORLD_CFG.roadWidth * 0.5 + 0.16, 0.02, 0);
      this.cityGroup.add(edgeWest);

      const edgeEast = new THREE.Mesh(edgeGeoZ, edgeMat);
      edgeEast.position.set(sCoord + WORLD_CFG.roadWidth * 0.5 - 0.16, 0.02, 0);
      this.cityGroup.add(edgeEast);

      for (let d = -WORLD_CFG.halfSpan + 4; d < WORLD_CFG.halfSpan - 4; d += 8.5) {
        const isNearIntersection = this.streetCoords.some(
          (ic) => Math.abs(d - ic) < WORLD_CFG.roadWidth * 0.65
        );
        if (isNearIntersection) continue;

        const dashZ = new THREE.Mesh(dashGeo, stripeMat);
        dashZ.position.set(sCoord, 0.025, d);
        this.cityGroup.add(dashZ);

        const dashX = new THREE.Mesh(dashGeo, stripeMat);
        dashX.rotation.y = Math.PI * 0.5;
        dashX.position.set(d, 0.025, sCoord);
        this.cityGroup.add(dashX);
      }
    }

    for (const ix of this.streetCoords) {
      for (const iz of this.streetCoords) {
        const halfRoad = WORLD_CFG.roadWidth * 0.5;
        for (let k = -4; k <= 4; k += 2) {
          const offset = k * 1.15;

          const cwN = new THREE.Mesh(cwStripeGeo, crosswalkMat);
          cwN.position.set(ix + offset, 0.03, iz - halfRoad - 1.5);
          this.cityGroup.add(cwN);

          const cwS = new THREE.Mesh(cwStripeGeo, crosswalkMat);
          cwS.position.set(ix + offset, 0.03, iz + halfRoad + 1.5);
          this.cityGroup.add(cwS);

          const cwW = new THREE.Mesh(cwStripeGeo, crosswalkMat);
          cwW.rotation.y = Math.PI * 0.5;
          cwW.position.set(ix - halfRoad - 1.5, 0.03, iz + offset);
          this.cityGroup.add(cwW);

          const cwE = new THREE.Mesh(cwStripeGeo, crosswalkMat);
          cwE.rotation.y = Math.PI * 0.5;
          cwE.position.set(ix + halfRoad + 1.5, 0.03, iz + offset);
          this.cityGroup.add(cwE);
        }

        this._createIntersectionTrafficLight(ix, iz);
      }
    }

    const lampPoleMat = new THREE.MeshStandardMaterial({
      color: COLORS.lampPole,
      roughness: 0.5,
      metalness: 0.7
    });
    const lampBulbMat = new THREE.MeshBasicMaterial({ color: COLORS.lampGlow });
    const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 6.2, 8);
    const bulbGeo = new THREE.SphereGeometry(0.32, 8, 8);

    const bSpan = WORLD_CFG.blockSize;
    const swW = WORLD_CFG.sidewalkWidth;
    const swH = WORLD_CFG.sidewalkHeight;
    const innerSpan = Math.max(8, bSpan - swW * 2);

    const totalBlocks = this.blockCenters.length;
    this.pizzaBlockKeys = new Set([
      Math.floor(totalBlocks * 0.16),
      Math.floor(totalBlocks * 0.46),
      Math.floor(totalBlocks * 0.76)
    ]);
    this.landmarkBlockKey = this.blockCenters.length > 0 ? Math.floor(this.blockCenters.length * 0.56) : -1;
    this.fuelBlockKeys = new Set(
      [0.30, 0.55, 0.66, 0.88]
        .map((f) => Math.floor(totalBlocks * f))
        .filter((i) => !this.pizzaBlockKeys.has(i))
    );
    // Step 76 city expansion: blocks reserved for hand-built features so the
    // generic building/decor loops skip them. Index math matches the push order
    // above: blockIndex = bx * blocksPerSide + bz.
    const bpS = WORLD_CFG.blocksPerSide;
    this.reservedBlockKeys = new Set([
      9 * bpS + 9,    // Central Park
      10 * bpS + 9,   // Civic Center (city hall + plaza)
      8 * bpS + 10,   // Night Market
      9 * bpS + 10,   // Construction Site
      10 * bpS + 16,  // Beach Plaza (west half)
      11 * bpS + 16   // Beach Plaza (east half)
    ]);

    this._buildingMats = [];
    const houseRoofMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.8 });
    const gableGeo = new THREE.BoxGeometry(1, 0.3, 1);

    for (let blockIndex = 0; blockIndex < this.blockCenters.length; blockIndex++) {
      const block = this.blockCenters[blockIndex];
      const sidewalkMesh = new THREE.Mesh(
        new THREE.BoxGeometry(bSpan, swH, bSpan),
        sidewalkMat
      );
      sidewalkMesh.position.set(block.x, swH * 0.5, block.z);
      sidewalkMesh.receiveShadow = true;
      this.cityGroup.add(sidewalkMesh);

      const lampOffsets = [
        [-bSpan * 0.44, -bSpan * 0.44],
        [bSpan * 0.44, bSpan * 0.44]
      ];
      for (const [lx, lz] of lampOffsets) {
        const pole = new THREE.Mesh(poleGeo, lampPoleMat);
        pole.position.set(block.x + lx, swH + 3.1, block.z + lz);
        pole.castShadow = true;
        this.cityGroup.add(pole);

        const bulb = new THREE.Mesh(bulbGeo, lampBulbMat);
        bulb.position.set(block.x + lx, swH + 6.2, block.z + lz);
        this.cityGroup.add(bulb);
      }

      if (this.pizzaBlockKeys.has(blockIndex) || (this.fuelBlockKeys && this.fuelBlockKeys.has(blockIndex)) || blockIndex === this.landmarkBlockKey || (this.reservedBlockKeys && this.reservedBlockKeys.has(blockIndex))) continue;

      const subMode = (block.bx + block.bz) % 3;
      const footprints =
        subMode === 0
          ? [
              { x: -innerSpan * 0.25, z: -innerSpan * 0.25, w: innerSpan * 0.42, d: innerSpan * 0.42 },
              { x: innerSpan * 0.25, z: -innerSpan * 0.25, w: innerSpan * 0.42, d: innerSpan * 0.42 },
              { x: -innerSpan * 0.25, z: innerSpan * 0.25, w: innerSpan * 0.42, d: innerSpan * 0.42 },
              { x: innerSpan * 0.25, z: innerSpan * 0.25, w: innerSpan * 0.42, d: innerSpan * 0.42 }
            ]
          : subMode === 1
            ? [
                { x: -innerSpan * 0.22, z: 0, w: innerSpan * 0.42, d: innerSpan * 0.88 },
                { x: innerSpan * 0.24, z: -innerSpan * 0.22, w: innerSpan * 0.4, d: innerSpan * 0.42 },
                { x: innerSpan * 0.24, z: innerSpan * 0.24, w: innerSpan * 0.4, d: innerSpan * 0.42 }
              ]
            : [
                { x: 0, z: -innerSpan * 0.22, w: innerSpan * 0.88, d: innerSpan * 0.42 },
                { x: -innerSpan * 0.22, z: innerSpan * 0.24, w: innerSpan * 0.42, d: innerSpan * 0.4 },
                { x: innerSpan * 0.24, z: innerSpan * 0.24, w: innerSpan * 0.4, d: innerSpan * 0.4 }
              ];

      for (const fp of footprints) {
        const height = randRange(WORLD_CFG.buildingMinHeight, WORLD_CFG.buildingMaxHeight);
        const tex = this._windowTextureCache[Math.floor(Math.random() * this._windowTextureCache.length)].clone();
        tex.needsUpdate = true;
        tex.repeat.set(Math.max(1, Math.round(fp.w / 6)), Math.max(1, Math.round(height / 8)));

        const bldgMat = new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.45,
          metalness: 0.25,
          emissive: 0xffffff,
          emissiveMap: tex,
          emissiveIntensity: 0
        });
        if (Array.isArray(this._buildingMats)) this._buildingMats.push(bldgMat);
        const bldgMesh = new THREE.Mesh(
          new THREE.BoxGeometry(fp.w, height, fp.d),
          bldgMat
        );
        const bx = block.x + fp.x;
        const bz = block.z + fp.z;
        bldgMesh.position.set(bx, swH + height * 0.5, bz);
        bldgMesh.castShadow = true;
        bldgMesh.receiveShadow = true;
        this.cityGroup.add(bldgMesh);

        if (height < 20 && blockIndex % 2 === 0) {
          for (const side of [-1, 1]) {
            const gable = new THREE.Mesh(gableGeo, houseRoofMat);
            gable.scale.set(fp.w * 0.62, 1, fp.d * 1.06);
            gable.position.set(bx + side * fp.w * 0.26, swH + height + 0.5, bz);
            gable.rotation.z = side * -0.4;
            gable.castShadow = true;
            this.cityGroup.add(gable);
          }
        }

        this.colliders.push({
          minX: bx - fp.w * 0.5,
          maxX: bx + fp.w * 0.5,
          minZ: bz - fp.d * 0.5,
          maxZ: bz + fp.d * 0.5,
          height
        });
      }
    }

    this._buildSkyline();
    this._buildOilDistrict();
    this._buildTerrain();
    this._buildGreenDistricts();
    this._buildDesertAirport();
    this._buildFuelStation();
    this._buildRailway();
    this._buildTrain();
    this._buildVehicleShop();
    this._buildNaturalHomes();
    this._buildCityGardens();
    this._enhanceStreetTrees();
    this._addGroundAO();
    this._decorateBuildings();
    this._addStreetDetails();
    this._buildStreetFurniture();
    this._buildCollectibles();
    this._buildDynamicBillboards();
    this._buildRoadDetails();
    this._enhanceRoads();
    this._applySurfaceMaterials();
    this._addEnvironmentReflections();
    this._buildSkyDome();
    this._addSkyClouds();
    this._buildRain();
    this._buildOpenWorld();
    this._buildVerticalCity();
    this._buildMonorail();
    this._buildDistricts();
    this._buildHospital();   // Gangstar-style hospital (heal + map)
    this._buildPhoneBooths();   // phone booths (contact menu + map)
    this._buildCoastalBeach();   // outside-city beach + ocean (Gangstar-style coast)
    this._buildCityLife();
    this._buildPropertyMarkers();
    this._buildSafehouse();
    this._buildTerritories();
    this._buildIsland();
    this._buildHarbour();
    this._buildCulDeSacs();
    // Gangstar-style hospital: building + heal/respawn + map marker
    this._buildHospital();
    this._buildMetro();
    this._buildRefinery();
    this._buildShopInteriors();
    this._buildStoryNPCs();
    this._buildPizzaShops();
    this._buildStarkTower();
    this._buildCityLandmarks();
    this._buildRooftopHelipads();
    this._buildPeripheralHighway();
    this._addHelipads();
    this._buildGunStore();
    this._buildOpenFrontInteriors();
    // Step 76 city expansion (direct-authored): park, civic center, construction
    // site, night market, beach plaza and pedestrian skybridges.
    this._buildCentralPark();
    this._buildCivicCenter();
    this._buildConstructionSite();
    this._buildNightMarket();
    this._buildBeachPlaza();
    this._buildSkybridges();
    // Rooftop World (Step 84+): rooftop parks; roofs are drivable via _surfaceHeightAt
    this._buildRooftopWorld();
    // Underground/vertical city (Step 88): multi-level parking garage
    this._buildParkingGarage();
    // Underground subway (Step 90): street-under track + ramps
    this._buildSubway();
    this._buildFeaturePois();   // Part C: map markers for city features
    this._addNightGlow();
    this._addCityBillboards();
    this._clearRoadColliders();
  }

  _buildOpenWorld() {
    if (!this.scene) return;
    if (this.openWorldGroup) this.scene.remove(this.openWorldGroup);

    const group = new THREE.Group();
    this.openWorldGroup = group;
    this.openWorldProps = [];

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.85 });
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.9 });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.95 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.8 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.8 });

    const trunkGeo = new THREE.CylinderGeometry(0.35, 0.55, 3.2, 6);
    const pineGeo = new THREE.ConeGeometry(2.1, 5.4, 7);
    const bushGeo = new THREE.IcosahedronGeometry(1.3, 0);
    const rockGeo = new THREE.DodecahedronGeometry(1.5, 0);
    const wallGeo = new THREE.BoxGeometry(6, 3.4, 5.4);
    const roofGeo = new THREE.ConeGeometry(4.6, 2.4, 4);

    const count = 110;
    const edge = WORLD_CFG.halfSpan - WORLD_CFG.roadWidth * 0.5;
    for (let i = 0; i < count; i++) {
      const prop = new THREE.Group();
      const kind = i % 4;
      const side = Math.floor(i / 4) % 4;
      const row = Math.floor(i / 4) % 8;
      const col = Math.floor(i / 32) % 5;
      const lateral = (row - 3.5) * 30;
      const radial = edge + 30 + col * 32;

      if (kind === 0) {
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.y = 1.6;
        const crown = new THREE.Mesh(pineGeo, pineMat);
        crown.position.y = 5.2;
        prop.add(trunk, crown);
      } else if (kind === 1) {
        const rock = new THREE.Mesh(rockGeo, rockMat);
        rock.position.y = 1;
        rock.rotation.set(randRange(0, 1), randRange(0, 3), randRange(0, 1));
        prop.add(rock);
      } else if (kind === 2) {
        const bush = new THREE.Mesh(bushGeo, bushMat);
        bush.position.y = 0.9;
        prop.add(bush);
      } else {
        const wall = new THREE.Mesh(wallGeo, wallMat);
        wall.position.y = 1.7;
        const roof = new THREE.Mesh(roofGeo, roofMat);
        roof.position.y = 4.5;
        roof.rotation.y = Math.PI * 0.25;
        prop.add(wall, roof);
      }

      let x = 0;
      let z = 0;
      let facing = 0;
      if (side === 0) { x = radial; z = lateral; facing = Math.PI * 0.5; }
      else if (side === 1) { x = -radial; z = lateral; facing = -Math.PI * 0.5; }
      else if (side === 2) { x = lateral; z = radial; facing = 0; }
      else { x = lateral; z = -radial; facing = Math.PI; }

      prop.position.set(x, -0.5, z);
      prop.rotation.y = kind === 3 ? facing : randRange(0, Math.PI * 2);
      prop.scale.setScalar(kind === 3 ? randRange(0.9, 1.15) : randRange(0.7, 1.4));

      group.add(prop);
      const entry = { group: prop, kind, side, row, col };
      this.openWorldProps.push(entry);
    }

    this._buildOutsideRoutes(edge);
    this.scene.add(group);
  }

  _buildOutsideRoutes(edge = 580) {
    if (!this.scene || typeof THREE === 'undefined') return;
    const asphalt = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.94 });
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const far = edge + 260;
    const ring = edge + 210;
    const routes = [
      { ax: edge, az: 0, bx: far, bz: 0 },
      { ax: -edge, az: 0, bx: -far, bz: 0 },
      { ax: 0, az: edge, bx: 0, bz: far },
      { ax: 0, az: -edge, bx: 0, bz: -far },
      { ax: ring, az: -ring, bx: ring, bz: ring },
      { ax: -ring, az: -ring, bx: -ring, bz: ring },
      { ax: -ring, az: ring, bx: ring, bz: ring },
      { ax: -ring, az: -ring, bx: ring, bz: -ring }
    ];
    this.outsideRoutes = routes;
    for (const r of routes) {
      const dx = r.bx - r.ax;
      const dz = r.bz - r.az;
      const len = Math.hypot(dx, dz);
      const road = new THREE.Mesh(new THREE.PlaneGeometry(12, len), asphalt);
      road.rotation.x = -Math.PI * 0.5;
      road.rotation.z = -Math.atan2(dz, dx);
      road.position.set((r.ax + r.bx) * 0.5, 0.02, (r.az + r.bz) * 0.5);
      this.scene.add(road);
      const count = Math.floor(len / 18);
      for (let i = 1; i < count; i++) {
        const t = i / count;
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 5), lineMat);
        dash.rotation.x = -Math.PI * 0.5;
        dash.rotation.z = road.rotation.z;
        dash.position.set(r.ax + dx * t, 0.04, r.az + dz * t);
        this.scene.add(dash);
      }
    }
  }

  _placeOpenProp(prop, cx, cz, minR, maxR) {
    const clear = (WORLD_CFG.halfSpan || 300) + 70;
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = randRange(minR, maxR);
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      if (Math.abs(x) < clear && Math.abs(z) < clear) continue;
      prop.group.position.set(x, -0.5, z);
      prop.group.rotation.y = Math.random() * Math.PI * 2;
      const s = randRange(0.7, 1.7);
      prop.group.scale.setScalar(s);
      return;
    }
    prop.group.position.set(cx + maxR, -0.5, cz + maxR);
  }

  _buildVerticalCity() {
    if (!this.scene || typeof THREE === 'undefined') return;
    const g = new THREE.Group();
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.9 });
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8 });
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6, metalness: 0.3 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.2, metalness: 0.6, transparent: true, opacity: 0.55 });
    const span = WORLD_CFG.halfSpan * 2 - 80;
    this.elevatedSurfaces = [
      { ax: -560, az: 0, bx: -500, bz: 0, width: 14, y0: 0, y1: 9, axis: 'x' },
      { ax: -500, az: 0, bx: 500, bz: 0, width: 14, y0: 9, y1: 9, axis: 'x' },
      { ax: 500, az: 0, bx: 560, bz: 0, width: 14, y0: 9, y1: 0, axis: 'x' },
      { ax: 0, az: -560, bx: 0, bz: -500, width: 14, y0: 0, y1: 9, axis: 'z' },
      { ax: 0, az: -500, bx: 0, bz: 500, width: 14, y0: 9, y1: 9, axis: 'z' },
      { ax: 0, az: 500, bx: 0, bz: 560, width: 14, y0: 9, y1: 0, axis: 'z' },
      { ax: 0, az: -840, bx: 0, bz: -900, width: 14, y0: 0, y1: 0, axis: 'z' },
      { ax: 172, az: -150, bx: 150, bz: -150, width: 10, y0: 0, y1: 14, axis: 'x' },
      { ax: 133, az: -150, bx: 167, bz: -150, width: 28, y0: 14, y1: 14, axis: 'x', closed: true },
      { ax: -128, az: 150, bx: -150, bz: 150, width: 10, y0: 0, y1: 14, axis: 'x' },
      { ax: -167, az: 150, bx: -133, bz: 150, width: 28, y0: 14, y1: 14, axis: 'x', closed: true },
      { ax: -500, az: 8, bx: 500, bz: 8, width: 8, y0: 16, y1: 16, axis: 'x' }
    ];
    this.parkingEntries = [{ x: 172, z: -150 }, { x: -128, z: 150 }];
    const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.7 });
    const dashMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const dashGeo = new THREE.BoxGeometry(3, 0.06, 0.35);

    // Properly sloped ramps with guardrails on both sides.
    for (const s of this.elevatedSurfaces) {
      if (s.y0 === s.y1) continue;
      const groundLen = Math.hypot(s.bx - s.ax, s.bz - s.az);
      const rise = (s.y1 || 0) - (s.y0 || 0);
      const slopeLen = Math.hypot(groundLen, rise);
      const angle = Math.atan2(Math.abs(rise), groundLen);
      const isX = s.axis === 'x';
      const midX = (s.ax + s.bx) * 0.5;
      const midZ = (s.az + s.bz) * 0.5;
      const midY = ((s.y0 || 0) + (s.y1 || 0)) * 0.5;
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(isX ? slopeLen : 14, 0.5, isX ? 14 : slopeLen), roadMat);
      ramp.position.set(midX, midY, midZ);
      ramp.rotation.z = isX ? (rise > 0 ? angle : -angle) : 0;
      ramp.rotation.x = isX ? 0 : (rise > 0 ? -angle : angle);
      g.add(ramp);
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(isX ? slopeLen : 0.4, 1.1, isX ? 0.4 : slopeLen), railMat
        );
        rail.position.set(midX + (isX ? 0 : side * 7), midY + 0.8, midZ + (isX ? side * 7 : 0));
        rail.rotation.copy(ramp.rotation);
        g.add(rail);
      }
      for (let d = 0.12; d < 0.9; d += 0.18) {
        const dash = new THREE.Mesh(dashGeo, dashMat);
        dash.position.set(s.ax + (s.bx - s.ax) * d, midY + rise * (d - 0.5) + 0.32, s.az + (s.bz - s.az) * d);
        dash.rotation.y = isX ? 0 : Math.PI * 0.5;
        g.add(dash);
      }
    }

    // Ground approach roads into each ramp, plus decks with barriers, pillars and lane dashes.
    const approaches = [
      { x: -570, z: 0, w: 20, d: 14 },
      { x: 570, z: 0, w: 20, d: 14 },
      { x: 0, z: -570, w: 14, d: 20 },
      { x: 0, z: 570, w: 14, d: 20 }
    ];
    for (const a of approaches) {
      const road = new THREE.Mesh(new THREE.BoxGeometry(a.w, 0.2, a.d), roadMat);
      road.position.set(a.x, 0.06, a.z);
      g.add(road);
    }
    for (let axis = 0; axis < 2; axis++) {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(axis === 0 ? span : 14, 0.7, axis === 0 ? 14 : span), roadMat);
      deck.position.set(0, 9, 0);
      g.add(deck);
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(axis === 0 ? span : 0.4, 1.1, axis === 0 ? 0.4 : span), railMat
        );
        rail.position.set(axis === 0 ? 0 : side * 7, 9.7, axis === 0 ? side * 7 : 0);
        g.add(rail);
      }
      for (let p = -span * 0.45; p <= span * 0.45; p += 24) {
        const dash = new THREE.Mesh(dashGeo, dashMat);
        dash.position.set(axis === 0 ? p : 0, 9.4, axis === 0 ? 0 : p);
        dash.rotation.y = axis === 0 ? 0 : Math.PI * 0.5;
        g.add(dash);
      }
      for (let p = -span * 0.45; p <= span * 0.45; p += 90) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 9, 10), pillarMat);
        pillar.position.set(axis === 0 ? p : 0, 4.5, axis === 0 ? 0 : p);
        g.add(pillar);
      }
    }

    // Traffic signals at ramp entries and the upper junction.
    this.flyoverSignals = [];
    const signalSpots = [
      { x: -565, z: 0, y: 0 }, { x: 565, z: 0, y: 0 },
      { x: 0, z: -565, y: 0 }, { x: 0, z: 565, y: 0 },
      { x: -300, z: 0, y: 9 }, { x: 300, z: 0, y: 9 },
      { x: 0, z: -300, y: 9 }, { x: 0, z: 300, y: 9 },
      { x: 0, z: 0, y: 9 }
    ];
    for (const spot of signalSpots) {
      const baseY = spot.y || 0;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 5.6, 8), railMat);
      pole.position.set(spot.x, baseY + 2.8, spot.z);
      const red = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      const green = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
      red.position.set(spot.x, baseY + 5.4, spot.z);
      green.position.set(spot.x, baseY + 4.8, spot.z);
      g.add(pole, red, green);
      this.flyoverSignals.push({ red, green, phase: Math.random() * 9 });
    }

    // Toll booths at each ramp approach + illuminated deck lights.
    this.tollBooths = [];
    this.flyoverLights = [];
    const boothMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xf59e0b, emissiveIntensity: 0.2 });
    for (const spot of [{ x: -575, z: 0 }, { x: 575, z: 0 }, { x: 0, z: -575 }, { x: 0, z: 575 }]) {
      const booth = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.2, 2.4), boothMat);
      booth.position.set(spot.x + (spot.x ? (spot.x < 0 ? -8 : 8) : 0), 1.1, spot.z + (spot.z ? (spot.z < 0 ? -8 : 8) : 0));
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 12), railMat);
      bar.position.set(spot.x, 1.2, spot.z);
      g.add(booth, bar);
      this.tollBooths.push({ x: spot.x, z: spot.z });
    }
    for (let p = -480; p <= 480; p += 80) {
      for (const side of [-1, 1]) {
        const postA = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 5, 8), lampMat);
        postA.position.set(p, 11.5, side * 7);
        const bulbA = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), bulbMat.clone());
        bulbA.position.set(p, 14, side * 7);
        const postB = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 5, 8), lampMat);
        postB.position.set(side * 7, 11.5, p);
        const bulbB = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), bulbMat.clone());
        bulbB.position.set(side * 7, 14, p);
        g.add(postA, bulbA, postB, bulbB);
        this.flyoverLights.push(bulbA, bulbB);
      }
    }

    // Dedicated traffic driving on the upper deck.
    this.flyoverTraffic = [];
    const types = ['sedan', 'coupe', 'sports', 'auto_rickshaw', 'tempo_truck', 'supercar'];
    for (let i = 0; i < 6; i++) {
      const built = this._createVehicleMesh(types[i % types.length], [0x3b82f6, 0xdc2626, 0xfacc15, 0x22c55e, 0xf8fafc, 0xa855f7][i]);
      const car = built.group || built;
      car.position.set(-480 + i * 190, 9.2, i % 2 ? -3.4 : 3.4);
      g.add(car);
      this.flyoverTraffic.push({ group: car, axis: 'x', dir: i % 3 === 0 ? -1 : 1, pos: -480 + i * 190, lane: i % 2 ? -3.4 : 3.4, speed: 8 + i });
    }

    // Upper-deck police pursuit units (activated by wanted level + player altitude).
    this.flyoverPolice = [];
    for (let i = 0; i < 3; i++) {
      const built = this._createVehicleMesh('police', 0x0f172a);
      const car = built.group || built;
      car.position.set(i === 0 ? -450 : 450, 9.2, (i - 1) * 4);
      car.visible = false;
      g.add(car);
      this.flyoverPolice.push({ group: car, speed: 16 + i * 2 });
    }
    // Multi-storey parking decks with ramps
    for (let k = 0; k < 2; k++) {
      const px = (k ? 1 : -1) * 150;
      const pz = k ? -150 : 150;
      for (let level = 0; level < 4; level++) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(34, 0.6, 28), pillarMat);
        slab.position.set(px, 2 + level * 4, pz);
        g.add(slab);
      }
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(10, 0.5, 38), roadMat);
      ramp.position.set(px + 22, 7, pz);
      ramp.rotation.x = -0.28;
      g.add(ramp);
    }
    // Taller downtown towers + rooftop helipads
    const blocks = this.blockCenters || [];
    const mid = Math.floor(blocks.length * 0.5);
    for (let i = 0; i < 8; i++) {
      const b = blocks[mid - 40 + i * 10];
      if (!b) continue;
      const hgt = 58 + (i % 4) * 10;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(16, hgt, 15), towerMat);
      tower.position.set(b.x, hgt * 0.5, b.z);
      tower.castShadow = true;
      const glass = new THREE.Mesh(new THREE.BoxGeometry(16.4, hgt * 0.82, 15.4), glassMat);
      glass.position.copy(tower.position);
      g.add(tower, glass);
      if (i % 3 === 0) {
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 0.4, 18), roadMat);
        pad.position.set(b.x, hgt + 0.3, b.z);
        g.add(pad);
      }
      if (Array.isArray(this.colliders)) {
        this.colliders.push({ minX: b.x - 8, maxX: b.x + 8, minZ: b.z - 8, maxZ: b.z + 8 });
      }
    }
    this.scene.add(g);
    this.verticalCity = { flyoverY: 9, parking: [{ x: 150, z: -150 }, { x: -150, z: 150 }] };
  }

  _updateFlyover(dt) {
    if (this.monorailTrain) {
      this.monorailTrain.position.x += dt * 9;
      if (this.monorailTrain.position.x > 500) this.monorailTrain.position.x = -500;
    }
    if (Array.isArray(this.flyoverSignals)) {
      for (const sig of this.flyoverSignals) {
        sig.phase = (sig.phase + dt) % 9;
        let green = sig.phase < 5;
        if (this.emergencyActive && this.emergencyPos) {
          if (Math.hypot(this.emergencyPos.x - sig.red.position.x, this.emergencyPos.z - sig.red.position.z) < 30) green = true;
        }
        sig.red.visible = !green;
        sig.green.visible = green;
      }
    }
    if (Array.isArray(this.flyoverTraffic)) {
      for (const a of this.flyoverTraffic) {
        let speed = a.speed;
        for (const sig of (this.flyoverSignals || [])) {
          if (!sig.green.visible) {
            const d = a.axis === 'x' ? Math.abs(a.pos - sig.red.position.x) : Math.abs(a.pos - sig.red.position.z);
            if (d < 18) { speed = 0; break; }
          }
        }
        a.pos += a.dir * speed * dt;
        if (a.pos > 500) a.pos = -500;
        if (a.pos < -500) a.pos = 500;
        a.group.position.set(a.axis === 'x' ? a.pos : a.lane, 9.2, a.axis === 'x' ? a.lane : a.pos);
        a.group.rotation.y = a.axis === 'x'
          ? (a.dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5)
          : (a.dir > 0 ? Math.PI : 0);
      }
    }

    const wanted = this.currentWanted || 0;
    const playerY = this.playerY || 0;
    const chase = wanted >= 2 && playerY > 3 && this.playerPos;
    if (Array.isArray(this.flyoverPolice)) {
      for (const cop of this.flyoverPolice) {
        if (!cop || !cop.group) continue;
        cop.group.visible = Boolean(chase);
        if (!chase) continue;
        const dx = this.playerPos.x - cop.group.position.x;
        const dz = this.playerPos.z - cop.group.position.z;
        const dist = Math.hypot(dx, dz) || 1;
        const step = cop.speed * dt;
        cop.group.position.x += (dx / dist) * step;
        cop.group.position.z += (dz / dist) * step;
        cop.group.position.y = 9.2;
        cop.group.rotation.y = Math.atan2(-dx, -dz);
      }
    }
  }

  _buildMonorail() {
    if (!this.scene || typeof THREE === 'undefined') return;
    const g = new THREE.Group();
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.6 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.8 });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1000, 1.4, 7), beamMat);
    beam.position.set(0, 15.3, 8);
    g.add(beam);
    for (let p = -480; p <= 480; p += 120) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(100, 0.2, 0.3), railMat);
      rail.position.set(p, 16.2, 8);
      g.add(rail);
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 16, 10), beamMat);
      pillar.position.set(p, 8, 8);
      g.add(pillar);
    }
    const train = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const car = new THREE.Mesh(new THREE.BoxGeometry(28, 3.4, 5), railMat);
      car.position.x = i * 30;
      train.add(car);
    }
    train.position.set(-480, 18, 8);
    g.add(train);
    this.scene.add(g);
    this.monorailTrain = train;
    this.monorailStations = [
      { x: -300, z: 8, y: 16, name: 'WEST SKY' },
      { x: 0, z: 8, y: 16, name: 'CENTRAL SKY' },
      { x: 300, z: 8, y: 16, name: 'EAST SKY' }
    ];
  }

  _buildDistricts() {
    if (!this.scene || typeof THREE === 'undefined') return;
    const edge = WORLD_CFG.halfSpan - WORLD_CFG.roadWidth * 0.5;
    const defs = [
      { name: 'UNIVERSITY', short: 'U', x: -edge - 90, z: 120, color: 0x2563eb, count: 6 },
      { name: 'HOSPITAL', short: 'H', x: edge + 90, z: -120, color: 0xdc2626, count: 5 },
      { name: 'STADIUM', short: 'T', x: 140, z: edge + 90, color: 0x16a34a, count: 3 },
      { name: 'SHOPPING MALL', short: 'C', x: -140, z: -edge - 90, color: 0xa855f7, count: 4 }
    ];
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.92 });
    this.districts = [];
    for (const d of defs) {
      const g = new THREE.Group();
      const pad = new THREE.Mesh(new THREE.BoxGeometry(150, 0.5, 120), new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 }));
      g.add(pad);
      const wallMat = new THREE.MeshStandardMaterial({ color: d.color, roughness: 0.65 });
      for (let i = 0; i < d.count; i++) {
        const hgt = 10 + (i % 3) * 6;
        const b = new THREE.Mesh(new THREE.BoxGeometry(22, hgt, 20), wallMat);
        b.position.set(-50 + (i % 3) * 48, hgt * 0.5, -35 + Math.floor(i / 3) * 55);
        b.castShadow = true;
        g.add(b);
      }
      if (d.short === 'T') {
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(38, 42, 12, 20), wallMat);
        bowl.position.y = 6;
        g.add(bowl);
      }
      g.position.set(d.x, 0, d.z);
      this.scene.add(g);
      const conn = new THREE.Mesh(new THREE.PlaneGeometry(12, 90), roadMat);
      conn.rotation.x = -Math.PI * 0.5;
      if (Math.abs(d.x) > Math.abs(d.z)) conn.rotation.z = Math.PI * 0.5;
      conn.position.set(d.x * 0.78, 0.05, d.z * 0.78);
      this.scene.add(conn);
      this.districts.push({ name: d.name, short: d.short, x: d.x, z: d.z });
    }
  }

  _buildCityLife() {
    if (!this.scene || typeof THREE === 'undefined') return;
    const signMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.8 });
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
    this.schoolZones = [];
    this.marketZones = [];
    this.shopSigns = [];
    const S = this.streetCoords;
    for (let i = 0; i < 2; i++) {
      const x = S[4 + i * 6];
      const z = S[6 + i * 5];
      const sign = new THREE.Mesh(new THREE.BoxGeometry(6, 1.2, 0.3), signMat);
      sign.position.set(x, 3.2, z);
      this.scene.add(sign);
      this.schoolZones.push({ x, z, radius: 38 });
      this.shopSigns.push(sign);
    }
    const mx = S[11];
    const mz = S[9];
    for (let i = 0; i < 10; i++) {
      const fig = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 1.2, 0.5),
        new THREE.MeshStandardMaterial({ color: [0xf43f5e, 0x38bdf8, 0xa855f7, 0x22c55e][i % 4], roughness: 0.75 })
      );
      fig.position.set(mx + (i % 5 - 2) * 3.5, 0.8, mz + Math.floor(i / 5) * 4 - 2);
      this.scene.add(fig);
    }
    this.marketZones.push({ x: mx, z: mz, radius: 30 });

    // Street-lamp light pools that glow at night.
    this.groundGlows = [];
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a, transparent: true, opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide
    });
    for (let i = 0; i < 20; i++) {
      const sx = S[(i * 2) % S.length];
      const sz = S[(i * 3 + 1) % S.length];
      const glow = new THREE.Mesh(new THREE.CircleGeometry(9, 20), glowMat.clone());
      glow.rotation.x = -Math.PI * 0.5;
      glow.position.set(sx, 0.09, sz);
      this.scene.add(glow);
      this.groundGlows.push(glow);
    }

    const parade = new THREE.Group();
    for (let i = 0; i < 8; i++) {
      const p = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 1.3, 0.5),
        new THREE.MeshStandardMaterial({ color: [0xef4444, 0xfacc15, 0x22d3ee, 0xa855f7][i % 4], roughness: 0.7 })
      );
      p.position.set(i * 2.5, 0.9, 0);
      parade.add(p);
    }
    parade.position.set(S[2], 0, S[2]);
    parade.visible = false;
    this.scene.add(parade);
    this.parade = { group: parade, t: 0, active: false, startZ: S[2] };
  }

  _updateCityLife(dt, dayLight) {
    if (Array.isArray(this.shopSigns)) {
      for (const s of this.shopSigns) {
        if (s && s.material) s.material.emissiveIntensity = 0.25 + (1 - dayLight) * 0.9;
      }
    }
    if (Array.isArray(this.groundGlows)) {
      const glowOpacity = (1 - dayLight) * 0.16;
      for (const g of this.groundGlows) {
        if (g && g.material) g.material.opacity = glowOpacity;
      }
    }
    if (this.parade) {
      const pr = this.parade;
      if (!pr.active) {
        pr.t += dt;
        if (pr.t > 110) { pr.t = 0; pr.active = true; pr.group.visible = true; pr.group.position.set(this.streetCoords[2], 0, this.streetCoords[2]); }
      } else {
        pr.group.position.z += dt * 3.2;
        if (pr.group.position.z > this.streetCoords[this.streetCoords.length - 2]) {
          pr.active = false;
          pr.group.visible = false;
        }
      }
    }
  }

  _buildRain() {
    if (!this.scene || typeof THREE === 'undefined') return;
    const count = 420;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() * 2 - 1) * 70;
      positions[i * 3 + 1] = Math.random() * 34;
      positions[i * 3 + 2] = (Math.random() * 2 - 1) * 70;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: 0x93c5fd, size: 0.22, transparent: true, opacity: 0.7, depthWrite: false });
    this.rainPoints = new THREE.Points(geo, mat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);
    this.wetOverlay = new THREE.Mesh(
      new THREE.PlaneGeometry(1500, 1500),
      new THREE.MeshBasicMaterial({ color: 0x0c4a6e, transparent: true, opacity: 0, depthWrite: false })
    );
    this.wetOverlay.rotation.x = -Math.PI * 0.5;
    this.wetOverlay.position.y = 0.07;
    this.wetOverlay.visible = false;
    this.scene.add(this.wetOverlay);
  }

  _updateRain(dt, playerPos) {
    if (!this.rainPoints || !this.wetOverlay) return;
    const w = this.weather;
    w.timer += dt;
    // mutually-exclusive precipitation; snow possible instead of rain
    if (w.timer > (w.raining || w.snowing ? 55 : 95) && Math.random() < 0.35) {
      const was = w.raining || w.snowing;
      w.raining = false; w.snowing = false;
      if (!was) {
        if (Math.random() < 0.4) w.snowing = true; else w.raining = true;
      }
      w.timer = 0;
    }
    const precipitating = w.raining || w.snowing;
    const fallSpeed = w.snowing ? 5 : 26;
    if (precipitating) {
      this.rainPoints.visible = true;
      this.wetOverlay.visible = true;
      // rain blue vs snow white; snow overlay lighter
      if (this.rainPoints.material) this.rainPoints.material.color.setHex(w.snowing ? 0xffffff : 0x93c5fd);
      if (this.wetOverlay.material) this.wetOverlay.material.color.setHex(w.snowing ? 0xe2e8f0 : 0x0c4a6e);
      this.rainPoints.position.set(playerPos.x || 0, 0, playerPos.z || 0);
      const pos = this.rainPoints.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - dt * fallSpeed;
        if (y < 0) {
          y = 30 + Math.random() * 6;
          pos.setX(i, (Math.random() * 2 - 1) * 70);
          pos.setZ(i, (Math.random() * 2 - 1) * 70);
        }
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
      this.wetOverlay.material.opacity = Math.min(w.snowing ? 0.30 : 0.24, this.wetOverlay.material.opacity + dt * 0.12);
      if (w.raining && Math.random() < dt * 0.035) w.flash = 0.22;   // lightning with rain
    } else {
      this.wetOverlay.material.opacity = Math.max(0, this.wetOverlay.material.opacity - dt * 0.1);
      if (this.wetOverlay.material.opacity <= 0.005) {
        this.rainPoints.visible = false;
        this.wetOverlay.visible = false;
      }
    }
    if (w.flash > 0) {
      w.flash = Math.max(0, w.flash - dt);
      if (this.sunLight) this.sunLight.intensity = this._baseSunIntensity + w.flash * 4;
    } else if (this.sunLight && this.sunLight.intensity !== this._baseSunIntensity) {
      this.sunLight.intensity = this._baseSunIntensity;
    }
  }

  _buildPropertyMarkers() {
    if (!this.scene || typeof THREE === 'undefined') return;
    const defs = [
      { kind: 'apartment', x: -180, z: -180, color: 0x38bdf8 },
      { kind: 'store', x: 180, z: 180, color: 0x22c55e },
      { kind: 'carpark', x: -180, z: 180, color: 0xfacc15 }
    ];
    this.propertyMarkers = [];
    for (const d of defs) {
      const g = new THREE.Group();
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(4, 2.6, 0.4),
        new THREE.MeshStandardMaterial({ color: d.color, emissive: d.color, emissiveIntensity: 0.35, roughness: 0.5 })
      );
      sign.position.y = 2.4;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 2.4, 8), new THREE.MeshStandardMaterial({ color: 0x475569 }));
      post.position.y = 1.2;
      g.add(sign, post);
      g.position.set(d.x, 0, d.z);
      g.visible = false;
      this.scene.add(g);
      this.propertyMarkers.push({ kind: d.kind, x: d.x, z: d.z, group: g });
    }
  }

  setProperties(props = {}) {
    if (!Array.isArray(this.propertyMarkers)) return;
    for (const m of this.propertyMarkers) m.group.visible = (props[m.kind] || 0) > 0;
  }

  _buildSafehouse() {
    if (!this.scene || typeof THREE === 'undefined') return;
    const g = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.7 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(10, 5, 9), wallMat);
    body.position.y = 2.5;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(11, 0.5, 10), roofMat);
    roof.position.y = 5.2;
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(2, 3, 0.3),
      new THREE.MeshBasicMaterial({ color: 0x22c55e })
    );
    door.position.set(0, 1.5, 4.6);
    g.add(body, roof, door);
    g.position.set(SAFEHOUSE.x, 0, SAFEHOUSE.z);
    g.visible = false;
    this.scene.add(g);
    this.safehouseMesh = g;
  }

  setSafehouseOwned(owned = false) {
    if (this.safehouseMesh) this.safehouseMesh.visible = Boolean(owned);
  }

  _buildTerritories() {
    if (!this.scene || typeof THREE === 'undefined') return;
    this.territories = [];
    for (const t of TERRITORIES) {
      const mat = new THREE.MeshBasicMaterial({ color: t.color, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
      const ring = new THREE.Mesh(new THREE.RingGeometry(t.radius - 4, t.radius, 40), mat);
      ring.rotation.x = -Math.PI * 0.5;
      ring.position.set(t.x, 0.12, t.z);
      this.scene.add(ring);
      this.territories.push({ ...t, ring, owner: 'neutral' });
    }
  }

  setTerritories(owners = {}) {
    if (!Array.isArray(this.territories)) return;
    for (const t of this.territories) {
      t.owner = owners[t.id] || 'neutral';
      const color = t.owner === 'player' ? 0x22c55e : (t.owner === 'rival' ? 0xef4444 : t.color);
      if (t.ring && t.ring.material) t.ring.material.color.setHex(color);
    }
  }

  _buildIsland() {
    if (!this.scene || typeof THREE === 'undefined') return;
    const g = new THREE.Group();
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x4b7a3f, roughness: 0.95 });
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.94 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.7 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.7 });
    const ground = new THREE.Mesh(new THREE.BoxGeometry(320, 0.6, 260), groundMat);
    ground.position.set(0, -0.3, -980);
    g.add(ground);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(14, 250), roadMat);
    road.rotation.x = -Math.PI * 0.5;
    road.position.set(0, 0.04, -980);
    g.add(road);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(14, 0.5, 120), roadMat);
    bridge.position.set(0, 0.02, -880);
    g.add(bridge);
    const bridgeRail = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.35 });
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.1, 120), bridgeRail);
      rail.position.set(side * 7, 0.7, -880);
      g.add(rail);
    }
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    for (let z = -930; z <= -830; z += 18) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.06, 4), lineMat);
      dash.position.set(0, 0.32, z);
      g.add(dash);
    }
    for (let i = 0; i < 18; i++) {
      const h = 7 + (i % 4) * 4;
      const b = new THREE.Mesh(new THREE.BoxGeometry(16, h, 14), wallMat);
      b.position.set((i % 3 - 1) * 70, h * 0.5, -1080 + Math.floor(i / 3) * 52);
      b.castShadow = true;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(17, 0.6, 15), roofMat);
      roof.position.set(b.position.x, h + 0.3, b.position.z);
      g.add(b, roof);
    }
    this.scene.add(g);
    this.island = { x: 0, z: -980, bridge: { ax: 0, az: -840, bx: 0, bz: -900 } };
  }

  _buildHarbour() {
    if (!this.scene || typeof THREE === 'undefined') return;
    const g = new THREE.Group();
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(560, 320),
      new THREE.MeshStandardMaterial({ color: 0x0c4a6e, roughness: 0.25, metalness: 0.35 })
    );
    water.rotation.x = -Math.PI * 0.5;
    water.position.set(0, -0.15, 1040);
    if (this.waterAreas) this.waterAreas.push({ x: 0, z: 1040, halfW: 800, halfD: 800 });
    g.add(water);
    const dockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
    const shipMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.6, metalness: 0.3 });
    for (let i = 0; i < 3; i++) {
      const dock = new THREE.Mesh(new THREE.BoxGeometry(150, 1.2, 36), dockMat);
      dock.position.set(0, 0.2, 900 + i * 60);
      g.add(dock);
      const ship = new THREE.Mesh(new THREE.BoxGeometry(110, 8, 26), shipMat);
      ship.position.set((i - 1) * 130, 3.8, 990 + i * 40);
      g.add(ship);
    }
    const crane = new THREE.Group();
    const mast = new THREE.Mesh(new THREE.BoxGeometry(3, 26, 3), dockMat);
    mast.position.y = 13;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(62, 2, 3), shipMat);
    arm.position.y = 25;
    crane.add(mast, arm);
    crane.position.set(-20, 0, 930);
    g.add(crane);
    this.harbourCrane = { group: crane, arm };
    this.harbour = { x: -20, z: 930 };
    this.scene.add(g);
  }

  // Gangstar-style hospital: building + heal/respawn area + map marker. No new engine.
  _buildHospital() {
    if (!this.scene || typeof THREE === 'undefined') return;
    const hs = WORLD_CFG.halfSpan || 587;
    const X = hs + 90, Z = -120;   // near HOSPITAL district
    const g = new THREE.Group(); g.position.set(X, 0, Z);
    const wall = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.75 });
    const accent = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(24, 14, 20), wall); body.position.y = 7; body.castShadow = true; g.add(body);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(3, 5, 0.3), accent); crossV.position.set(0, 9, 10.2); g.add(crossV);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 0.3), accent); crossH.position.set(0, 9, 10.2); g.add(crossH);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(26, 0.6, 22), accent); roof.position.y = 14.3; g.add(roof);
    this.scene.add(g);
    this.hospitalPos = { x: X, z: Z };
    this.colliders.push({ minX: X - 12, maxX: X + 12, minZ: Z - 10, maxZ: Z + 10, height: 14 });
    if (this.extraPois) this.extraPois.push({ x: X, z: Z, letter: 'H', color: '#f87171' });
  }

  // Phone booths: contact menu on foot + map markers (jar-style CALL CONTACT).
  _buildPhoneBooths() {
    if (!this.scene || typeof THREE === 'undefined') return;
    this.phoneBooths = [];
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.25, metalness: 0.4, transparent: true, opacity: 0.7 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
    const signMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0891b2, emissiveIntensity: 0.6 });
    const hs = WORLD_CFG.halfSpan || 587;
    const spots = [
      { x: SAFEHOUSE.x + 8, z: SAFEHOUSE.z + 8 },
      { x: 14, z: -14 },
      { x: -24, z: hs - 46 },
      { x: 44, z: hs - 46 }
    ];
    for (const spot of spots) {
      const g = new THREE.Group();
      g.position.set(spot.x, 0, spot.z);
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.2, 1.6), frameMat); base.position.y = 0.1; g.add(base);
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.3, 1.3), glassMat); body.position.y = 1.35; g.add(body);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.18, 1.7), frameMat); roof.position.y = 2.6; g.add(roof);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.4, 0.12), signMat); sign.position.set(0, 2.95, 0); g.add(sign);
      this.scene.add(g);
      this.phoneBooths.push({ x: spot.x, z: spot.z });
      if (typeof this._addPoi === 'function') this._addPoi(spot.x, spot.z, '☎', '#22d3ee');
    }
  }

  _buildCulDeSacs() {
    if (!this.scene || typeof THREE === 'undefined') return;
    const mat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 });
    this.culDeSacs = [];
    const edge = WORLD_CFG.halfSpan - WORLD_CFG.roadWidth * 0.5;
    for (let i = 0; i < 4; i++) {
      const sign = i % 2 ? -1 : 1;
      const x = i < 2 ? sign * (edge + 120) : 0;
      const z = i < 2 ? 0 : sign * (edge + 120);
      const stem = new THREE.Mesh(new THREE.PlaneGeometry(10, 90), mat);
      stem.rotation.x = -Math.PI * 0.5;
      if (i < 2) stem.rotation.z = Math.PI * 0.5;
      stem.position.set(x, 0.03, z);
      const loop = new THREE.Mesh(new THREE.RingGeometry(26, 32, 20), mat);
      loop.rotation.x = -Math.PI * 0.5;
      loop.position.set(x, 0.04, z);
      this.scene.add(stem, loop);
      this.culDeSacs.push({ x, z });
    }
  }

  _buildMetro() {
    if (!this.scene || typeof THREE === 'undefined') return;
    const S = this.streetCoords;
    const spots = [
      { x: S[3], z: S[3], y: 0, name: 'WESTGATE' },
      { x: S[8], z: S[8], y: 0, name: 'CENTRAL' },
      { x: S[13], z: S[6], y: 0, name: 'EASTMARKET' },
      { x: S[17], z: S[16], y: 0, name: 'NORTHPOINT' },
      { x: 0, z: 0, y: 9, name: 'SKYDECK' }
    ];
    const padMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.5, metalness: 0.4 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 });
    this.metroStations = [];
    for (const s of spots) {
      const by = s.y || 0;
      const pad = new THREE.Mesh(new THREE.BoxGeometry(8, 0.3, 8), padMat);
      pad.position.set(s.x, by + 0.18, s.z);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 3.4, 8), postMat);
      post.position.set(s.x, by + 1.7, s.z);
      this.scene.add(pad, post);
      this.metroStations.push({ x: s.x, z: s.z, y: by, name: s.name });
    }
  }

  _buildRefinery() {
    if (!this.scene || typeof THREE === 'undefined') return;
    const g = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.55, metalness: 0.5 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    const radius = WORLD_CFG.halfSpan - WORLD_CFG.roadWidth * 0.5 + 250;
    for (let i = 0; i < 8; i++) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 12 + (i % 3) * 4, 14), metal);
      tank.position.set((i % 4 - 1.5) * 26, 6, Math.floor(i / 4) * 30);
      g.add(tank);
    }
    for (let i = 0; i < 3; i++) {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.2, 34, 10), dark);
      stack.position.set(-42 + i * 12, 17, -30);
      g.add(stack);
    }
    g.position.set(radius, 0, radius * 0.55);
    this.scene.add(g);
    this.refinery = { x: g.position.x, z: g.position.z };
  }

  _buildStoryNPCs() {
    if (!this.scene || typeof THREE === 'undefined') return;
    this.storyNpcs = [];
    const colors = [0x22d3ee, 0xf59e0b, 0xa855f7, 0xf43f5e];
    for (let i = 0; i < STORY_NPCS.length; i++) {
      const def = STORY_NPCS[i];
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.85, 0.36),
        new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.6 })
      );
      body.position.y = 1.05;
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.23, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.7 })
      );
      head.position.y = 1.68;
      const marker = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 0.7, 6),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      marker.position.y = 2.5;
      g.add(body, head, marker);
      g.position.set(def.x, WORLD_CFG.sidewalkHeight, def.z);
      this.scene.add(g);
      this.storyNpcs.push({ name: def.name, x: def.x, z: def.z, reward: def.reward, lines: def.lines, index: 0, done: false, group: g, marker });
    }
  }

  _buildShopInteriors() {
    if (!this.scene || typeof THREE === 'undefined') return;
    const S = this.streetCoords;
    const spots = [
      { x: S[4] + 12, z: S[4] + 12, name: 'CORNER MART' },
      { x: S[9] - 12, z: S[11] + 12, name: 'ELECTRONICS' },
      { x: S[15] + 12, z: S[14] - 12, name: 'CLOTHING' }
    ];
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    const counterMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.5 });
    this.shopInteriors = [];
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      const rx = 2200 + i * 80;
      const rz = -40;
      const room = new THREE.Group();
      const floor = new THREE.Mesh(new THREE.BoxGeometry(24, 0.4, 20), floorMat);
      const wallN = new THREE.Mesh(new THREE.BoxGeometry(24, 4, 0.5), wallMat);
      wallN.position.set(0, 2, -10);
      const wallS = wallN.clone();
      wallS.position.z = 10;
      const wallW = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4, 20), wallMat);
      wallW.position.set(-12, 2, 0);
      const wallE = wallW.clone();
      wallE.position.x = 12;
      const counter = new THREE.Mesh(new THREE.BoxGeometry(10, 1.2, 2), counterMat);
      counter.position.set(0, 0.8, -6);
      room.add(floor, wallN, wallS, wallW, wallE, counter);
      for (let k = 0; k < 3; k++) {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(2, 2.2, 6), wallMat);
        shelf.position.set(-7 + k * 7, 1.2, 4);
        room.add(shelf);
      }
      room.position.set(rx, -40, rz);
      this.scene.add(room);
      const door = new THREE.Mesh(new THREE.BoxGeometry(3, 3.4, 3), counterMat);
      door.position.set(s.x, 1.7, s.z);
      this.scene.add(door);
      this.shopInteriors.push({ x: s.x, z: s.z, roomX: rx, roomZ: rz, name: s.name, door });
    }
  }

  _cullDistant(dt, playerPos) {
    this._cullTimer = (this._cullTimer || 0) + dt;
    if (this._cullTimer < 0.5) return;
    this._cullTimer = 0;
    const px = playerPos.x || 0;
    const pz = playerPos.z || 0;
    if (Array.isArray(this.openWorldProps)) {
      for (const p of this.openWorldProps) {
        if (p && p.group) p.group.visible = Math.hypot(p.group.position.x - px, p.group.position.z - pz) < 520;
      }
    }
    if (Array.isArray(this.collectibles)) {
      for (const c of this.collectibles) {
        if (!c || c.collected || !c.group) continue;
        c.group.visible = Math.hypot(c.group.position.x - px, c.group.position.z - pz) < 260;
      }
    }
    if (Array.isArray(this.billboards)) {
      for (const b of this.billboards) {
        if (b && b.mesh) b.mesh.visible = Math.hypot(b.mesh.position.x - px, b.mesh.position.z - pz) < 340;
      }
    }
  }

  _updateOpenWorld(playerPos = { x: 0, z: 0 }) {
    // Outskirts props are a fixed, ordered neighbourhood now - only the sky follows the player.
    if (this._skyDomeGroup) {
      this._skyDomeGroup.position.set(playerPos.x || 0, 0, playerPos.z || 0);
    }
  }

_buildPizzaShops() {
    if (!this.cityGroup || typeof THREE === 'undefined') return;

    this.pizzaShops = [];
    const baseY = WORLD_CFG.sidewalkHeight || 0;

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.72, metalness: 0.08 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5, metalness: 0.2 });
    const awningMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.65 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.25,
      roughness: 0.15,
      metalness: 0.4,
      transparent: true,
      opacity: 0.65
    });
    const yardMat = new THREE.MeshStandardMaterial({ color: 0x3f7d44, roughness: 0.88 });
    const tableMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
    const umbrellaMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 });
    const scooterMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.3 });
    const ventMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.5, metalness: 0.7 });
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfb923c,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    const pCanvas = document.createElement('canvas');
    pCanvas.width = 128;
    pCanvas.height = 64;
    const pCtx = pCanvas.getContext('2d');
    pCtx.fillStyle = '#1e1b18';
    pCtx.fillRect(0, 0, 128, 64);
    pCtx.strokeStyle = '#fb923c';
    pCtx.lineWidth = 4;
    pCtx.strokeRect(4, 4, 120, 56);
    pCtx.fillStyle = '#fdba74';
    pCtx.font = 'bold 22px sans-serif';
    pCtx.textAlign = 'center';
    pCtx.textBaseline = 'middle';
    pCtx.fillText('PIZZA OPEN', 64, 34);
    const pTex = new THREE.CanvasTexture(pCanvas);
    pTex.colorSpace = THREE.SRGBColorSpace;
    const neonMat = new THREE.MeshBasicMaterial({ map: pTex });

    const yardGeo = new THREE.PlaneGeometry(22, 22);
    yardGeo.rotateX(-Math.PI * 0.5);
    const shopGeo = new THREE.BoxGeometry(9.6, 3.8, 7.6);
    const winGeo = new THREE.BoxGeometry(7.2, 1.6, 0.14);
    const awningGeo = new THREE.BoxGeometry(7.8, 0.32, 1.8);
    const neonGeo = new THREE.BoxGeometry(5.6, 1.05, 0.22);
    const tableTopGeo = new THREE.CylinderGeometry(0.85, 0.85, 0.12, 12);
    const legGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.9, 6);
    const umbGeo = new THREE.ConeGeometry(1.5, 0.9, 10);
    const scooterBodyGeo = new THREE.BoxGeometry(0.65, 0.75, 1.55);
    const ventGeo = new THREE.BoxGeometry(1.1, 0.8, 1.1);
    const ringGeo = new THREE.RingGeometry(2.5, 3.2, 24);
    ringGeo.rotateX(-Math.PI * 0.5);

    const reservedIndices = Array.isArray(this.pizzaBlockKeys) && this.pizzaBlockKeys.length >= 3
      ? this.pizzaBlockKeys.slice(0, 3)
      : [18, 74, 132];

    for (let i = 0; i < reservedIndices.length; i++) {
      const b = this.blockCenters && this.blockCenters[reservedIndices[i]];
      if (!b) continue;

      const grp = new THREE.Group();
      grp.position.set(b.x, baseY, b.z);

      const yard = new THREE.Mesh(yardGeo, yardMat);
      yard.position.y = 0.03;
      yard.receiveShadow = true;
      grp.add(yard);

      const building = new THREE.Mesh(shopGeo, wallMat);
      building.position.set(0, 1.95, -2.2);
      building.castShadow = true;
      building.receiveShadow = true;
      grp.add(building);

      const band = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.35, 7.8), trimMat);
      band.position.set(0, 3.75, -2.2);
      grp.add(band);

      const win = new THREE.Mesh(winGeo, glassMat);
      win.position.set(0, 1.75, 1.65);
      grp.add(win);

      const awning = new THREE.Mesh(awningGeo, awningMat);
      awning.position.set(0, 2.85, 2.35);
      awning.rotation.x = 0.25;
      awning.castShadow = true;
      grp.add(awning);

      const neon = new THREE.Mesh(neonGeo, neonMat);
      neon.position.set(0, 4.35, 1.55);
      grp.add(neon);

      const vent = new THREE.Mesh(ventGeo, ventMat);
      vent.position.set(-3.2, 4.25, -4.2);
      grp.add(vent);

      for (const tx of [-5.8, -2.8]) {
        const leg = new THREE.Mesh(legGeo, trimMat);
        leg.position.set(tx, 0.45, 5.2);
        const top = new THREE.Mesh(tableTopGeo, tableMat);
        top.position.set(tx, 0.92, 5.2);
        const umb = new THREE.Mesh(umbGeo, umbrellaMat);
        umb.position.set(tx, 2.25, 5.2);
        grp.add(leg, top, umb);
      }

      const scooter = new THREE.Mesh(scooterBodyGeo, scooterMat);
      scooter.position.set(5.4, 0.52, 4.6);
      scooter.rotation.y = 0.45;
      scooter.castShadow = true;
      grp.add(scooter);

      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(0, 0.12, 7.6);
      grp.add(ring);

      this.cityGroup.add(grp);
      this.pizzaShops.push({ x: b.x, z: b.z + 7.6, ring });

      if (Array.isArray(this.colliders)) {
        this.colliders.push({ x: b.x, z: b.z - 2.2, halfW: 4.9, halfD: 3.9, height: 4.0 });
      }
    }

    const span = (typeof WORLD_CFG !== 'undefined' && WORLD_CFG.gridSpan) ? WORLD_CFG.gridSpan : 1100;
    const edge = span * 0.54;
    const outposts = [
      { x: -edge, z: -edge * 0.45 },
      { x: edge, z: -edge * 0.35 },
      { x: -edge * 0.45, z: edge },
      { x: edge * 0.45, z: edge }
    ];

    for (let o = 0; o < outposts.length; o++) {
      const pt = outposts[o];
      const oGrp = new THREE.Group();
      oGrp.position.set(pt.x, 0, pt.z);

      const kiosk = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.2, 5.8), wallMat);
      kiosk.position.y = 1.6;
      kiosk.castShadow = true;
      oGrp.add(kiosk);

      const oSign = new THREE.Mesh(neonGeo, neonMat);
      oSign.position.set(0, 3.65, 2.95);
      oGrp.add(oSign);

      const oRing = new THREE.Mesh(ringGeo, ringMat);
      oRing.position.set(0, 0.12, 5.5);
      oGrp.add(oRing);

      this.cityGroup.add(oGrp);
      this.pizzaShops.push({ x: pt.x, z: pt.z + 5.5, ring: oRing });

      if (Array.isArray(this.colliders)) {
        this.colliders.push({ x: pt.x, z: pt.z, halfW: 3.7, halfD: 3.0, height: 3.4 });
      }
    }
  }

_addNightGlow() {
    if (!this.cityGroup || typeof THREE === 'undefined') return;
    if (Array.isArray(this.nightGlows)) {
      for (let i = 0; i < this.nightGlows.length; i++) {
        const g = this.nightGlows[i];
        if (g && g.parent) g.parent.remove(g);
      }
    }
    this.nightGlows = [];

    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255, 248, 214, 0.95)');
    grad.addColorStop(0.45, 'rgba(251, 191, 36, 0.42)');
    grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);

    const glowTex = new THREE.CanvasTexture(canvas);
    glowTex.colorSpace = THREE.SRGBColorSpace;

    this.cityGroup.traverse((obj) => {
      if (!obj || !obj.isMesh || !obj.material) return;
      const mat = obj.material;
      const hex = mat.color && typeof mat.color.getHex === 'function' ? mat.color.getHex() : 0;
      const isBulb = mat.isMeshBasicMaterial && hex === 0xfef08a;
      const isEmissive = Boolean(mat.emissive && typeof mat.emissive.getHex === 'function' && mat.emissive.getHex() !== 0x000000);
      if (!isBulb && !isEmissive) return;

      const spMat = new THREE.SpriteMaterial({
        map: glowTex,
        color: isBulb ? 0xfef08a : 0x7dd3fc,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const sprite = new THREE.Sprite(spMat);
      sprite.scale.set(isBulb ? 5.5 : 6.5, isBulb ? 5.5 : 6.5, 1);
      obj.add(sprite);
      if (this.nightGlows.length >= 180) { obj.remove(sprite); return; }
      this.nightGlows.push(sprite);
    });
  }

  _updateNightGlow(dayLight = 1) {
    if (!Array.isArray(this.nightGlows) || this.nightGlows.length === 0) return;
    const dl = clamp(dayLight, 0, 1);
    const targetOpacity = lerp(0.85, 0, dl);
    for (let i = 0; i < this.nightGlows.length; i++) {
      const sp = this.nightGlows[i];
      if (sp && sp.material) {
        sp.material.opacity = targetOpacity;
        sp.visible = targetOpacity > 0.02;
      }
    }
  }

_buildCityGardens() {
    if (!this.cityGroup || !Array.isArray(this.blockCenters)) return;

    const lawnMat = new THREE.MeshStandardMaterial({ color: 0x3f7d44, roughness: 0.9 });
    const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x2d5a2e, roughness: 0.85 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.88 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3a733b, roughness: 0.8 });
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.72 });
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.65 });
    const flowerMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });

    const lawnGeo = new THREE.PlaneGeometry(24, 24);
    lawnGeo.rotateX(-Math.PI * 0.5);
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.26, 2.5, 6);
    const crownGeo = new THREE.ConeGeometry(1.5, 3.0, 6);
    const hedgeGeo = new THREE.BoxGeometry(4.2, 1.0, 0.9);
    const benchGeo = new THREE.BoxGeometry(1.6, 0.42, 0.55);
    const flowerGeo = new THREE.BoxGeometry(0.4, 0.22, 0.4);
    const fenceGeo = new THREE.BoxGeometry(18, 0.65, 0.12);

    const maxIdx = Math.max(1, WORLD_CFG.blocksPerSide - 1);
    let blocksBuilt = 0;

    for (let i = 0; i < this.blockCenters.length && blocksBuilt < 120; i++) {
      const b = this.blockCenters[i];
      if ((this.pizzaBlockKeys && this.pizzaBlockKeys.has(i)) || (this.fuelBlockKeys && this.fuelBlockKeys.has(i)) || i === this.landmarkBlockKey || (this.reservedBlockKeys && this.reservedBlockKeys.has(i))) continue;

      const nx = b.bx / maxIdx;
      const nz = b.bz / maxIdx;
      const isBeach = nz > 0.72 && nx > 0.15 && nx < 0.85;
      const isSuburbs = !isBeach && nx < 0.75 && nz < 0.85 && (b.bx + b.bz) % 2 === 0;
      if (isBeach || isSuburbs) continue;
      if ((b.bx + b.bz * 3) % 4 !== 0) continue;

      const gx = clamp(b.x, b.x - 16, b.x + 16);
      const gz = clamp(b.z, b.z - 16, b.z + 16);

      const lawn = new THREE.Mesh(lawnGeo, lawnMat);
      lawn.position.set(gx, WORLD_CFG.sidewalkHeight + 0.035, gz);
      lawn.receiveShadow = true;
      this.cityGroup.add(lawn);

      for (const [tx, tz] of [
        [-6.5, -5.5],
        [6.5, 5.5]
      ]) {
        const cx = clamp(gx + tx, b.x - 16, b.x + 16);
        const cz = clamp(gz + tz, b.z - 16, b.z + 16);
        const tr = new THREE.Mesh(trunkGeo, trunkMat);
        tr.position.set(cx, WORLD_CFG.sidewalkHeight + 1.25, cz);
        tr.castShadow = true;
        this.cityGroup.add(tr);

        const cr = new THREE.Mesh(crownGeo, leafMat);
        cr.position.set(cx, WORLD_CFG.sidewalkHeight + 3.6, cz);
        cr.castShadow = true;
        this.cityGroup.add(cr);
      }

      const hedge = new THREE.Mesh(hedgeGeo, hedgeMat);
      hedge.position.set(gx, WORLD_CFG.sidewalkHeight + 0.5, clamp(gz - 7.5, b.z - 16, b.z + 16));
      this.cityGroup.add(hedge);

      const bench = new THREE.Mesh(benchGeo, benchMat);
      bench.position.set(gx, WORLD_CFG.sidewalkHeight + 0.22, clamp(gz + 5.5, b.z - 16, b.z + 16));
      this.cityGroup.add(bench);

      const fl = new THREE.Mesh(flowerGeo, flowerMat);
      fl.position.set(clamp(gx + 3.2, b.x - 16, b.x + 16), WORLD_CFG.sidewalkHeight + 0.14, clamp(gz + 5.5, b.z - 16, b.z + 16));
      this.cityGroup.add(fl);

      const fnc = new THREE.Mesh(fenceGeo, fenceMat);
      fnc.position.set(gx, WORLD_CFG.sidewalkHeight + 0.35, clamp(gz + 10.5, b.z - 16, b.z + 16));
      this.cityGroup.add(fnc);

      blocksBuilt++;
    }
  }

_enhanceRoads() {
    if (!this.cityGroup || !Array.isArray(this.streetCoords) || this.streetCoords.length === 0) return;

    const stopMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const patchMat = new THREE.MeshStandardMaterial({ color: 0x161b26, roughness: 0.94, metalness: 0.05 });
    const curbMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.75 });
    const arrowMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });

    const stopLineGeo = new THREE.PlaneGeometry(4.2, 0.55);
    stopLineGeo.rotateX(-Math.PI * 0.5);
    const patchGeo = new THREE.PlaneGeometry(3.8, 2.4);
    patchGeo.rotateX(-Math.PI * 0.5);
    const curbStripGeo = new THREE.BoxGeometry(0.35, 0.14, 6.0);
    const arrowGeo = new THREE.ConeGeometry(0.5, 1.35, 3);
    arrowGeo.rotateX(-Math.PI * 0.5);

    const roadW = WORLD_CFG.roadWidth || 14;
    const halfRoad = roadW * 0.5;
    let count = 0;
    const cap = 300;

    for (let i = 0; i < this.streetCoords.length && count < cap; i++) {
      const s = this.streetCoords[i];

      for (let j = 0; j < this.streetCoords.length && count < cap; j += 2) {
        const ix = this.streetCoords[j];
        const iz = s;

        const stopLine = new THREE.Mesh(stopLineGeo, stopMat);
        stopLine.position.set(ix - halfRoad * 0.45, 0.045, iz + halfRoad + 1.2);
        this.cityGroup.add(stopLine);
        count++;

        if (count < cap) {
          const patch = new THREE.Mesh(patchGeo, patchMat);
          patch.position.set(ix + 10, 0.042, iz - halfRoad * 0.25);
          patch.rotation.y = (i + j) * 0.4;
          this.cityGroup.add(patch);
          count++;
        }
      }

      if (count < cap) {
        const curb = new THREE.Mesh(curbStripGeo, curbMat);
        curb.position.set(s + halfRoad + 0.18, 0.07, 8);
        this.cityGroup.add(curb);
        count++;
      }

      if (count < cap && i % 2 === 0) {
        const arr = new THREE.Mesh(arrowGeo, arrowMat);
        arr.position.set(s + halfRoad * 0.25, 0.046, 16);
        this.cityGroup.add(arr);
        count++;
      }
    }
  }

_applySurfaceMaterials() {
    if (typeof THREE === 'undefined') return;

    const aCanvas = document.createElement('canvas');
    aCanvas.width = 128;
    aCanvas.height = 128;
    const aCtx = aCanvas.getContext('2d');
    aCtx.fillStyle = '#252a36';
    aCtx.fillRect(0, 0, 128, 128);

    for (let i = 0; i < 900; i++) {
      const x = (i * 37) % 128;
      const y = (i * 73) % 128;
      const v = 24 + (i % 28);
      aCtx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
      aCtx.fillRect(x, y, 2, 2);
    }

    aCtx.strokeStyle = 'rgba(10, 13, 20, 0.55)';
    aCtx.lineWidth = 1;
    for (let c = 0; c < 6; c++) {
      aCtx.beginPath();
      const sx = (c * 23) % 120;
      const sy = (c * 41) % 110;
      aCtx.moveTo(sx, sy);
      aCtx.lineTo(sx + 10, sy + 7);
      aCtx.lineTo(sx + 18, sy + 5);
      aCtx.stroke();
    }

    const asphaltTex = new THREE.CanvasTexture(aCanvas);
    asphaltTex.wrapS = THREE.RepeatWrapping;
    asphaltTex.wrapT = THREE.RepeatWrapping;
    asphaltTex.repeat.set(42, 42);
    asphaltTex.colorSpace = THREE.SRGBColorSpace;

    const asphaltBump = new THREE.CanvasTexture(aCanvas);
    asphaltBump.wrapS = THREE.RepeatWrapping;
    asphaltBump.wrapT = THREE.RepeatWrapping;
    asphaltBump.repeat.set(42, 42);

    const pCanvas = document.createElement('canvas');
    pCanvas.width = 128;
    pCanvas.height = 128;
    const pCtx = pCanvas.getContext('2d');
    pCtx.fillStyle = '#94a3b8';
    pCtx.fillRect(0, 0, 128, 128);
    pCtx.strokeStyle = 'rgba(30, 41, 59, 0.45)';
    pCtx.lineWidth = 2;
    for (let g = 0; g <= 128; g += 32) {
      pCtx.beginPath();
      pCtx.moveTo(g, 0);
      pCtx.lineTo(g, 128);
      pCtx.stroke();

      pCtx.beginPath();
      pCtx.moveTo(0, g);
      pCtx.lineTo(128, g);
      pCtx.stroke();
    }

    const pavementTex = new THREE.CanvasTexture(pCanvas);
    pavementTex.wrapS = THREE.RepeatWrapping;
    pavementTex.wrapT = THREE.RepeatWrapping;
    pavementTex.repeat.set(36, 36);
    pavementTex.colorSpace = THREE.SRGBColorSpace;

    for (const mat of [this.groundMat, this.cityPadMat]) {
      if (mat) {
        mat.map = asphaltTex;
        mat.bumpMap = asphaltBump;
        mat.bumpScale = 0.04;
        mat.roughness = 0.95;
        mat.metalness = 0.02;
        mat.needsUpdate = true;
      }
    }

    if (this.sidewalkMat) {
      this.sidewalkMat.map = pavementTex;
      this.sidewalkMat.roughness = 0.85;
      this.sidewalkMat.metalness = 0.02;
      this.sidewalkMat.needsUpdate = true;
    }
  }
// Note: Call this._applySurfaceMaterials() inside buildCity() right after this._enhanceRoads().

_addGroundAO() {
    if (!this.cityGroup || typeof THREE === 'undefined') return;

    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 6, 32, 32, 31);
    grad.addColorStop(0, 'rgba(2, 6, 23, 0.52)');
    grad.addColorStop(0.65, 'rgba(2, 6, 23, 0.22)');
    grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);

    const aoTex = new THREE.CanvasTexture(canvas);
    aoTex.colorSpace = THREE.SRGBColorSpace;

    const aoMat = new THREE.MeshBasicMaterial({
      map: aoTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    });
    const aoGeo = new THREE.PlaneGeometry(10, 10);
    aoGeo.rotateX(-Math.PI * 0.5);

    const targets = [];
    this.cityGroup.traverse((obj) => {
      if (!obj || !obj.isMesh || !obj.geometry || !obj.geometry.parameters) return;
      const h = obj.geometry.parameters.height;
      if (typeof h === 'number' && h >= 12) {
        targets.push(obj);
      }
    });

    const limit = Math.min(targets.length, 180);
    for (let i = 0; i < limit; i++) {
      const bldg = targets[i];
      const pad = new THREE.Mesh(aoGeo, aoMat);
      pad.position.set(0, 0.05, 0);
      bldg.add(pad);
    }
  }

_buildStarkTower() {
    if (!this.cityGroup || !Array.isArray(this.blockCenters) || this.blockCenters.length === 0 || typeof THREE === 'undefined') return;
    const idx = typeof this.landmarkBlockKey === 'number' && this.landmarkBlockKey >= 0
      ? Math.min(this.blockCenters.length - 1, this.landmarkBlockKey)
      : Math.floor(this.blockCenters.length * 0.56);
    const b = this.blockCenters[idx];
    if (!b) return;

    const baseY = WORLD_CFG.sidewalkHeight || 0;
    const grp = new THREE.Group();
    grp.position.set(b.x, baseY, b.z);
    this.landmarkPosition = { x: b.x, z: b.z };

    // Ground plaza & central fountain
    const plazaMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.72, metalness: 0.1 });
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.25,
      roughness: 0.15,
      metalness: 0.6
    });
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(28, 0.24, 28), plazaMat);
    plaza.position.y = 0.12;
    plaza.receiveShadow = true;
    grp.add(plaza);

    const fountainRim = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.9, 0.7, 18), plazaMat);
    fountainRim.position.set(0, 0.45, 10.5);
    grp.add(fountainRim);

    const fountainWater = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.45, 18), waterMat);
    fountainWater.position.set(0, 0.52, 10.5);
    grp.add(fountainWater);

    // Layered glass tiers narrowing upward
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0369a1,
      emissiveIntensity: 0.32,
      roughness: 0.18,
      metalness: 0.78
    });
    const ribMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.8 });

    const tier1 = new THREE.Mesh(new THREE.BoxGeometry(14, 22, 14), glassMat);
    tier1.position.y = 11.2;
    tier1.castShadow = true;
    tier1.receiveShadow = true;
    grp.add(tier1);

    const tier2 = new THREE.Mesh(new THREE.BoxGeometry(10.5, 18, 10.5), glassMat);
    tier2.position.y = 31.2;
    tier2.castShadow = true;
    grp.add(tier2);

    const tier3 = new THREE.Mesh(new THREE.BoxGeometry(7.2, 14, 7.2), glassMat);
    tier3.position.y = 47.2;
    grp.add(tier3);

    // Structural vertical ribs on tier 1
    for (const rx of [-7.1, 7.1]) {
      for (const rz of [-7.1, 7.1]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.45, 22, 0.45), ribMat);
        rib.position.set(rx, 11.2, rz);
        grp.add(rib);
      }
    }

    // Rooftop spire + red/blue accent beacons
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.75, 11, 10), ribMat);
    spire.position.y = 59.5;
    grp.add(spire);

    const redBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    redBeacon.position.set(0, 65.2, 0);
    grp.add(redBeacon);

    const blueBand = new THREE.Mesh(
      new THREE.BoxGeometry(7.5, 0.55, 7.5),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    blueBand.position.set(0, 53.8, 0);
    grp.add(blueBand);

    // Glowing 'A' emblem on front facade
    const aCanvas = document.createElement('canvas');
    aCanvas.width = 128;
    aCanvas.height = 128;
    const aCtx = aCanvas.getContext('2d');
    aCtx.fillStyle = '#090d16';
    aCtx.fillRect(0, 0, 128, 128);
    aCtx.strokeStyle = '#38bdf8';
    aCtx.lineWidth = 6;
    aCtx.strokeRect(6, 6, 116, 116);
    aCtx.fillStyle = '#e0f2fe';
    aCtx.font = 'bold 84px sans-serif';
    aCtx.textAlign = 'center';
    aCtx.textBaseline = 'middle';
    aCtx.fillText('A', 64, 68);

    const aTex = new THREE.CanvasTexture(aCanvas);
    aTex.colorSpace = THREE.SRGBColorSpace;
    const emblem = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 5.6),
      new THREE.MeshBasicMaterial({ map: aTex })
    );
    emblem.position.set(0, 47.5, 3.66);
    grp.add(emblem);

    this.cityGroup.add(grp);
  }

_addCityBillboards() {
    if (!this.cityGroup || typeof THREE === 'undefined') return;
    if (!Array.isArray(this.cityBillboards)) {
      this.cityBillboards = [];
    }

    const words = ['CITY', 'MEOW', 'NOS', 'PIZZA'];
    const signTextures = words.map((word, idx) => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 64;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 128, 64);
      const borderCols = ['#38bdf8', '#f59e0b', '#a855f7', '#fb923c'];
      ctx.strokeStyle = borderCols[idx % borderCols.length];
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, 120, 56);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(word, 64, 34);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    });

    const boardGeo = new THREE.PlaneGeometry(4.4, 2.2);
    const targets = [];

    this.cityGroup.traverse((obj) => {
      if (!obj || !obj.isMesh || !obj.geometry || !obj.geometry.parameters) return;
      const h = obj.geometry.parameters.height;
      const w = obj.geometry.parameters.width;
      if (typeof h === 'number' && h >= 14 && typeof w === 'number' && w >= 6) {
        targets.push(obj);
      }
    });

    const limit = Math.min(targets.length, 60);
    for (let i = 0; i < limit; i++) {
      const bldg = targets[i];
      const d = (bldg.geometry.parameters && bldg.geometry.parameters.depth) || 8;
      const mat = new THREE.MeshBasicMaterial({
        map: signTextures[i % signTextures.length],
        side: THREE.DoubleSide
      });
      const sign = new THREE.Mesh(boardGeo, mat);
      const yPos = Math.min(18, (bldg.geometry.parameters.height || 16) * 0.42);
      sign.position.set(0, yPos, d * 0.5 + 0.12);
      bldg.add(sign);
      this.cityBillboards.push(sign);
    }
  }

_enhanceStreetTrees() {
    if (!this.cityGroup || typeof THREE === 'undefined') return;

    const crowns = [];
    this.cityGroup.traverse((obj) => {
      if (!obj || !obj.isMesh || !obj.geometry || !obj.geometry.parameters) return;
      const gType = obj.geometry.type;
      const p = obj.geometry.parameters;
      if (gType === 'ConeGeometry' && typeof p.radius === 'number' && typeof p.height === 'number' && p.radius <= 2.2 && p.height <= 4.2) {
        crowns.push(obj);
      }
    });

    const upperCrownGeo = new THREE.ConeGeometry(0.95, 2.0, 6);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.9 });
    const baseGeo = new THREE.CylinderGeometry(0.24, 0.34, 0.55, 6);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x090d16,
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    });
    const shadowGeo = new THREE.CircleGeometry(1.45, 10);
    shadowGeo.rotateX(-Math.PI * 0.5);

    const limit = Math.min(crowns.length, 120);
    for (let i = 0; i < limit; i++) {
      const crown = crowns[i];
      const crownMat = crown.material;

      const topTier = new THREE.Mesh(upperCrownGeo, crownMat);
      topTier.position.set(0, 1.35, 0);
      crown.add(topTier);

      const collar = new THREE.Mesh(baseGeo, baseMat);
      collar.position.set(crown.position.x, 0.28, crown.position.z);
      if (crown.parent) {
        crown.parent.add(collar);
      }

      const disc = new THREE.Mesh(shadowGeo, shadowMat);
      disc.position.set(crown.position.x, 0.04, crown.position.z);
      if (crown.parent) {
        crown.parent.add(disc);
      }
    }
  }

_addSkyClouds() {
    if (!this._skyDomeGroup || typeof THREE === 'undefined') return;

    if (Array.isArray(this._cloudSprites)) {
      for (let i = 0; i < this._cloudSprites.length; i++) {
        const sp = this._cloudSprites[i];
        if (sp && sp.parent) sp.parent.remove(sp);
      }
    }
    this._cloudSprites = [];

    const existingSprite = this._skyDomeGroup.children.find((c) => c && c.isSprite && c.material && c.material.map);
    let cloudTex = existingSprite ? existingSprite.material.map : null;

    if (!cloudTex) {
      const cCanvas = document.createElement('canvas');
      cCanvas.width = 128;
      cCanvas.height = 128;
      const cCtx = cCanvas.getContext('2d');
      const grad = cCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.58)');
      grad.addColorStop(0.6, 'rgba(255, 255, 255, 0.24)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      cCtx.fillStyle = grad;
      cCtx.fillRect(0, 0, 128, 128);
      cloudTex = new THREE.CanvasTexture(cCanvas);
      cloudTex.colorSpace = THREE.SRGBColorSpace;
    }

    for (let i = this._skyDomeGroup.children.length - 1; i >= 0; i--) {
      const ch = this._skyDomeGroup.children[i];
      if (ch && ch.isSprite) {
        this._skyDomeGroup.remove(ch);
      }
    }

    const sharedMat = new THREE.SpriteMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      fog: false
    });

    const configs = [
      [-160, 122, -110, 74, 28],
      [-55, 134, -145, 86, 32],
      [65, 128, -125, 70, 26],
      [155, 140, -90, 92, 34],
      [-135, 118, 45, 68, 25],
      [-25, 136, 85, 82, 30],
      [85, 124, 65, 76, 28],
      [165, 138, 115, 88, 32],
      [-90, 144, 155, 78, 29],
      [25, 120, -40, 64, 24]
    ];

    for (let i = 0; i < configs.length; i++) {
      const [cx, cy, cz, sx, sy] = configs[i];
      const sp = new THREE.Sprite(sharedMat);
      sp.position.set(cx, cy, cz);
      sp.scale.set(sx, sy, 1);
      sp.renderOrder = -1;
      this._skyDomeGroup.add(sp);
      this._cloudSprites.push(sp);
    }
  }

_addEnvironmentReflections() {
    if (typeof THREE === 'undefined') return;

    const makeFace = (topHex, botHex) => {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 0, 64);
      g.addColorStop(0, topHex);
      g.addColorStop(1, botHex);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      return c;
    };

    const px = makeFace('#7dd3fc', '#334155');
    const nx = makeFace('#7dd3fc', '#334155');
    const py = makeFace('#bae6fd', '#38bdf8');
    const ny = makeFace('#1e293b', '#0f172a');
    const pz = makeFace('#93c5fd', '#475569');
    const nz = makeFace('#93c5fd', '#475569');

    const envTex = new THREE.CubeTexture([px, nx, py, ny, pz, nz]);
    envTex.colorSpace = THREE.SRGBColorSpace;
    envTex.needsUpdate = true;
    this._envMap = envTex;

    if (Array.isArray(this._buildingMats)) {
      for (let i = 0; i < this._buildingMats.length; i++) {
        const m = this._buildingMats[i];
        if (m) {
          m.envMap = envTex;
          m.envMapIntensity = 0.35;
          m.needsUpdate = true;
        }
      }
    }

    for (const mat of [this.groundMat, this.cityPadMat]) {
      if (mat) {
        mat.envMap = envTex;
        mat.envMapIntensity = 0.1;
        mat.needsUpdate = true;
      }
    }
  }

_addHelipads() {
    if (!this.cityGroup || typeof THREE === 'undefined') return;
    this.helipads = [];

    const padMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.15 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5, metalness: 0.7 });
    const hMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide });
    const lightMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    const padGeo = new THREE.BoxGeometry(10, 0.25, 10);
    const hBarGeo = new THREE.PlaneGeometry(0.75, 4.4);
    hBarGeo.rotateX(-Math.PI * 0.5);
    const hCrossGeo = new THREE.PlaneGeometry(2.6, 0.75);
    hCrossGeo.rotateX(-Math.PI * 0.5);
    const circleGeo = new THREE.RingGeometry(3.2, 3.7, 24);
    circleGeo.rotateX(-Math.PI * 0.5);
    const lightGeo = new THREE.SphereGeometry(0.24, 8, 8);
    const railGeo = new THREE.BoxGeometry(10.2, 0.45, 0.12);

    const buildPadAt = (wx, topY, wz) => {
      const grp = new THREE.Group();
      grp.position.set(wx, topY, wz);

      const deck = new THREE.Mesh(padGeo, padMat);
      deck.position.y = 0.125;
      deck.receiveShadow = true;
      grp.add(deck);

      const leftH = new THREE.Mesh(hBarGeo, hMat);
      leftH.position.set(-1.1, 0.27, 0);
      const rightH = new THREE.Mesh(hBarGeo, hMat);
      rightH.position.set(1.1, 0.27, 0);
      const midH = new THREE.Mesh(hCrossGeo, hMat);
      midH.position.set(0, 0.27, 0);
      const ring = new THREE.Mesh(circleGeo, ringMat);
      ring.position.set(0, 0.27, 0);
      grp.add(leftH, rightH, midH, ring);

      for (const [lx, lz] of [[-4.5, -4.5], [4.5, -4.5], [-4.5, 4.5], [4.5, 4.5]]) {
        const bulb = new THREE.Mesh(lightGeo, lightMat);
        bulb.position.set(lx, 0.36, lz);
        grp.add(bulb);
      }

      const fRail = new THREE.Mesh(railGeo, railMat);
      fRail.position.set(0, 0.45, 5.05);
      const bRail = new THREE.Mesh(railGeo, railMat);
      bRail.position.set(0, 0.45, -5.05);
      grp.add(fRail, bRail);

      this.cityGroup.add(grp);
      this.helipads.push({ x: wx, y: topY + 0.25, z: wz });
    };

    const tallBuildings = [];
    this.cityGroup.traverse((obj) => {
      if (!obj || !obj.isMesh || !obj.geometry || !obj.geometry.parameters) return;
      const h = obj.geometry.parameters.height;
      const w = obj.geometry.parameters.width;
      const d = obj.geometry.parameters.depth;
      if (typeof h === 'number' && h >= 30 && typeof w === 'number' && w >= 10 && typeof d === 'number' && d >= 10) {
        tallBuildings.push(obj);
      }
    });

    const step = Math.max(1, Math.floor(tallBuildings.length / 18));
    for (let i = 0; i < tallBuildings.length && this.helipads.length < 18; i += step) {
      const bMesh = tallBuildings[i];
      const bPos = new THREE.Vector3();
      bMesh.getWorldPosition(bPos);
      const h = bMesh.geometry.parameters.height || 30;
      buildPadAt(bPos.x, bPos.y + h * 0.5, bPos.z);
    }

    const span = (typeof WORLD_CFG !== 'undefined' && WORLD_CFG.gridSpan) ? WORLD_CFG.gridSpan : 1100;
    const airportX = this.airportCenter && typeof this.airportCenter.x === 'number' ? this.airportCenter.x : span * 0.25;
    const airportZ = this.airportCenter && typeof this.airportCenter.z === 'number' ? this.airportCenter.z : span * 0.25;
    buildPadAt(airportX, 0.05, airportZ);

    const hospBlock = Array.isArray(this.blockCenters) && this.blockCenters.length > 0
      ? this.blockCenters[Math.floor(this.blockCenters.length * 0.22)]
      : { x: -80, z: -80 };
    if (hospBlock) {
      buildPadAt(hospBlock.x, WORLD_CFG.sidewalkHeight || 0, hospBlock.z);
    }
  }

  _buildCityLandmarks() {
    if (!this.cityGroup || typeof THREE === 'undefined') return;
    const halfSpan = WORLD_CFG.halfSpan || 587;
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.42, metalness: 0.78 });
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const cableMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const wheelMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    const dummy = new THREE.Object3D();
    const tierGeo = new THREE.CylinderGeometry(1, 1, 1, 12);
    const spire = new THREE.InstancedMesh(tierGeo, steelMat, 4);
    spire.castShadow = false;
    const tiers = [{ y: 18, r: 6.5, h: 36 }, { y: 46, r: 4.2, h: 22 }, { y: 65, r: 2.4, h: 18 }, { y: 81, r: 0.7, h: 16 }];
    for (let i = 0; i < tiers.length; i++) {
      dummy.position.set(18, tiers[i].y, 18);
      dummy.scale.set(tiers[i].r, tiers[i].h, tiers[i].r);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      spire.setMatrixAt(i, dummy.matrix);
    }
    spire.instanceMatrix.needsUpdate = true;
    const beacon = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.45, 8, 20), beaconMat);
    beacon.rotation.x = Math.PI * 0.5;
    beacon.position.set(18, 56, 18);
    beacon.castShadow = false;
    const pylonGeo = new THREE.BoxGeometry(1, 1, 1);
    const bx = halfSpan * 0.68, bz = -halfSpan * 0.42;
    const pylons = new THREE.InstancedMesh(pylonGeo, steelMat, 4);
    pylons.castShadow = false;
    for (let i = 0; i < 4; i++) {
      dummy.position.set(bx + (i < 2 ? -18 : 18), 16, bz + (i % 2 ? 6 : -6));
      dummy.scale.set(1.8, 32, 1.8);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      pylons.setMatrixAt(i, dummy.matrix);
    }
    pylons.instanceMatrix.needsUpdate = true;
    const stays = new THREE.InstancedMesh(pylonGeo, cableMat, 4);
    stays.castShadow = false;
    for (let i = 0; i < 4; i++) {
      dummy.position.set(bx + (i < 2 ? -10 : 10), 17, bz + (i % 2 ? 6 : -6));
      dummy.scale.set(0.24, 24, 0.24);
      dummy.rotation.set(0, 0, i < 2 ? 0.55 : -0.55);
      dummy.updateMatrix();
      stays.setMatrixAt(i, dummy.matrix);
    }
    stays.instanceMatrix.needsUpdate = true;
    const hx = -halfSpan * 0.72, hz = halfSpan * 0.68;
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(14, 0.55, 8, 24), wheelMat);
    wheel.position.set(hx, 18, hz);
    wheel.castShadow = false;
    const legs = new THREE.InstancedMesh(pylonGeo, steelMat, 2);
    legs.castShadow = false;
    for (let i = 0; i < 2; i++) {
      dummy.position.set(hx + (i === 0 ? -4.5 : 4.5), 9.5, hz);
      dummy.scale.set(0.9, 19, 1.2);
      dummy.rotation.set(0, 0, i === 0 ? -0.24 : 0.24);
      dummy.updateMatrix();
      legs.setMatrixAt(i, dummy.matrix);
    }
    legs.instanceMatrix.needsUpdate = true;
    this.cityGroup.add(spire, beacon, pylons, stays, wheel, legs);
  }

  /* === STEP 76: CITY EXPANSION (direct-authored, no Gemini) ============ */

  _buildCentralPark() {
    if (!this.cityGroup || !Array.isArray(this.blockCenters)) return;
    const bpS = WORLD_CFG.blocksPerSide;
    const b = this.blockCenters[9 * bpS + 9];
    if (!b) return;
    const base = WORLD_CFG.sidewalkHeight;

    const lawnMat = new THREE.MeshStandardMaterial({ color: 0x3f9142, roughness: 0.92 });
    const pathMat = new THREE.MeshStandardMaterial({ color: 0xd8cba4, roughness: 0.95 });
    const waterMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.25, metalness: 0.15 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.88 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f8f3f, roughness: 0.82 });
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.72 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.8 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.75 });

    const addPlane = (w, d, mat, y, ox = 0, oz = 0) => {
      const g = new THREE.PlaneGeometry(w, d);
      g.rotateX(-Math.PI * 0.5);
      const m = new THREE.Mesh(g, mat);
      m.position.set(b.x + ox, base + y, b.z + oz);
      m.receiveShadow = true;
      this.cityGroup.add(m);
      return m;
    };

    addPlane(41, 41, lawnMat, 0.03);
    addPlane(41, 3.2, pathMat, 0.05);          // east-west path
    addPlane(3.2, 41, pathMat, 0.05);          // north-south path

    // Pond with stone rim, north-east quadrant
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.4, 0.16, 24), rimMat);
    rim.position.set(b.x + 9, base + 0.10, b.z - 9);
    this.cityGroup.add(rim);
    const pond = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 5.8, 0.18, 24), waterMat);
    pond.position.set(b.x + 9, base + 0.14, b.z - 9);
    this.cityGroup.add(pond);

    // Trees around the perimeter (shared geometry, no per-frame cost)
    const trunkGeo = new THREE.CylinderGeometry(0.2, 0.3, 2.8, 6);
    const crownGeo = new THREE.SphereGeometry(1.9, 8, 6);
    const treeSpots = [
      [-15, -15], [-15, 15], [15, 15], [15, -15], [3, -16], [-16, 3],
      [16, 2], [3, 16], [-8, 15], [15, 8]
    ];
    for (const [tx, tz] of treeSpots) {
      const tr = new THREE.Mesh(trunkGeo, trunkMat);
      tr.position.set(b.x + tx, base + 1.4, b.z + tz);
      tr.castShadow = true;
      this.cityGroup.add(tr);
      const cr = new THREE.Mesh(crownGeo, leafMat);
      cr.position.set(b.x + tx, base + 3.9, b.z + tz);
      cr.castShadow = true;
      this.cityGroup.add(cr);
    }

    // Benches
    const benchSeat = new THREE.BoxGeometry(2.0, 0.12, 0.6);
    const benchBack = new THREE.BoxGeometry(2.0, 0.5, 0.1);
    const benchLeg = new THREE.BoxGeometry(0.12, 0.4, 0.5);
    for (const [bxp, bzp, rot] of [[3, -3, 0.6], [14, -3, -0.4], [-6, 6, 2.4], [6, 12, 3.14]]) {
      const g = new THREE.Group();
      const seat = new THREE.Mesh(benchSeat, benchMat); seat.position.y = 0.46;
      const back = new THREE.Mesh(benchBack, benchMat); back.position.set(0, 0.72, -0.28);
      const l1 = new THREE.Mesh(benchLeg, benchMat); l1.position.set(-0.85, 0.23, 0);
      const l2 = new THREE.Mesh(benchLeg, benchMat); l2.position.set(0.85, 0.23, 0);
      g.add(seat, back, l1, l2);
      g.position.set(b.x + bxp, base, b.z + bzp);
      g.rotation.y = rot;
      this.cityGroup.add(g);
    }

    // Gazebo, south-west quadrant
    const gz = new THREE.Group();
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.3, 10), rimMat);
    floor.position.y = 0.15;
    gz.add(floor);
    const postGeo = new THREE.CylinderGeometry(0.14, 0.14, 2.6, 6);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const post = new THREE.Mesh(postGeo, woodMat);
      post.position.set(Math.cos(a) * 2.7, 1.6, Math.sin(a) * 2.7);
      gz.add(post);
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.7, 8), roofMat);
    roof.position.y = 3.7;
    gz.add(roof);
    gz.position.set(b.x - 10, base, b.z + 10);
    gz.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.cityGroup.add(gz);
  }

  _buildCivicCenter() {
    if (!this.cityGroup || !Array.isArray(this.blockCenters)) return;
    const bpS = WORLD_CFG.blocksPerSide;
    const b = this.blockCenters[10 * bpS + 9];
    if (!b) return;
    const base = WORLD_CFG.sidewalkHeight;

    const plazaMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.9 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xe8eef5, roughness: 0.7 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.6, metalness: 0.3 });
    const domeMat = new THREE.MeshStandardMaterial({ color: 0x5ea7c4, roughness: 0.4, metalness: 0.6 });
    const flagMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.8 });
    const bedMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.95 });
    const flowerMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });

    // Plaza tiles
    const plaza = new THREE.Mesh(new THREE.PlaneGeometry(41, 41), plazaMat);
    plaza.rotation.x = -Math.PI * 0.5;
    plaza.position.set(b.x, base + 0.03, b.z);
    plaza.receiveShadow = true;
    this.cityGroup.add(plaza);

    // Main hall on the north half, front face open to the plaza
    const hallW = 26, hallD = 15, hallH = 11;
    const hall = new THREE.Mesh(new THREE.BoxGeometry(hallW, hallH, hallD), wallMat);
    hall.position.set(b.x, base + hallH * 0.5, b.z - 10);
    hall.castShadow = true;
    hall.receiveShadow = true;
    this.cityGroup.add(hall);
    this.colliders.push({
      minX: b.x - hallW * 0.5, maxX: b.x + hallW * 0.5,
      minZ: b.z - 10 - hallD * 0.5, maxZ: b.z - 10 + hallD * 0.5, height: hallH
    });

    // Dome on the roof (upper hemisphere)
    const dome = new THREE.Mesh(new THREE.SphereGeometry(5, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), domeMat);
    dome.position.set(b.x, base + hallH, b.z - 10);
    dome.castShadow = true;
    this.cityGroup.add(dome);

    // Portico: 6 columns + entablature on the south face
    const colGeo = new THREE.CylinderGeometry(0.55, 0.55, 6.5, 10);
    const porticoZ = b.z - 2.2;
    for (let i = 0; i < 6; i++) {
      const col = new THREE.Mesh(colGeo, wallMat);
      col.position.set(b.x - 9 + i * 3.6, base + 3.25, porticoZ);
      col.castShadow = true;
      this.cityGroup.add(col);
    }
    const entab = new THREE.Mesh(new THREE.BoxGeometry(21, 1, 2), trimMat);
    entab.position.set(b.x, base + 7, porticoZ);
    entab.castShadow = true;
    this.cityGroup.add(entab);
    this.colliders.push({
      minX: b.x - 10.5, maxX: b.x + 10.5,
      minZ: porticoZ - 1.2, maxZ: porticoZ + 1.2, height: 7.5
    });

    // Flag pole + flag on the plaza
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 9, 6), trimMat);
    pole.position.set(b.x + 14, base + 4.5, b.z + 12);
    pole.castShadow = true;
    this.cityGroup.add(pole);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.4, 0.06), flagMat);
    flag.position.set(b.x + 14 + 1.25, base + 8.2, b.z + 12);
    this.cityGroup.add(flag);

    // Flower beds flanking the entrance
    for (const fx of [-12, 12]) {
      const bed = new THREE.Mesh(new THREE.BoxGeometry(5, 0.4, 1.2), bedMat);
      bed.position.set(b.x + fx, base + 0.22, b.z + 12);
      this.cityGroup.add(bed);
      const bloom = new THREE.Mesh(new THREE.BoxGeometry(5, 0.25, 1.0), flowerMat);
      bloom.position.set(b.x + fx, base + 0.52, b.z + 12);
      this.cityGroup.add(bloom);
    }
  }

  _buildConstructionSite() {
    if (!this.cityGroup || !Array.isArray(this.blockCenters)) return;
    const bpS = WORLD_CFG.blocksPerSide;
    const b = this.blockCenters[9 * bpS + 10];
    if (!b) return;
    const base = WORLD_CFG.sidewalkHeight;

    const dirtMat = new THREE.MeshStandardMaterial({ color: 0x8b6f47, roughness: 0.98 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.7 });
    const slabMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.75, metalness: 0.2 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.8 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.8 });
    const palletMat = new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.9 });
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x71717a, roughness: 0.5, metalness: 0.5 });

    // Dirt ground
    const dirt = new THREE.Mesh(new THREE.PlaneGeometry(41, 41), dirtMat);
    dirt.rotation.x = -Math.PI * 0.5;
    dirt.position.set(b.x, base + 0.03, b.z);
    dirt.receiveShadow = true;
    this.cityGroup.add(dirt);

    // Unfinished steel frame: 3x2 columns + partial slabs
    const colGeo = new THREE.BoxGeometry(0.9, 9.5, 0.9);
    for (const cx of [-7, 0, 7]) {
      for (const cz of [-5, 5]) {
        const col = new THREE.Mesh(colGeo, steelMat);
        col.position.set(b.x + cx, base + 4.75, b.z + cz);
        col.castShadow = true;
        this.cityGroup.add(col);
      }
    }
    const slab1 = new THREE.Mesh(new THREE.BoxGeometry(16, 0.5, 12), slabMat);
    slab1.position.set(b.x, base + 4.7, b.z);
    slab1.castShadow = true; slab1.receiveShadow = true;
    this.cityGroup.add(slab1);
    const slab2 = new THREE.Mesh(new THREE.BoxGeometry(10, 0.5, 12), slabMat);
    slab2.position.set(b.x - 3, base + 9.4, b.z);
    slab2.castShadow = true; slab2.receiveShadow = true;
    this.cityGroup.add(slab2);
    this.colliders.push({ minX: b.x - 8.5, maxX: b.x + 8.5, minZ: b.z - 6, maxZ: b.z + 6, height: 9.5 });

    // Tower crane: mast + animated slewing arm
    const crane = new THREE.Group();
    const cx = b.x + 14, cz = b.z - 12;
    const cBase = new THREE.Mesh(new THREE.BoxGeometry(4, 1.6, 4), steelMat);
    cBase.position.y = 0.8;
    crane.add(cBase);
    const mast = new THREE.Mesh(new THREE.BoxGeometry(1.2, 22, 1.2), steelMat);
    mast.position.y = 1.6 + 11;
    mast.castShadow = true;
    crane.add(mast);
    const slew = new THREE.Group();
    slew.position.y = 1.6 + 22;
    const jib = new THREE.Mesh(new THREE.BoxGeometry(20, 0.9, 0.9), steelMat);
    jib.position.x = 8;
    slew.add(jib);
    const counterJib = new THREE.Mesh(new THREE.BoxGeometry(7, 0.9, 0.9), steelMat);
    counterJib.position.x = -4.5;
    slew.add(counterJib);
    const counterweight = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.6, 1.6), slabMat);
    counterweight.position.set(-7.5, -0.4, 0);
    slew.add(counterweight);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.8, 1.6), steelMat);
    cab.position.set(1.4, -1.4, 0);
    slew.add(cab);
    const cable = new THREE.Mesh(new THREE.BoxGeometry(0.1, 7, 0.1), steelMat);
    cable.position.set(15, -3.5, 0);
    slew.add(cable);
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), slabMat);
    hook.position.set(15, -7.2, 0);
    slew.add(hook);
    slew.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    crane.add(slew);
    crane.position.set(cx, base, cz);
    this.cityGroup.add(crane);
    this.constructionCrane = slew;
    this.colliders.push({ minX: cx - 2.5, maxX: cx + 2.5, minZ: cz - 2.5, maxZ: cz + 2.5, height: 23.6 });

    // Striped safety barriers around the perimeter (gap on the south entrance)
    const barrierGeo = new THREE.BoxGeometry(8, 0.9, 0.5);
    let bi = 0;
    const putBarrier = (x, z, alongX) => {
      const bar = new THREE.Mesh(barrierGeo, (bi % 2 === 0) ? orangeMat : whiteMat);
      bar.position.set(b.x + x, base + 0.45, b.z + z);
      if (!alongX) bar.rotation.y = Math.PI * 0.5;
      this.cityGroup.add(bar);
      this.colliders.push({
        minX: b.x + x - (alongX ? 4 : 0.25), maxX: b.x + x + (alongX ? 4 : 0.25),
        minZ: b.z + z - (alongX ? 0.25 : 4), maxZ: b.z + z + (alongX ? 0.25 : 4),
        height: 0.9
      });
      bi++;
    };
    for (const off of [-13, -4.5, 4.5, 13]) { putBarrier(off, -18, true); }
    // South side leaves an 8 m gap at x=0 for vehicle entry
    for (const off of [-13, -8, 8, 13]) { putBarrier(off, 18, true); }
    for (const off of [-13, 0, 13]) { putBarrier(-18, off, false); putBarrier(18, off, false); }

    // South entrance gap at x=0 (no barrier placed there); materials + pallets
    const palletGeo = new THREE.BoxGeometry(2, 1.2, 1.6);
    for (const [px, pz, k] of [[-10, 10, 0], [10, 10, 1], [-12, -10, 2], [12, -8, 3]]) {
      const pal = new THREE.Mesh(palletGeo, palletMat);
      pal.position.set(b.x + px, base + 0.6 + (k % 2) * 1.25, b.z + pz);
      pal.rotation.y = k * 0.4;
      pal.castShadow = true;
      this.cityGroup.add(pal);
    }
    const pipeGeo = new THREE.CylinderGeometry(0.5, 0.5, 3, 10);
    for (let i = 0; i < 3; i++) {
      const pipe = new THREE.Mesh(pipeGeo, pipeMat);
      pipe.rotation.z = Math.PI * 0.5;      // lay along X, then stack
      pipe.position.set(b.x - 14, base + 0.5 + i * 1.0, b.z + 12);
      pipe.castShadow = true;
      this.cityGroup.add(pipe);
    }
  }

  _buildNightMarket() {
    if (!this.cityGroup || !Array.isArray(this.blockCenters)) return;
    const bpS = WORLD_CFG.blocksPerSide;
    const b = this.blockCenters[8 * bpS + 10];
    if (!b) return;
    const base = WORLD_CFG.sidewalkHeight;

    const groundMat = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.95 });
    const counterMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.8 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6, metalness: 0.4 });
    const goodsMat = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.7 });
    const neonColors = [0xff4d6d, 0x22d3ee, 0xfbbf24, 0xc084fc];
    const canopyColors = [0xef4444, 0xf59e0b, 0x14b8a6, 0x8b5cf6];
    const neonMat = new THREE.MeshBasicMaterial({ color: 0xff4d6d });

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(41, 41), groundMat);
    ground.rotation.x = -Math.PI * 0.5;
    ground.position.set(b.x, base + 0.03, b.z);
    ground.receiveShadow = true;
    this.cityGroup.add(ground);

    // Two stall rows facing the central aisle
    const stallX = [-12, -4, 4, 12];
    const stallGeo = new THREE.BoxGeometry(3.2, 0.95, 1.4);
    const shelfGeo = new THREE.BoxGeometry(3.2, 1.5, 0.3);
    const postGeo = new THREE.CylinderGeometry(0.12, 0.12, 2.3, 6);
    const canopyGeo = new THREE.BoxGeometry(3.6, 0.14, 2.4);
    const goodsGeo = new THREE.BoxGeometry(0.6, 0.3, 0.5);
    const canopyMats = canopyColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, side: THREE.DoubleSide }));
    const canopyNeonMats = neonColors.map((c) => new THREE.MeshBasicMaterial({ color: c }));
    for (const rowZ of [-8, 8]) {
      const face = rowZ < 0 ? 1 : -1; // stall front faces the aisle
      for (let i = 0; i < stallX.length; i++) {
        const sx = b.x + stallX[i];
        const sz = b.z + rowZ;
        const k = (i + (rowZ < 0 ? 0 : 2)) % canopyColors.length;
        const counter = new THREE.Mesh(stallGeo, counterMat);
        counter.position.set(sx, base + 0.475, sz);
        counter.castShadow = true;
        this.cityGroup.add(counter);
        this.colliders.push({ minX: sx - 1.6, maxX: sx + 1.6, minZ: sz - 0.7, maxZ: sz + 0.7, height: 0.95 });
        const shelf = new THREE.Mesh(shelfGeo, counterMat);
        shelf.position.set(sx, base + 1.5, sz + face * -0.55);
        this.cityGroup.add(shelf);
        for (const [px, pz] of [[-1.4, -0.55], [1.4, -0.55], [-1.4, 0.55], [1.4, 0.55]]) {
          const post = new THREE.Mesh(postGeo, postMat);
          post.position.set(sx + px, base + 1.15, sz + pz);
          post.castShadow = true;
          this.cityGroup.add(post);
        }
        const canopy = new THREE.Mesh(canopyGeo, canopyMats[k]);
        canopy.position.set(sx, base + 2.45, sz);
        canopy.castShadow = true;
        this.cityGroup.add(canopy);
        // neon strip on the back shelf
        const neonMat2 = canopyNeonMats[k % canopyNeonMats.length];
        const neon = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 0.1), k % 2 === 0 ? neonMat : neonMat2);
        neon.position.set(sx, base + 1.5, sz + face * -0.72);
        this.cityGroup.add(neon);
        // goods on the counter
        for (const gx of [-0.7, 0.7]) {
          const good = new THREE.Mesh(goodsGeo, goodsMat);
          good.position.set(sx + gx, base + 1.1, sz + face * 0.2);
          this.cityGroup.add(good);
        }
      }
    }

    // String lights across the aisle: 2 catenary strings + 4 poles
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfef08a, emissiveIntensity: 0.1 });
    this.nightMarketBulbMat = bulbMat;
    const bulbGeo = new THREE.SphereGeometry(0.14, 6, 6);
    const poleGeo = new THREE.CylinderGeometry(0.12, 0.12, 4.6, 6);
    const poleH = base + 4.6;
    for (const szOff of [-4.5, 4.5]) {
      for (const sxOff of [-18, 18]) {
        const pole = new THREE.Mesh(poleGeo, postMat);
        pole.position.set(b.x + sxOff, base + 2.3, b.z + szOff);
        pole.castShadow = true;
        this.cityGroup.add(pole);
      }
      for (let i = 0; i < 13; i++) {
        const t = i / 12;
        const bulb = new THREE.Mesh(bulbGeo, bulbMat);
        const bx = -18 + t * 36;
        const sag = Math.sin(t * Math.PI) * 1.1;
        bulb.position.set(b.x + bx, poleH - sag, b.z + szOff);
        this.cityGroup.add(bulb);
      }
    }

    // Food cart at the corner
    const cartMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 });
    const cart = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.2, 1.4), cartMat);
    cart.position.set(b.x + 16, base + 1.0, b.z + 14);
    cart.castShadow = true;
    this.cityGroup.add(cart);
    const cartTop = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 1.8), canopyMats[1]);
    cartTop.position.set(b.x + 16, base + 1.9, b.z + 14);
    this.cityGroup.add(cartTop);
    const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.25, 10);
    for (const wx of [-0.9, 0.9]) {
      const wheel = new THREE.Mesh(wheelGeo, postMat);
      wheel.rotation.x = Math.PI * 0.5;
      wheel.position.set(b.x + 16 + wx, base + 0.45, b.z + 15);
      this.cityGroup.add(wheel);
    }
    this.colliders.push({ minX: b.x + 16 - 1.4, maxX: b.x + 16 + 1.4, minZ: b.z + 14 - 0.8, maxZ: b.z + 14 + 0.9, height: 1.9 });

    // Crates
    const crateGeo = new THREE.BoxGeometry(1.2, 1.2, 1.2);
    for (const [cxp, czp] of [[-16, -12], [-15.4, -10.6], [16, -12]]) {
      const crate = new THREE.Mesh(crateGeo, goodsMat);
      crate.position.set(b.x + cxp, base + 0.6, b.z + czp);
      crate.castShadow = true;
      this.cityGroup.add(crate);
    }

    // Neon "NIGHT MARKET" strip above the aisle
    const strip = new THREE.Mesh(new THREE.BoxGeometry(12, 0.7, 0.12), neonMat);
    strip.position.set(b.x, base + 5.2, b.z);
    this.cityGroup.add(strip);
    const poleA = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 5.2, 6), postMat);
    poleA.position.set(b.x - 7, base + 2.6, b.z);
    this.cityGroup.add(poleA);
    const poleB = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 5.2, 6), postMat);
    poleB.position.set(b.x + 7, base + 2.6, b.z);
    this.cityGroup.add(poleB);
  }

  _buildBeachPlaza() {
    if (!this.cityGroup || !Array.isArray(this.blockCenters)) return;
    const bpS = WORLD_CFG.blocksPerSide;
    const b1 = this.blockCenters[10 * bpS + 16];
    const b2 = this.blockCenters[11 * bpS + 16];
    if (!b1 || !b2) return;
    const base = WORLD_CFG.sidewalkHeight;

    const sandMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.92 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.85 });
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const hutMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.75 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.7 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5, metalness: 0.4 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
    const netMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
    const chairMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.8 });
    const umbrellaColors = [0xef4444, 0xfbbf24, 0x2dd4bf, 0xf472b6, 0x60a5fa];

    const addSand = (cx, cz) => {
      const g = new THREE.PlaneGeometry(41, 41);
      g.rotateX(-Math.PI * 0.5);
      const m = new THREE.Mesh(g, sandMat);
      m.position.set(cx, base + 0.03, cz);
      m.receiveShadow = true;
      this.cityGroup.add(m);
    };
    addSand(b1.x, b1.z);
    addSand(b2.x, b2.z);

    // Volleyball court on b1
    const ccx = b1.x, ccz = b1.z + 2;
    for (const [lx, lz, lw, ld] of [[0, -4, 14, 0.18], [0, 4, 14, 0.18], [-7, 0, 0.18, 8], [7, 0, 0.18, 8], [0, 0, 0.18, 8]]) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(lw, 0.02, ld), lineMat);
      line.position.set(ccx + lx, base + 0.06, ccz + lz);
      this.cityGroup.add(line);
    }
    // central divider is the net line at lx=0 handled above; add net
    const netPost = new THREE.CylinderGeometry(0.09, 0.09, 2.4, 6);
    const np1 = new THREE.Mesh(netPost, steelMat); np1.position.set(ccx, base + 1.2, ccz - 4.5); this.cityGroup.add(np1);
    const np2 = new THREE.Mesh(netPost, steelMat); np2.position.set(ccx, base + 1.2, ccz + 4.5); this.cityGroup.add(np2);
    const net = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.6), netMat);
    net.position.set(ccx, base + 1.6, ccz);
    net.rotation.y = Math.PI * 0.5;
    this.cityGroup.add(net);

    // Umbrellas + loungers (spread across both blocks)
    const umbrellaPoleGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.4, 6);
    const umbrellaTopGeo = new THREE.ConeGeometry(1.9, 0.9, 8);
    const loungerGeo = new THREE.BoxGeometry(2.0, 0.18, 0.8);
    const backGeo = new THREE.BoxGeometry(2.0, 0.16, 0.7);
    const spots = [
      [b1.x - 12, b1.z - 12], [b1.x - 10, b1.z + 14], [b1.x + 14, b1.z - 10],
      [b2.x + 10, b2.z - 12], [b2.x + 12, b2.z + 10], [b2.x - 12, b2.z + 12]
    ];
    const umbrellaMats = umbrellaColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));
    for (let i = 0; i < spots.length; i++) {
      const [ux, uz] = spots[i];
      const pole = new THREE.Mesh(umbrellaPoleGeo, poleMat);
      pole.position.set(ux, base + 1.2, uz);
      this.cityGroup.add(pole);
      const top = new THREE.Mesh(umbrellaTopGeo, umbrellaMats[i % umbrellaMats.length]);
      top.position.set(ux, base + 2.5, uz);
      top.castShadow = true;
      this.cityGroup.add(top);
      // lounger under it
      const lounge = new THREE.Mesh(loungerGeo, chairMat);
      lounge.position.set(ux + 1.6, base + 0.25, uz);
      this.cityGroup.add(lounge);
      const backrest = new THREE.Mesh(backGeo, chairMat);
      backrest.position.set(ux + 2.3, base + 0.45, uz);
      backrest.rotation.z = -0.5;
      this.cityGroup.add(backrest);
    }

    // Beach huts
    const hutBody = new THREE.BoxGeometry(4.2, 2.6, 3.6);
    const hutRoofGeo = new THREE.ConeGeometry(3.2, 2, 4);
    for (const [hx, hz] of [[b1.x - 14, b1.z - 14], [b2.x + 14, b2.z - 14]]) {
      const hut = new THREE.Mesh(hutBody, hutMat);
      hut.position.set(hx, base + 1.3, hz);
      hut.castShadow = true;
      this.cityGroup.add(hut);
      const hutRoof = new THREE.Mesh(hutRoofGeo, roofMat);
      hutRoof.position.set(hx, base + 3.6, hz);
      hutRoof.rotation.y = Math.PI * 0.25;
      hutRoof.castShadow = true;
      this.cityGroup.add(hutRoof);
      this.colliders.push({ minX: hx - 2.1, maxX: hx + 2.1, minZ: hz - 1.8, maxZ: hz + 1.8, height: 3.6 });
    }

    // Lifeguard tower at the north edge of b2
    const tx = b2.x, tz = b2.z + 15;
    const legGeo = new THREE.BoxGeometry(0.18, 2.4, 0.18);
    for (const [lx, lz] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) {
      const leg = new THREE.Mesh(legGeo, steelMat);
      leg.position.set(tx + lx, base + 1.2, tz + lz);
      this.cityGroup.add(leg);
    }
    const platform = new THREE.Mesh(new THREE.BoxGeometry(3, 0.24, 3), woodMat);
    platform.position.set(tx, base + 2.4, tz);
    platform.castShadow = true;
    this.cityGroup.add(platform);
    const towerRoof = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.2, 4), roofMat);
    towerRoof.position.set(tx, base + 4.6, tz);
    towerRoof.castShadow = true;
    this.cityGroup.add(towerRoof);
    // roof posts + ladder
    const postGeoS = new THREE.CylinderGeometry(0.1, 0.1, 1.9, 6);
    for (const [lx, lz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) {
      const post = new THREE.Mesh(postGeoS, steelMat);
      post.position.set(tx + lx, base + 3.5, tz + lz);
      this.cityGroup.add(post);
    }
    const railGeo = new THREE.BoxGeometry(0.08, 1.8, 0.08);
    const lr1 = new THREE.Mesh(railGeo, steelMat); lr1.position.set(tx + 1.5, base + 3.3, tz); this.cityGroup.add(lr1);
    const lr2 = new THREE.Mesh(railGeo, steelMat); lr2.position.set(tx + 1.5, base + 3.3 + 1.5, tz); this.cityGroup.add(lr2);
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.8), steelMat);
    railTop.position.set(tx + 1.5, base + 3.3 + 1.5, tz);
    this.cityGroup.add(railTop);
    this.colliders.push({ minX: tx - 1.6, maxX: tx + 1.6, minZ: tz - 1.6, maxZ: tz + 1.6, height: 4.6 });

    // Cooler boxes
    const coolerGeo = new THREE.BoxGeometry(1.4, 0.8, 0.8);
    for (const [px, pz] of [[b1.x + 12, b1.z + 12], [b2.x - 12, b2.z - 12]]) {
      const cooler = new THREE.Mesh(coolerGeo, steelMat);
      cooler.position.set(px, base + 0.4, pz);
      this.cityGroup.add(cooler);
    }
  }

  // Rooftop World layer: small rooftop parks on tall buildings. No colliders added
  // (Step-84 _surfaceHeightAt makes the roof drivable); skips roofs with helipads.
  // Multi-level parking garage (standalone elevatedSurface levels + ramps).
  // Levels >=6 m so `_surfaceHeightAt` (|curY-y|<=5 snap) never lifts a street car
  // underneath. No deck colliders; `_clampToElevated` keeps cars on decks.
  _buildParkingGarage() {
    if (!this.scene || typeof THREE === 'undefined') return;
    const halfSpan = WORLD_CFG.halfSpan || 587;
    const X = halfSpan + 150, Z = 0;      // clear ground outside the ring road
    const L1 = 6, L2 = 12, W = 16;        // level heights + deck size
    const rampLen = 8;

    const g = new THREE.Group();
    g.position.set(X, 0, Z);
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8, metalness: 0.25 });
    const rampMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.75 });
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8, metalness: 0.4 });
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.6, metalness: 0.5 });

    if (!Array.isArray(this.elevatedSurfaces)) this.elevatedSurfaces = [];
    const E = this.elevatedSurfaces;

    // entry ramp (world-space segment)
    E.push({ ax: X - rampLen, az: Z, bx: X, bz: Z, y0: 0, y1: L1, width: W, axis: 'x' });
    // level 1 deck
    E.push({ ax: X, az: Z - W / 2, bx: X + W, bz: Z + W / 2, y0: L1, y1: L1, width: W, axis: 'x' });
    // ramp up from level1 to level2
    E.push({ ax: X + W, az: Z, bx: X + W + rampLen, bz: Z, y0: L1, y1: L2, width: W, axis: 'x' });
    // level 2 deck
    E.push({ ax: X + W + rampLen, az: Z - W / 2, bx: X + W + rampLen + W, bz: Z + W / 2, y0: L2, y1: L2, width: W, axis: 'x' });
    // exit ramp from level2
    E.push({ ax: X + W + rampLen + W, az: Z, bx: X + W + rampLen + W + rampLen, bz: Z, y0: L2, y1: L1, width: W, axis: 'x' });

    // geometry (local to group at X,Z,0)
    const box = (w, h, d, mat, lx, ly, lz, shadow = true) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(lx, ly, lz); m.castShadow = shadow; m.receiveShadow = true; g.add(m); return m; };

    // flat decks
    box(W, 0.4, W, deckMat, W * 0.5, L1 - 0.2, 0);
    box(W, 0.4, W, deckMat, W + rampLen + W * 0.5, L2 - 0.2, 0);
    // ramps (tilted boxes approximating slope; physics from elevatedSurface)
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(rampLen + 1, 0.4, W), rampMat); r1.position.set(-rampLen * 0.5 + 0.5, L1 * 0.5 - 0.2, 0); r1.rotation.z = Math.atan2(L1, rampLen); g.add(r1);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(rampLen + 1, 0.4, W), rampMat); r2.position.set(W + rampLen * 0.5 - 0.5, (L1 + L2) * 0.5 - 0.2, 0); r2.rotation.z = Math.atan2(L2 - L1, rampLen); g.add(r2);
    const r3 = new THREE.Mesh(new THREE.BoxGeometry(rampLen + 1, 0.4, W), rampMat); r3.position.set(W + rampLen + W + rampLen * 0.5 - 0.5, L1 + L2 * 0.5 - 0.2, 0); r3.rotation.z = -Math.atan2(L2 - L1, rampLen); g.add(r3);
    // pillars under decks
    const pillarGeo = new THREE.BoxGeometry(1, 1, 1);
    for (const [pw, px, py, plen] of [[1, 2, L1 * 0.5, L1], [1, W - 2, L1 * 0.5, L1], [1, W + rampLen + 2, L2 * 0.5, L2], [1, W + rampLen + W - 2, L2 * 0.5, L2]]) {
      for (const pz of [-W / 2 + 1.5, W / 2 - 1.5]) { const p = new THREE.Mesh(pillarGeo, pillarMat); p.scale.set(1, plen, 1); p.position.set(px, py, pz); g.add(p); }
    }
    // parking lines on level1
    for (let i = 1; i < 4; i++) { const ln = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.02, W - 2), lineMat); ln.position.set(W * 0.5, L1 + 0.02, -W / 2 + i * (W / 4)); g.add(ln); }
    // low rails on deck edges (visual; no collider so driving on/off stays smooth)
    box(W, 0.4, 0.2, railMat, W * 0.5, L1 + 0.2, W / 2 - 0.1, false);
    box(W, 0.4, 0.2, railMat, W + rampLen + W * 0.5, L2 + 0.2, W / 2 - 0.1, false);

    // pillar colliders only (decks use elevatedSurface)
    const pc = [[2, -W / 2 + 1.5], [W - 2, -W / 2 + 1.5], [2, W / 2 - 1.5], [W - 2, W / 2 - 1.5], [W + rampLen + 2, -W / 2 + 1.5], [W + rampLen + W - 2, -W / 2 + 1.5], [W + rampLen + 2, W / 2 - 1.5], [W + rampLen + W - 2, W / 2 - 1.5]];
    for (const [px, pz] of pc) this.colliders.push({ minX: X + px - 0.5, maxX: X + px + 0.5, minZ: Z + pz - 0.5, maxZ: Z + pz + 0.5, height: L2 });

    this.scene.add(g);
  }

  // Underground subway: street-under `elevatedSurface` track + ramps down/up.
  // Relies on Step-89 underground `_surfaceHeightAt`. No track colliders
  // (runs under a clear street); `_clampToElevated` isn't active underground.
  _buildSubway() {
    if (!this.scene || typeof THREE === 'undefined') return;
    const streets = Array.isArray(this.streetCoords) ? this.streetCoords : [];
    if (!streets.length) return;
    // pick a clear inner street (avoid flyover corridors at x=0 / z=0 / ring)
    const S = streets.find((s) => Math.abs(s) > 60 && Math.abs(s) < 540) || streets[1] || 58;
    const DEPTH = -4, RL = 8, TL = 60, W = 4;
    // pick a clear mid-span z
    const z0 = streets[Math.floor(streets.length * 0.5)] + (WORLD_CFG.blockSize + WORLD_CFG.roadWidth) * 0.5 || 60;

    if (!Array.isArray(this.elevatedSurfaces)) this.elevatedSurfaces = [];
    const E = this.elevatedSurfaces;
    E.push({ ax: S, az: z0, bx: S, bz: z0 + RL, y0: 0, y1: DEPTH, width: W, axis: 'z' });              // down ramp
    E.push({ ax: S, az: z0 + RL, bx: S, bz: z0 + RL + TL, y0: DEPTH, y1: DEPTH, width: W, axis: 'z' }); // track
    E.push({ ax: S, az: z0 + RL + TL, bx: S, bz: z0 + RL + TL + RL, y0: DEPTH, y1: 0, width: W, axis: 'z' }); // up ramp

    const trackMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7, metalness: 0.4 });
    const railMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8 });
    const rampMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.75, metalness: 0.3 });
    const platMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    const g = new THREE.Group();
    // underground track
    const track = new THREE.Mesh(new THREE.BoxGeometry(W, 0.3, TL), trackMat); track.position.set(S, DEPTH - 0.15, z0 + RL + TL * 0.5); g.add(track);
    // running rails
    for (const s of [-1, 1]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.1, TL), railMat); rail.position.set(S + s * (W * 0.3), DEPTH + 0.06, z0 + RL + TL * 0.5); g.add(rail); }
    // ramps
    const rd = new THREE.Mesh(new THREE.BoxGeometry(W, 0.3, RL + 1), rampMat); rd.position.set(S, DEPTH * 0.5 - 0.15, z0 + RL * 0.5); rd.rotation.x = Math.atan2(-DEPTH, RL); g.add(rd);
    const ru = new THREE.Mesh(new THREE.BoxGeometry(W, 0.3, RL + 1), rampMat); ru.position.set(S, DEPTH * 0.5 - 0.15, z0 + RL + TL + RL * 0.5); ru.rotation.x = Math.atan2(DEPTH, RL); g.add(ru);
    // station platform at the middle of the track
    const plat = new THREE.Mesh(new THREE.BoxGeometry(W + 3, 0.3, 12), platMat); plat.position.set(S + W * 0.5 + 1.5, DEPTH + 0.05, z0 + RL + TL * 0.5); g.add(plat);
    this.scene.add(g);
  }

  // Outside-city coastal beach + ocean (Gangstar-style South Bay). No water collider.
  _buildCoastalBeach() {
    if (!this.scene || typeof THREE === 'undefined') return;
    const halfSpan = WORLD_CFG.halfSpan || 587;
    const roadW = WORLD_CFG.roadWidth || 14;
    const X = 0, Z = halfSpan + 150;          // north of city, across the ring road
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.92 });
    const wetSandMat = new THREE.MeshStandardMaterial({ color: 0xe8d28a, roughness: 0.55, metalness: 0.1 });
    const shoreFoamMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.4 });
    const palmMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
    const frondMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 });
    const oceanMat = new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.2, metalness: 0.3, transparent: true, opacity: 0.88 });
    const deepOceanMat = new THREE.MeshStandardMaterial({ color: 0x075985, roughness: 0.25, metalness: 0.3, transparent: true, opacity: 0.92 });
    const boardwalkMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.85 });
    const umbrellaMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.8 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
    const dockMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });

    const g = new THREE.Group(); g.position.set(X, 0, Z);
    // sand shore (wide): dry sand + wet-sand shoreline + foam + ocean
    const sand = new THREE.Mesh(new THREE.BoxGeometry(320, 0.2, 60), sandMat); sand.position.set(0, 0.05, -12); sand.receiveShadow = true; g.add(sand);
    const wet = new THREE.Mesh(new THREE.BoxGeometry(320, 0.18, 12), wetSandMat); wet.position.set(0, 0.03, 20); wet.receiveShadow = true; g.add(wet);
    const foam = new THREE.Mesh(new THREE.BoxGeometry(320, 0.02, 2.2), shoreFoamMat); foam.position.set(0, 0.04, 26.5); g.add(foam);
    const shore = new THREE.Mesh(new THREE.BoxGeometry(400, 0.1, 24), oceanMat); shore.position.set(0, -0.04, 30); g.add(shore);
    const ocean = new THREE.Mesh(new THREE.BoxGeometry(400, 0.1, 220), deepOceanMat); ocean.position.set(0, -0.06, 142); g.add(ocean);
    if (this.waterAreas) this.waterAreas.push({ x: X, z: Z + 60, halfW: 200, halfD: 160 });
    // boardwalk between sand + city edge
    const walk = new THREE.Mesh(new THREE.BoxGeometry(320, 0.15, 3), boardwalkMat); walk.position.set(0, 0.12, -46); g.add(walk);
    // umbrellas
    for (let i = -3; i <= 3; i++) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 6), poleMat); pole.position.set(i * 30, 1.2, -10); g.add(pole);
      const top = new THREE.Mesh(new THREE.ConeGeometry(1.9, 0.9, 8), umbrellaMat); top.position.set(i * 30, 2.5, -10); g.add(top);
    }
    // palm trees along shore
    for (let i = -3; i <= 3; i++) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 5, 6), palmMat); trunk.position.set(i * 40 + 15, 2.5, 16); g.add(trunk);
      const frond = new THREE.Mesh(new THREE.ConeGeometry(2.0, 0.8, 5), frondMat); frond.position.set(i * 40 + 15, 5.1, 16); g.add(frond);
    }
    // boat dock extending into water
    const dock = new THREE.Mesh(new THREE.BoxGeometry(4, 0.25, 20), dockMat); dock.position.set(40, -0.1, 34); g.add(dock);
    // Gemini Phase 2: harbor crane + two simple boat hulls (build-time only, no colliders)
    const craneMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55, metalness: 0.45 });
    const hullMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.25 });
    const craneMast = new THREE.Mesh(new THREE.BoxGeometry(1.4, 9, 1.4), craneMat);
    craneMast.position.set(44, 4.4, 24);
    const craneBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 11, 8), craneMat);
    craneBoom.rotation.z = Math.PI * 0.32;
    craneBoom.position.set(41, 8.2, 24);
    const boatA = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 6.4), hullMat);
    boatA.position.set(33, -0.25, 36);
    const boatB = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, 7.2), hullMat);
    boatB.position.set(48, -0.25, 42);
    g.add(craneMast, craneBoom, boatA, boatB);
    if (this.extraPois) this.extraPois.push({ x: X + 40, z: Z + 34, letter: 'H', color: '#38bdf8' });
    // Gemini Phase 6: lighthouse + extra boats (build-time only, no colliders)
    const lhTower = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.8, 12, 10), craneMat);
    lhTower.position.set(52, 5.8, 22);
    const lhRoof = new THREE.Mesh(new THREE.ConeGeometry(2.1, 3.2, 10), craneMat);
    lhRoof.position.set(52, 13.4, 22);
    const boatC = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.95, 6.8), hullMat);
    boatC.position.set(22, -0.25, 48);
    const boatD = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.05, 7.5), hullMat);
    boatD.position.set(56, -0.25, 52);
    g.add(lhTower, lhRoof, boatC, boatD);
    if (this.extraPois) this.extraPois.push({ x: X + 20, z: Z + 46, letter: 'L', color: '#fbbf24' });
    // sand berms at edges
    this.scene.add(g);
    // access road connector to ring road
    const conn = new THREE.Mesh(new THREE.BoxGeometry(12, 0.12, halfSpan + 60 - halfSpan + 150 + 40), new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.92 }));
    conn.position.set(X, 0.05, halfSpan + 40); this.scene.add(conn);
    if (this.extraPois) this.extraPois.push({ x: X, z: Z, letter: 'B', color: '#fbbf24' });
  }

  _addPoi(x, z, letter, color) { if (!this.extraPois) this.extraPois = []; this.extraPois.push({ x, z, letter, color }); }

  // Part C: map markers for my city features
  _buildFeaturePois() {
    const hs = WORLD_CFG.halfSpan || 587;
    this._addPoi(-29, -29, 'K', '#4ade80');     // Central Park
    this._addPoi(29, -29, 'C', '#e2e8f0');      // Civic Center
    this._addPoi(-29, 29, 'X', '#f59e0b');      // Construction
    this._addPoi(-87, 29, 'N', '#a78bfa');      // Night Market
    this._addPoi(29, 377, 'B', '#fbbf24');      // Beach plaza
    this._addPoi(87, 377, 'B', '#fbbf24');      // Beach plaza
    this._addPoi(hs + 150, 0, 'P', '#38bdf8');  // Multi-level parking
    // subway station marker (recompute street like _buildSubway)
    const streets = Array.isArray(this.streetCoords) ? this.streetCoords : [];
    const S = streets.find((s) => Math.abs(s) > 60 && Math.abs(s) < 540) || streets[1] || 58;
    const z0 = (streets[Math.floor(streets.length * 0.5)] + ((WORLD_CFG.blockSize || 44) + (WORLD_CFG.roadWidth || 14)) * 0.5) || 60;
    this._addPoi(S, z0 + 8 + 30, 'U', '#94a3b8');   // subway station
  }

  _buildRooftopWorld() {
    if (!this.cityGroup || !Array.isArray(this.colliders)) return;
    const buildings = this.colliders.filter((c) =>
      c && typeof c.minX === 'number' && typeof c.maxX === 'number' &&
      typeof c.minZ === 'number' && typeof c.maxZ === 'number' &&
      typeof c.height === 'number' && c.height >= 12 && typeof c.minY !== 'number' &&
      (c.maxX - c.minX) >= 8 && (c.maxZ - c.minZ) >= 8);
    if (!buildings.length) return;

    const grassMat = new THREE.MeshStandardMaterial({ color: 0x3f9142, roughness: 0.92 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.88 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f8f3f, roughness: 0.82 });
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.72 });
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.7 });
    const potMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.8 });
    const flowerMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });

    const picks = [];
    const step = Math.max(1, Math.floor(buildings.length / 10));
    for (let i = 0; i < buildings.length && picks.length < 10; i += step) picks.push(buildings[i]);

    const helipads = Array.isArray(this.helipads) ? this.helipads : [];
    for (const b of picks) {
      const top = b.height;
      const cx = (b.minX + b.maxX) * 0.5, cz = (b.minZ + b.maxZ) * 0.5;
      const bw = b.maxX - b.minX, bd = b.maxZ - b.minZ;
      const w = Math.min(bw - 2, 12), d = Math.min(bd - 2, 12);
      if (w < 5 || d < 5) continue;
      // keep the roof centre clear for rooftop helipads
      if (helipads.some((h) => h && Math.hypot((h.x || 0) - cx, (h.z || 0) - cz) < Math.max(w, d) * 0.5 + 4)) continue;

      const g = new THREE.Group();
      g.position.set(cx, top, cz);
      // grass pad
      const pad = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), grassMat);
      pad.position.y = 0.06; pad.receiveShadow = true; g.add(pad);
      // low fence ring
      for (const [fx, fz, fw, fd] of [[0, -d * 0.5, w, 0.2], [0, d * 0.5, w, 0.2], [-w * 0.5, 0, 0.2, d], [w * 0.5, 0, 0.2, d]]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(fw, 0.5, fd), fenceMat);
        rail.position.set(fx, 0.25, fz); g.add(rail);
      }
      // trees
      for (const [tx, tz] of [[-w * 0.3, -d * 0.3], [w * 0.3, d * 0.3], [w * 0.28, -d * 0.28]]) {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.6, 6), trunkMat);
        trunk.position.set(tx, 0.8 + 0.12, tz); trunk.castShadow = true; g.add(trunk);
        const crown = new THREE.Mesh(new THREE.SphereGeometry(1.3, 8, 6), leafMat);
        crown.position.set(tx, 2.3 + 0.12, tz); crown.castShadow = true; g.add(crown);
      }
      // flower pots
      for (const [px, pz] of [[-w * 0.4, d * 0.4], [w * 0.4, -d * 0.4]]) {
        const pot = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.7), potMat); pot.position.set(px, 0.25 + 0.12, pz); g.add(pot);
        const flower = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.25, 0.5), flowerMat); flower.position.set(px, 0.6 + 0.12, pz); g.add(flower);
      }
      // bench
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.45, 0.6), benchMat);
      bench.position.set(0, 0.35 + 0.12, d * 0.32); g.add(bench);
      this.cityGroup.add(g);
    }
  }

  _buildSkybridges() {
    if (!this.cityGroup || !Array.isArray(this.colliders)) return;
    const buildings = this.colliders.filter((c) =>
      c && typeof c.minX === 'number' && typeof c.maxX === 'number' &&
      typeof c.minZ === 'number' && typeof c.maxZ === 'number' &&
      typeof c.height === 'number' && c.height >= 9.5 && typeof c.minY !== 'number' &&
      (c.maxX - c.minX) >= 6 && (c.maxZ - c.minZ) >= 6);
    if (buildings.length < 2) return;

    const streets = Array.isArray(this.streetCoords) ? this.streetCoords : [];
    const used = new Set();
    let placed = 0;
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.2, metalness: 0.35, transparent: true, opacity: 0.72 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.45, metalness: 0.6 });
    const unitGeo = new THREE.BoxGeometry(1, 1, 1);
    const DEPTH = 4.5;

    const tryVertical = (S) => {
      for (const A of buildings) {
        if (used.has(A)) continue;
        if (!(A.maxX <= S - 6.5 && A.maxX >= S - 42)) continue;
        for (const B of buildings) {
          if (B === A || used.has(B)) continue;
          if (!(B.minX >= S + 6.5 && B.minX <= S + 42)) continue;
          const ovLo = Math.max(A.minZ, B.minZ), ovHi = Math.min(A.maxZ, B.maxZ);
          if (ovHi - ovLo < 5) continue;
          const deckY = Math.min(A.height, B.height) - 1.5;
          if (deckY < 7.5) continue;
          const alongLo = A.maxX - 2, alongHi = B.minX + 2;
          const spanX = alongHi - alongLo;
          if (spanX < 6 || spanX > 46) continue;
          const zc = (ovLo + ovHi) * 0.5;
          const midX = (alongLo + alongHi) * 0.5;
          const group = new THREE.Group();
          const under = new THREE.Mesh(unitGeo, railMat);
          under.scale.set(spanX, 0.35, DEPTH);
          under.position.set(midX, deckY - 0.175, zc);
          const deck = new THREE.Mesh(unitGeo, deckMat);
          deck.scale.set(spanX, 0.5, DEPTH);
          deck.position.set(midX, deckY + 0.25, zc);
          const r1 = new THREE.Mesh(unitGeo, railMat);
          r1.scale.set(spanX, 0.9, 0.22);
          r1.position.set(midX, deckY + 0.95, zc - DEPTH * 0.5 + 0.11);
          const r2 = new THREE.Mesh(unitGeo, railMat);
          r2.scale.set(spanX, 0.9, 0.22);
          r2.position.set(midX, deckY + 0.95, zc + DEPTH * 0.5 - 0.11);
          group.add(under, deck, r1, r2);
          this.cityGroup.add(group);
          this.colliders.push({
            minX: alongLo, maxX: alongHi, minZ: zc - DEPTH * 0.5, maxZ: zc + DEPTH * 0.5,
            minY: deckY, maxY: deckY + 0.5, height: deckY + 0.5, skybridge: true
          });
          used.add(A); used.add(B);
          return true;
        }
      }
      return false;
    };

    const tryHorizontal = (S) => {
      for (const A of buildings) {
        if (used.has(A)) continue;
        if (!(A.maxZ <= S - 6.5 && A.maxZ >= S - 42)) continue;
        for (const B of buildings) {
          if (B === A || used.has(B)) continue;
          if (!(B.minZ >= S + 6.5 && B.minZ <= S + 42)) continue;
          const ovLo = Math.max(A.minX, B.minX), ovHi = Math.min(A.maxX, B.maxX);
          if (ovHi - ovLo < 5) continue;
          const deckY = Math.min(A.height, B.height) - 1.5;
          if (deckY < 7.5) continue;
          const alongLo = A.maxZ - 2, alongHi = B.minZ + 2;
          const spanZ = alongHi - alongLo;
          if (spanZ < 6 || spanZ > 46) continue;
          const xc = (ovLo + ovHi) * 0.5;
          const midZ = (alongLo + alongHi) * 0.5;
          const group = new THREE.Group();
          const under = new THREE.Mesh(unitGeo, railMat);
          under.scale.set(DEPTH, 0.35, spanZ);
          under.position.set(xc, deckY - 0.175, midZ);
          const deck = new THREE.Mesh(unitGeo, deckMat);
          deck.scale.set(DEPTH, 0.5, spanZ);
          deck.position.set(xc, deckY + 0.25, midZ);
          const r1 = new THREE.Mesh(unitGeo, railMat);
          r1.scale.set(0.22, 0.9, spanZ);
          r1.position.set(xc - DEPTH * 0.5 + 0.11, deckY + 0.95, midZ);
          const r2 = new THREE.Mesh(unitGeo, railMat);
          r2.scale.set(0.22, 0.9, spanZ);
          r2.position.set(xc + DEPTH * 0.5 - 0.11, deckY + 0.95, midZ);
          group.add(under, deck, r1, r2);
          this.cityGroup.add(group);
          this.colliders.push({
            minX: xc - DEPTH * 0.5, maxX: xc + DEPTH * 0.5, minZ: alongLo, maxZ: alongHi,
            minY: deckY, maxY: deckY + 0.5, height: deckY + 0.5, skybridge: true
          });
          used.add(A); used.add(B);
          return true;
        }
      }
      return false;
    };

    for (let si = 3; si < streets.length - 3 && placed < 6; si += 2) {
      const S = streets[si];
      const ok = (si % 4 === 3) ? tryVertical(S) : tryHorizontal(S);
      if (ok) placed++;
    }
  }

  _buildRooftopHelipads() {
    if (!this.cityGroup || !Array.isArray(this.blockCenters)) return;
    if (!Array.isArray(this.helipads)) this.helipads = [];
    if (this.helipads.length >= 6) return;
    const padMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false });
    const hMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const ringGeo = new THREE.RingGeometry(3.4, 4.1, 20);
    ringGeo.rotateX(-Math.PI * 0.5);
    const barGeo = new THREE.BoxGeometry(0.65, 0.08, 3.2);
    const step = Math.max(1, Math.floor(this.blockCenters.length / 7));
    let placed = 0;
    for (let idx = step; idx < this.blockCenters.length && placed < 6; idx += step) {
      const b = this.blockCenters[idx];
      if (!b) continue;
      if (this.helipads.some((h) => Math.hypot(h.x - b.x, h.z - b.z) < 12)) continue;
      let roofH = 18;
      for (const c of (this.colliders || [])) {
        if (!c || typeof c.minX !== 'number') continue;
        if (b.x >= c.minX && b.x <= c.maxX && b.z >= c.minZ && b.z <= c.maxZ && typeof c.height === 'number' && c.height >= 10) {
          roofH = c.height;
          break;
        }
      }
      const ring = new THREE.Mesh(ringGeo, padMat);
      ring.position.set(b.x, roofH + 0.08, b.z);
      ring.castShadow = false;
      const bar = new THREE.Mesh(barGeo, hMat);
      bar.position.set(b.x, roofH + 0.09, b.z);
      bar.castShadow = false;
      this.cityGroup.add(ring, bar);
      this.helipads.push({ x: b.x, z: b.z, y: roofH + 1.2 });
      placed++;
    }
  }

  _buildOpenFrontInteriors() {
    if (!this.cityGroup) return;
    const baseY = WORLD_CFG.sidewalkHeight || 0;
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.25 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.4 });
    const gunAccent = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    const safeAccent = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const anchors = [];
    if (this.gunStorePos) anchors.push({ x: this.gunStorePos.x + 12, z: this.gunStorePos.z, accent: gunAccent });
    anchors.push({ x: SAFEHOUSE.x + 10, z: SAFEHOUSE.z, accent: safeAccent });
    const bayW = 8.4, bayD = 8, bayH = 4, wallT = 0.45;
    for (const a of anchors) {
      const grp = new THREE.Group();
      grp.position.set(a.x, baseY, a.z);
      const back = new THREE.Mesh(new THREE.BoxGeometry(bayW, bayH, wallT), wallMat);
      back.position.set(0, bayH * 0.5, -bayD * 0.5);
      const left = new THREE.Mesh(new THREE.BoxGeometry(wallT, bayH, bayD), wallMat);
      left.position.set(-bayW * 0.5, bayH * 0.5, 0);
      const right = new THREE.Mesh(new THREE.BoxGeometry(wallT, bayH, bayD), wallMat);
      right.position.set(bayW * 0.5, bayH * 0.5, 0);
      const counter = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.05, 1), trimMat);
      counter.position.set(0, 0.55, -1.6);
      const rack = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.9, 0.18), a.accent);
      rack.position.set(0, 2.2, -bayD * 0.5 + 0.35);
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.2, 3.2), trimMat);
      bench.position.set(-bayW * 0.5 + 0.9, 0.6, 0.4);
      grp.add(back, left, right, counter, rack, bench);
      this.cityGroup.add(grp);
      if (Array.isArray(this.colliders)) {
        this.colliders.push(
          { minX: a.x - bayW * 0.5, maxX: a.x + bayW * 0.5, minZ: a.z - bayD * 0.5 - wallT, maxZ: a.z - bayD * 0.5 + wallT, height: bayH },
          { minX: a.x - bayW * 0.5 - wallT, maxX: a.x - bayW * 0.5 + wallT, minZ: a.z - bayD * 0.5, maxZ: a.z + bayD * 0.5, height: bayH },
          { minX: a.x + bayW * 0.5 - wallT, maxX: a.x + bayW * 0.5 + wallT, minZ: a.z - bayD * 0.5, maxZ: a.z + bayD * 0.5, height: bayH }
        );
      }
    }
  }

  _buildPeripheralHighway() {
    if (!this.cityGroup) return;
    const halfSpan = WORLD_CFG.halfSpan || 587;
    // Align the ring with the OUTERMOST street centerline (halfSpan - roadWidth/2
    // = 580). The old halfSpan - 20 = 567 ran straight through the outer block
    // row (blocks span 529..573), burying the road in 83 buildings.
    const ringOff = halfSpan - WORLD_CFG.roadWidth * 0.5;
    const roadLen = ringOff * 2 + 16;
    const roadW = 16;
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.08 });
    const tunnelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72, metalness: 0.25 });
    const stripMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const nsGeo = new THREE.BoxGeometry(roadW, 0.14, roadLen);
    const ewGeo = new THREE.BoxGeometry(roadLen, 0.14, roadW);
    const roads = [
      { geo: nsGeo, x: -ringOff, z: 0 }, { geo: nsGeo, x: ringOff, z: 0 },
      { geo: ewGeo, x: 0, z: -ringOff }, { geo: ewGeo, x: 0, z: ringOff }
    ];
    for (const r of roads) {
      const mesh = new THREE.Mesh(r.geo, roadMat);
      mesh.position.set(r.x, 0.05, r.z);
      this.cityGroup.add(mesh);
    }
    const tunZ = ringOff, tunLen = 84;
    const parts = [
      { geo: new THREE.BoxGeometry(tunLen, 6.2, 0.9), mat: tunnelMat, y: 3.1, z: tunZ - roadW * 0.5 - 0.35 },
      { geo: new THREE.BoxGeometry(tunLen, 6.2, 0.9), mat: tunnelMat, y: 3.1, z: tunZ + roadW * 0.5 + 0.35 },
      { geo: new THREE.BoxGeometry(tunLen, 3, roadW + 2.5), mat: tunnelMat, y: 7, z: tunZ },
      { geo: new THREE.BoxGeometry(tunLen - 4, 0.22, 0.28), mat: stripMat, y: 5.35, z: tunZ - roadW * 0.38 },
      { geo: new THREE.BoxGeometry(tunLen - 4, 0.22, 0.28), mat: stripMat, y: 5.35, z: tunZ + roadW * 0.38 }
    ];
    for (const p of parts) {
      const mesh = new THREE.Mesh(p.geo, p.mat);
      mesh.position.set(0, p.y, p.z);
      this.cityGroup.add(mesh);
    }
    if (Array.isArray(this.colliders)) {
      this.colliders.push({ minX: -tunLen * 0.5, maxX: tunLen * 0.5, minZ: tunZ - roadW * 0.5 - 1.2, maxZ: tunZ + roadW * 0.5 + 1.2, minY: 5.5, maxY: 8.5, height: 8.5 });
    }
  }

_buildGunStore() {
  if (!this.cityGroup || !Array.isArray(this.blockCenters) || typeof THREE === 'undefined') return;
  const idx = Math.min(this.blockCenters.length - 1, Math.floor(this.blockCenters.length * 0.62));
  const b = this.blockCenters[idx];
  if (!b) return;

  this.gunStorePos = { x: b.x, z: b.z };
  const grp = new THREE.Group();
  grp.position.set(b.x, WORLD_CFG.sidewalkHeight || 0, b.z);

  const shop = new THREE.Mesh(
    new THREE.BoxGeometry(10, 4.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.3 })
  );
  shop.position.y = 2.1;
  shop.castShadow = true;
  shop.receiveShadow = true;

  const neon = new THREE.Mesh(
    new THREE.BoxGeometry(6.2, 1.0, 0.25),
    new THREE.MeshBasicMaterial({ color: 0xf97316 })
  );
  neon.position.set(0, 4.5, 4.1);

  const marker = new THREE.Mesh(
    new THREE.RingGeometry(2.4, 3.1, 24),
    new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
  );
  marker.rotation.x = -Math.PI * 0.5;
  marker.position.set(0, 0.14, 6.2);

  grp.add(shop, neon, marker);
  this.cityGroup.add(grp);
  if (Array.isArray(this.colliders)) {
    this.colliders.push({ x: b.x, z: b.z, halfW: 5.1, halfD: 4.1, height: 4.3 });
  }
}

_buildGarage() {
  if (!this.cityGroup || !Array.isArray(this.blockCenters) || typeof THREE === 'undefined') return;
  const idx = Math.min(this.blockCenters.length - 1, Math.floor(this.blockCenters.length * 0.68));
  const b = this.blockCenters[idx];
  if (!b) return;

  this.garagePos = { x: b.x, z: b.z };
  const grp = new THREE.Group();
  grp.position.set(b.x, WORLD_CFG.sidewalkHeight || 0, b.z);

  const bay = new THREE.Mesh(
    new THREE.BoxGeometry(12, 4.4, 10),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.35 })
  );
  bay.position.y = 2.2;
  bay.castShadow = true;
  bay.receiveShadow = true;

  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(6.5, 1.0, 0.25),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  sign.position.set(0, 4.7, 5.1);

  const marker = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 3.3, 24),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
  );
  marker.rotation.x = -Math.PI * 0.5;
  marker.position.set(0, 0.14, 7.2);

  grp.add(bay, sign, marker);
  this.cityGroup.add(grp);
  if (Array.isArray(this.colliders)) {
    this.colliders.push({ x: b.x, z: b.z, halfW: 6.1, halfD: 5.1, height: 4.5 });
  }
}

  _buildCollectibles() {
    if (!this.scene || typeof THREE === 'undefined') return;
    this.collectibles = [];
    const mat = new THREE.MeshStandardMaterial({
      color: 0xfacc15, emissive: 0x854d0e, emissiveIntensity: 0.65,
      metalness: 0.45, roughness: 0.32
    });
    const geo = new THREE.BoxGeometry(0.9, 0.6, 0.52);
    const lockGeo = new THREE.BoxGeometry(0.16, 0.18, 0.08);
    const lockMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 });
    const blocks = Array.isArray(this.blockCenters) && this.blockCenters.length ? this.blockCenters : [{ x: 0, z: 0 }];
    for (let i = 0; i < 24; i++) {
      const b = blocks[(i * 17 + 5) % blocks.length];
      const g = new THREE.Group();
      const box = new THREE.Mesh(geo, mat);
      box.castShadow = true;
      const lock = new THREE.Mesh(lockGeo, lockMat);
      lock.position.set(0, 0, 0.3);
      g.add(box, lock);
      const sx = (i % 2 ? 1 : -1) * (WORLD_CFG.blockSize * 0.5 - 2.5);
      const sz = (i % 3 ? 1 : -1) * (WORLD_CFG.blockSize * 0.5 - 2.5);
      g.position.set(b.x + sx, 0.75, b.z + sz);
      this.scene.add(g);
      this.collectibles.push({ group: g, index: i, phase: i * 0.7, collected: false });
    }
  }

  setCollectedPackages(indices) {
    if (!Array.isArray(this.collectibles)) return;
    for (const c of this.collectibles) {
      if (!c) continue;
      const got = indices instanceof Set ? indices.has(c.index) : (Array.isArray(indices) && indices.includes(c.index));
      c.collected = Boolean(got);
      c.group.visible = !c.collected;
    }
  }

  updateCollectibles(dt, pos) {
    if (!Array.isArray(this.collectibles) || !pos) return;
    for (const c of this.collectibles) {
      if (!c || c.collected) continue;
      c.phase += dt * 2.2;
      c.group.rotation.y += dt * 1.4;
      c.group.position.y = 0.75 + Math.sin(c.phase) * 0.18;
      const d = Math.hypot(c.group.position.x - pos.x, c.group.position.z - pos.z);
      if (d < 3.6) {
        c.collected = true;
        c.group.visible = false;
        if (typeof this.onCollectible === 'function') this.onCollectible(c.index);
      }
    }
  }

  _buildDynamicBillboards() {
    if (!this.scene || typeof THREE === 'undefined') return;
    this.billboards = [];
    this._billboardMessages = ['MEOW CITY', 'FREE VEHICLES', 'TAXI - PRESS T', 'PIZZA HOT', 'NIGHT DRIVE', 'SHOP OPEN'];
    const streets = Array.isArray(this.streetCoords) && this.streetCoords.length ? this.streetCoords : [0];
    for (let i = 0; i < 8; i++) {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');
      const tex = new THREE.CanvasTexture(canvas);
      const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.2), mat);
      const s = streets[(i * 3 + 2) % streets.length];
      const along = s + 26 + (i % 2) * 30;
      const side = i % 2 ? -1 : 1;
      mesh.position.set(along, 6 + (i % 3) * 2.4, s + side * (WORLD_CFG.roadWidth * 0.5 + 2));
      mesh.rotation.y = i % 2 ? Math.PI : 0;
      this.scene.add(mesh);
      const b = { ctx, tex, mesh, idx: i % this._billboardMessages.length, t: i * 0.4 };
      this._drawBillboard(b);
      this.billboards.push(b);
    }
  }

  _drawBillboard(b) {
    const msg = this._billboardMessages[b.idx % this._billboardMessages.length];
    b.ctx.fillStyle = '#0b1220';
    b.ctx.fillRect(0, 0, 512, 128);
    b.ctx.strokeStyle = '#22d3ee';
    b.ctx.lineWidth = 8;
    b.ctx.strokeRect(4, 4, 504, 120);
    b.ctx.fillStyle = '#f8fafc';
    b.ctx.font = '900 52px sans-serif';
    b.ctx.textAlign = 'center';
    b.ctx.textBaseline = 'middle';
    b.ctx.fillText(msg, 256, 68);
    b.tex.needsUpdate = true;
  }

  _updateBillboards(dt) {
    if (!Array.isArray(this.billboards)) return;
    for (const b of this.billboards) {
      b.t += dt;
      if (b.t < 3) continue;
      b.t = 0;
      b.idx = (b.idx + 1) % this._billboardMessages.length;
      this._drawBillboard(b);
    }
  }

_buildStreetFurniture() {
    if (!this.cityGroup || typeof THREE === 'undefined') return;

    const benchMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.78 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.75 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    const binMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.7 });
    const planterMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.85 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f6f3e, roughness: 0.8 });
    const cactusMat = new THREE.MeshStandardMaterial({ color: 0x3f8c46, roughness: 0.75 });
    const cargoMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.72, metalness: 0.35 });

    const benchGeo = new THREE.BoxGeometry(1.8, 0.5, 0.6);
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.11, 4.4, 8);
    const bulbGeo = new THREE.SphereGeometry(0.2, 8, 8);
    const binGeo = new THREE.CylinderGeometry(0.32, 0.28, 0.82, 8);
    const planterGeo = new THREE.BoxGeometry(1.2, 0.55, 1.2);
    const shrubGeo = new THREE.SphereGeometry(0.62, 8, 8);
    const cactusGeo = new THREE.CylinderGeometry(0.24, 0.28, 2.2, 8);
    const cargoGeo = new THREE.BoxGeometry(6.0, 2.6, 2.4);

    let count = 0;
    const maxItems = 300;
    const centers = Array.isArray(this.blockCenters) ? this.blockCenters : [];

    for (let i = 0; i < centers.length && count < maxItems; i += 2) {
      const b = centers[i];
      if (!b) continue;

      const bench = new THREE.Mesh(benchGeo, benchMat);
      bench.position.set(b.x - 5.5, 0.28, b.z + 9.5);
      const pole = new THREE.Mesh(poleGeo, metalMat);
      pole.position.set(b.x + 6.5, 2.2, b.z + 9.5);
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(b.x + 6.5, 4.4, b.z + 9.5);
      const bin = new THREE.Mesh(binGeo, binMat);
      bin.position.set(b.x + 4.8, 0.44, b.z + 9.5);
      this.cityGroup.add(bench, pole, bulb, bin);
      count += 4;

      if (i % 6 === 0 && count < maxItems) {
        const planter = new THREE.Mesh(planterGeo, planterMat);
        planter.position.set(b.x - 8.5, 0.3, b.z - 6.5);
        const shrub = new THREE.Mesh(shrubGeo, leafMat);
        shrub.position.set(b.x - 8.5, 0.9, b.z - 6.5);
        this.cityGroup.add(planter, shrub);
        count += 2;
      }

      if (i % 10 === 0 && count < maxItems) {
        const cactus = new THREE.Mesh(cactusGeo, cactusMat);
        cactus.position.set(b.x + 8.5, 1.15, b.z - 7.5);
        this.cityGroup.add(cactus);
        count += 1;
      }

      if (i % 12 === 0 && count < maxItems) {
        const container = new THREE.Mesh(cargoGeo, cargoMat);
        container.position.set(b.x, 1.35, b.z - 9.2);
        container.rotation.y = (i % 24 === 0) ? 0 : Math.PI * 0.5;
        this.cityGroup.add(container);
        count += 1;
      }
    }

    // Bus stops: shelter on the sidewalk, stop point in the adjacent traffic lane.
    const shelterMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.6, metalness: 0.25 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.4 });
    const signGeo = new THREE.BoxGeometry(0.7, 0.9, 0.1);
    const roofGeo = new THREE.BoxGeometry(3.4, 0.16, 1.5);
    const poleGeo2 = new THREE.CylinderGeometry(0.07, 0.07, 2.6, 8);
    for (let si = 1; si < this.streetCoords.length - 1; si += 3) {
      const sx = this.streetCoords[si];
      const laneZ = sx + WORLD_CFG.laneOffset;
      const shelterZ = sx + WORLD_CFG.roadWidth * 0.5 + WORLD_CFG.sidewalkWidth * 0.6;
      const stopX = sx + 20;
      const roof = new THREE.Mesh(roofGeo, roofMat);
      roof.position.set(stopX, 2.7, shelterZ);
      const poleA = new THREE.Mesh(poleGeo2, metalMat);
      poleA.position.set(stopX - 1.5, 1.35, shelterZ);
      const poleB = new THREE.Mesh(poleGeo2, metalMat);
      poleB.position.set(stopX + 1.5, 1.35, shelterZ);
      const sign = new THREE.Mesh(signGeo, shelterMat);
      sign.position.set(stopX - 1.5, 3.4, shelterZ);
      this.cityGroup.add(roof, poleA, poleB, sign);
      this.busStops.push({ x: stopX, z: laneZ, shelterX: stopX, shelterZ, axis: 'x' });
    }
  }

  _clearRoadColliders() {
    const half = (WORLD_CFG.roadWidth || 14) * 0.5 + 0.5;
    const streets = Array.isArray(this.streetCoords) ? this.streetCoords : [];
    this.colliders = this.colliders.filter((c) => {
      // Elevated spans (tunnel roofs, skybridges) legitimately cross street
      // lines - the road passes underneath them. Only street-level boxes are
      // walls that would block a lane, so those alone get cleared here.
      if (typeof c.minY === 'number' && c.minY > 0.5) return true;
      for (const s of streets) {
        if (c.minX < s + half && c.maxX > s - half) return false;
        if (c.minZ < s + half && c.maxZ > s - half) return false;
      }
      return true;
    });
  }

  _buildSkyline() {
    const skylineMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.85,
      metalness: 0.2
    });

    const innerEdge = (WORLD_CFG.halfSpan || 300) + 60;

    for (let i = 0; i < WORLD_CFG.skylineCount; i++) {
      const w = randRange(14, 28);
      const d = randRange(14, 28);
      const h = randRange(24, 82);
      const along = randRange(-innerEdge, innerEdge);
      const out = innerEdge + randRange(0, 70);
      const side = i % 4;
      const sx = side === 0 ? along : side === 1 ? out : side === 2 ? -along : -out;
      const sz = side === 0 ? -out : side === 1 ? along : side === 2 ? out : -along;

      const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), skylineMat);
      tower.position.set(sx, h * 0.5 - 2, sz);
      tower.rotation.y = randRange(-0.25, 0.25);
      this.cityGroup.add(tower);
    }
  }

  _createIntersectionTrafficLight(ix, iz) {
    const postMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.5 });
    const housingMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });
    const nsMat = new THREE.MeshBasicMaterial({ color: COLORS.trafficGreen });
    const ewMat = new THREE.MeshBasicMaterial({ color: COLORS.trafficRed });

    const offset = WORLD_CFG.roadWidth * 0.5 + 0.8;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 5.4, 8), postMat);
    post.position.set(ix + offset, 2.7, iz - offset);
    this.cityGroup.add(post);

    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.35, 0.55), housingMat);
    housing.position.set(ix + offset, 5.2, iz - offset);
    this.cityGroup.add(housing);

    const nsLight = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), nsMat);
    nsLight.position.set(ix + offset, 5.45, iz - offset + 0.3);
    this.cityGroup.add(nsLight);

    const ewLight = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), ewMat);
    ewLight.position.set(ix + offset + 0.3, 5.05, iz - offset);
    this.cityGroup.add(ewLight);

    this.trafficLights.push({
      x: ix,
      z: iz,
      nsMat,
      ewMat,
      nsState: 'green',
      ewState: 'red'
    });
  }

  _applyTrafficDetailUpgrade(group, colorHex = 0x64748b, w = 1.9, h = 1.4, l = 4.2, wheelR = 0.36) {
    if (!group || !Array.isArray(group.children) || group.children.length >= 14 || !VEHICLE_SHARED) return;
    const hexNum = typeof colorHex === 'number' ? colorHex : parseInt(String(colorHex || '64748b').replace('#', ''), 16);
    const safeColor = Number.isFinite(hexNum) ? hexNum : 0x64748b;
    const bodyMat = new THREE.MeshStandardMaterial({ color: safeColor, roughness: 0.32, metalness: 0.35 });
    const baseH = Math.max(0.28, wheelR * 0.82);
    const beltY = baseH + h * 0.42;
    let added = 0;
    const tryAdd = (mesh) => {
      if (!mesh || added >= 5 || group.children.length >= 14) return;
      mesh.userData = mesh.userData || {};
      mesh.userData.trafficDetail = true;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      group.add(mesh);
      added++;
    };

    const cabin = new THREE.Mesh(VEHICLE_SHARED.lamp, VEHICLE_SHARED.glassMat);
    cabin.scale.set(w * 0.8, h * 0.32, l * 0.42);
    cabin.position.set(0, beltY + h * 0.18, -l * 0.03);
    tryAdd(cabin);

    const grille = new THREE.Mesh(VEHICLE_SHARED.grille, VEHICLE_SHARED.rubberMat);
    grille.scale.set(w * 0.5, h * 0.18, 0.08);
    grille.position.set(0, baseH + h * 0.22, -l * 0.502);
    tryAdd(grille);

    const mirrorPair = new THREE.Mesh(VEHICLE_SHARED.mirror, bodyMat);
    mirrorPair.scale.set(w * 1.08, 0.1, 0.14);
    mirrorPair.position.set(0, beltY + h * 0.06, -l * 0.16);
    tryAdd(mirrorPair);

    const headBar = new THREE.Mesh(VEHICLE_SHARED.lamp, VEHICLE_SHARED.headLensMat);
    headBar.scale.set(w * 0.76, h * 0.1, 0.07);
    headBar.position.set(0, baseH + h * 0.27, -l * 0.504);
    tryAdd(headBar);

    const tailBar = new THREE.Mesh(VEHICLE_SHARED.lamp, VEHICLE_SHARED.tailLensMat);
    tailBar.scale.set(w * 0.78, h * 0.1, 0.07);
    tailBar.position.set(0, baseH + h * 0.29, l * 0.504);
    tryAdd(tailBar);
  }

  _applyTrafficLOD(agent, dist = 0, lowQuality = false) {
    const grp = agent && (agent.group || agent.mesh);
    if (!grp || !Array.isArray(grp.children)) return;
    const showDetails = !lowQuality && dist < 75;
    for (const child of grp.children) {
      if (child && child.userData && child.userData.trafficDetail) child.visible = showDetails;
    }
  }

  _createVehicleMesh(typeKey, colorHex) {
    const spec = (VEHICLE_TYPES && VEHICLE_TYPES[typeKey]) ||
      TRAFFIC_CFG.types[typeKey] || TRAFFIC_CFG.types.sedan;
    const w = spec.w || spec.width || 2.0;
    const h = spec.h || spec.height || 1.25;
    const l = spec.l || spec.length || 4.1;
    const col = colorHex ?? (spec.colors && spec.colors[0]) ?? 0x3b82f6;

    const group = new THREE.Group();
    const wheels = [];
    const bodyMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.3, metalness: 0.35 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.7 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
    const hazardMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

if (typeKey.includes('bike') || typeKey.endsWith('_bike')) {
      const wheelR = Math.max(0.32, spec.w * 0.45);
      const isScooter = /(activa|jupiter|access|ntorq)/.test(typeKey);
      const isSports  = /(pulsar|r15|mt15|duke|rtr|zx10r|ns200|220f)/.test(typeKey);
      const isCruiser = /(classic|bullet|jawa)/.test(typeKey);
      const isAdv     = /(himalayan|xpulse)/.test(typeKey);

      // ---- shared materials (per call) ----
      const mBody   = new THREE.MeshStandardMaterial({ color: col, roughness: 0.32, metalness: 0.45 });
      const mBlack  = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.72 });
      const mGlass  = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.75, transparent: true, opacity: 0.65 });
      const mHead   = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
      const mRider  = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65 });
      const mChrome = new THREE.MeshStandardMaterial({ color: 0xcfd4da, metalness: 0.9, roughness: 0.25 });
      const mTire   = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.95 });
      const mRim    = new THREE.MeshStandardMaterial({ color: 0x9a9fa6, metalness: 0.85, roughness: 0.35 });
      const mDisc   = new THREE.MeshStandardMaterial({ color: 0x6f757c, metalness: 0.7, roughness: 0.45 });

      const wheelZf =  spec.l * 0.34;
      const wheelZr = -spec.l * 0.34;

      // ---- wheels (shared helper) ----
      const makeWheel = (zPos, radius, isKnobby) => {
        const g = new THREE.Group();
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.16, 14), mTire);
        tire.rotation.z = Math.PI / 2;
        g.add(tire);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, 0.17, 12), mRim);
        rim.rotation.z = Math.PI / 2;
        g.add(rim);
        if (isKnobby) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.95, 0.02, 6, 14), mTire);
          ring.rotation.y = Math.PI / 2;
          g.add(ring);
        }
        if (!isScooter && !isKnobby) {
          const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.42, radius * 0.42, 0.02, 10), mDisc);
          disc.rotation.z = Math.PI / 2;
          disc.position.x = 0.1;
          g.add(disc);
        }
        g.position.set(0, radius, zPos);
        return g;
      };
      const frontWheel = makeWheel(wheelZf, wheelR, isAdv);
      const rearWheel  = makeWheel(wheelZr, wheelR, isAdv);

      // ---- family-specific body ----
      if (isScooter) {
        // flat floorboard
        const floor = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.85, 0.08, spec.l * 0.42), mBlack);
        floor.position.set(0, wheelR * 0.7, 0.06);
        group.add(floor);
        // front apron / leg shield
        const apron = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.9, spec.h * 0.85, 0.1), mBody);
        apron.position.set(0, wheelR + spec.h * 0.55, spec.l * 0.30);
        apron.rotation.x = -0.15;
        group.add(apron);
        // compact underseat body
        const body = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.95, spec.h * 0.5, spec.l * 0.55), mBody);
        body.position.set(0, wheelR + spec.h * 0.32, -spec.l * 0.05);
        group.add(body);
        // front mudguard
        const fmg = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.32, 0.06, spec.l * 0.22), mBody);
        fmg.position.set(0, wheelR + 0.32, wheelZf + 0.02);
        group.add(fmg);
        // headlight pod
        const pod = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), mHead);
        pod.scale.set(1, 1.1, 1.2);
        pod.position.set(0, wheelR + spec.h * 0.9, spec.l * 0.36);
        group.add(pod);
        // grab rail
        const rail = new THREE.Mesh(new THREE.TorusGeometry(spec.w * 0.35, 0.025, 6, 12, Math.PI), mChrome);
        rail.rotation.y = Math.PI / 2;
        rail.position.set(0, wheelR + spec.h * 0.66, -spec.l * 0.30);
        group.add(rail);
        // mirrors
        const mGeo = new THREE.SphereGeometry(0.05, 8, 6);
        const mL = new THREE.Mesh(mGeo, mBlack); mL.position.set(-spec.w * 0.38, wheelR + spec.h * 1.0, spec.l * 0.32); group.add(mL);
        const mR = new THREE.Mesh(mGeo, mBlack); mR.position.set( spec.w * 0.38, wheelR + spec.h * 1.0, spec.l * 0.32); group.add(mR);
        // seat
        const seat = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.72, spec.h * 0.16, spec.l * 0.4), mBlack);
        seat.position.set(0, wheelR + spec.h * 0.6, -spec.l * 0.1);
        group.add(seat);
        // bars
        const bars = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 1.0, 0.05, 0.05), mBlack);
        bars.position.set(0, wheelR + spec.h * 0.88, spec.l * 0.3);
        group.add(bars);
      } else if (isCruiser) {
        // teardrop tank
        const tank = new THREE.Mesh(new THREE.SphereGeometry(spec.w * 0.42, 12, 10), mBody);
        tank.scale.set(1, 0.7, 1.35);
        tank.position.set(0, wheelR + spec.h * 0.58, spec.l * 0.10);
        group.add(tank);
        // engine block
        const engine = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.55, spec.h * 0.35, spec.l * 0.28), mChrome);
        engine.position.set(0, wheelR + spec.h * 0.25, 0);
        group.add(engine);
        // wide sprung seat
        const seat = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.82, spec.h * 0.14, spec.l * 0.36), mBlack);
        seat.position.set(0, wheelR + spec.h * 0.55, -spec.l * 0.16);
        group.add(seat);
        // exhaust silencer
        const sil = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, spec.l * 0.4, 10), mChrome);
        sil.rotation.x = Math.PI / 2;
        sil.position.set(spec.w * 0.4, wheelR + 0.12, -spec.l * 0.12);
        group.add(sil);
        // headlight nacelle
        const nac = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.2, 12), mChrome);
        nac.rotation.x = Math.PI / 2;
        nac.position.set(0, wheelR + spec.h * 0.78, spec.l * 0.36);
        group.add(nac);
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 12), mHead);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(0, wheelR + spec.h * 0.78, spec.l * 0.46);
        group.add(lens);
        // wide handlebar
        const bars = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, spec.w * 1.25, 8), mChrome);
        bars.rotation.z = Math.PI / 2;
        bars.position.set(0, wheelR + spec.h * 0.86, spec.l * 0.30);
        group.add(bars);
        // fork gaiters
        const gaiterGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8);
        const gl = new THREE.Mesh(gaiterGeo, mBlack); gl.position.set(-0.15, wheelR + spec.h * 0.4, wheelZf); group.add(gl);
        const gr = new THREE.Mesh(gaiterGeo, mBlack); gr.position.set( 0.15, wheelR + spec.h * 0.4, wheelZf); group.add(gr);
        // rear shocks
        const shockGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.32, 8);
        const sl = new THREE.Mesh(shockGeo, mChrome); sl.position.set(-0.22, wheelR + 0.2, wheelZr + 0.08); group.add(sl);
        const sr = new THREE.Mesh(shockGeo, mChrome); sr.position.set( 0.22, wheelR + 0.2, wheelZr + 0.08); group.add(sr);
      } else if (isSports) {
        // sharp fairing
        const fairing = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.78, spec.h * 0.5, spec.l * 0.32), mBody);
        fairing.position.set(0, wheelR + spec.h * 0.52, spec.l * 0.18);
        fairing.rotation.x = 0.15;
        group.add(fairing);
        // windscreen
        const screen = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.55, spec.h * 0.22, 0.03), mGlass);
        screen.position.set(0, wheelR + spec.h * 0.82, spec.l * 0.34);
        screen.rotation.x = 0.4;
        group.add(screen);
        // tank hump
        const tank = new THREE.Mesh(new THREE.SphereGeometry(spec.w * 0.38, 10, 8), mBody);
        tank.scale.set(1, 0.85, 1.2);
        tank.position.set(0, wheelR + spec.h * 0.62, spec.l * 0.02);
        group.add(tank);
        // tail section
        const tail = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.5, spec.h * 0.18, spec.l * 0.24), mBody);
        tail.position.set(0, wheelR + spec.h * 0.7, -spec.l * 0.34);
        tail.rotation.x = -0.2;
        group.add(tail);
        // seat
        const seat = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.55, spec.h * 0.1, spec.l * 0.28), mBlack);
        seat.position.set(0, wheelR + spec.h * 0.68, -spec.l * 0.16);
        group.add(seat);
        // clip-on bars
        const barGeo = new THREE.CylinderGeometry(0.02, 0.02, spec.w * 0.9, 6);
        const bars = new THREE.Mesh(barGeo, mBlack);
        bars.rotation.z = Math.PI / 2;
        bars.position.set(0, wheelR + spec.h * 0.8, spec.l * 0.28);
        group.add(bars);
        // exhaust
        const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, spec.l * 0.32, 8), mChrome);
        exh.rotation.x = Math.PI / 2;
        exh.position.set(spec.w * 0.38, wheelR + 0.14, -spec.l * 0.14);
        group.add(exh);
      } else if (isAdv) {
        // tall windscreen
        const screen = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.6, spec.h * 0.4, 0.04), mGlass);
        screen.position.set(0, wheelR + spec.h * 0.95, spec.l * 0.28);
        screen.rotation.x = 0.25;
        group.add(screen);
        // high front fender
        const fender = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.36, 0.05, spec.l * 0.28), mBody);
        fender.position.set(0, wheelR + spec.h * 0.5, wheelZf);
        group.add(fender);
        // tank
        const tank = new THREE.Mesh(new THREE.SphereGeometry(spec.w * 0.42, 10, 8), mBody);
        tank.scale.set(1, 0.85, 1.25);
        tank.position.set(0, wheelR + spec.h * 0.6, spec.l * 0.02);
        group.add(tank);
        // upright seat
        const seat = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.75, spec.h * 0.13, spec.l * 0.35), mBlack);
        seat.position.set(0, wheelR + spec.h * 0.55, -spec.l * 0.18);
        group.add(seat);
        // crash guard
        const cg = new THREE.Mesh(new THREE.TorusGeometry(spec.w * 0.45, 0.03, 6, 10, Math.PI), mChrome);
        cg.rotation.z = Math.PI / 2;
        cg.position.set(0, wheelR + spec.h * 0.35, spec.l * 0.12);
        group.add(cg);
        // wide bars
        const bars = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, spec.w * 1.15, 6), mBlack);
        bars.rotation.z = Math.PI / 2;
        bars.position.set(0, wheelR + spec.h * 0.85, spec.l * 0.26);
        group.add(bars);
        // headlight
        const hl = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), mHead);
        hl.position.set(0, wheelR + spec.h * 0.8, spec.l * 0.36);
        group.add(hl);
      } else {
        // generic commuter
        const tank = new THREE.Mesh(new THREE.SphereGeometry(spec.w * 0.4, 10, 8), mBody);
        tank.scale.set(1, 0.75, 1.2);
        tank.position.set(0, wheelR + spec.h * 0.55, spec.l * 0.06);
        group.add(tank);
        const seat = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.68, spec.h * 0.14, spec.l * 0.34), mBlack);
        seat.position.set(0, wheelR + spec.h * 0.52, -spec.l * 0.15);
        group.add(seat);
        const bars = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, spec.w * 1.0, 6), mBlack);
        bars.rotation.z = Math.PI / 2;
        bars.position.set(0, wheelR + spec.h * 0.78, spec.l * 0.28);
        group.add(bars);
        const hl = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), mHead);
        hl.position.set(0, wheelR + spec.h * 0.72, spec.l * 0.34);
        group.add(hl);
      }

      // ---- rider (posture per family) ----
      const lean = isSports ? 0.55 : isAdv ? 0.05 : isCruiser ? -0.05 : 0.15;
      const seatY = wheelR + spec.h * (isSports ? 0.72 : isAdv ? 0.6 : 0.62);
      const torso = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.48, spec.h * 0.5, spec.w * 0.36), mRider);
      torso.position.set(0, seatY + spec.h * 0.35, -spec.l * 0.06);
      torso.rotation.x = lean;
      group.add(torso);
      // legs hint
      const legGeo = new THREE.BoxGeometry(0.1, spec.h * 0.34, 0.12);
      const ll = new THREE.Mesh(legGeo, mBlack); ll.position.set(-spec.w * 0.22, seatY + spec.h * 0.02, -spec.l * 0.05); ll.rotation.x = -0.4; group.add(ll);
      const rl = new THREE.Mesh(legGeo, mBlack); rl.position.set( spec.w * 0.22, seatY + spec.h * 0.02, -spec.l * 0.05); rl.rotation.x = -0.4; group.add(rl);
      // helmet
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), mRider);
      helmet.position.set(0, seatY + spec.h * 0.68, -spec.l * 0.06 + lean * 0.2);
      group.add(helmet);

      const tailLight = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.34, 0.1, 0.08), tailMat);
      tailLight.position.set(0, wheelR + spec.h * 0.42, -spec.l * 0.38);
      group.add(tailLight);

      group.add(frontWheel);
      group.add(rearWheel);
      return { group, wheels: [frontWheel, rearWheel] };
    }

if (typeKey.includes('helicopter') || typeKey === 'mini_chopper') {
      const w = spec.w || 2.2;
      const h = spec.h || 2.5;
      const l = spec.l || 7.0;
      const rotors = [];

      const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35, metalness: 0.55 });
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.75, transparent: true, opacity: 0.65 });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.5 });
      const bladeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.6 });

      const baseY = h * 0.45;
      const fuselage = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.52, l * 0.5), bodyMat);
      fuselage.position.set(0, baseY, -l * 0.06);
      fuselage.castShadow = true;
      group.add(fuselage);

      const cockpit = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, h * 0.42, l * 0.25), glassMat);
      cockpit.position.set(0, baseY + h * 0.04, -l * 0.33);
      group.add(cockpit);

      const tail = new THREE.Mesh(new THREE.BoxGeometry(w * 0.24, h * 0.2, l * 0.5), bodyMat);
      tail.position.set(0, baseY + h * 0.08, l * 0.42);
      tail.castShadow = true;
      group.add(tail);

      const tailBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), tailMat);
      tailBeacon.position.set(0, baseY + h * 0.2, l * 0.66);
      group.add(tailBeacon);

      for (const side of [-1, 1]) {
        const skid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, l * 0.62), darkMat);
        skid.position.set(side * (w * 0.44), 0.14, -l * 0.04);
        group.add(skid);
      }

      const mainRotor = new THREE.Group();
      mainRotor.position.set(0, baseY + h * 0.34, -l * 0.06);
      mainRotor.add(
        new THREE.Mesh(new THREE.BoxGeometry(l * 0.86, 0.06, 0.26), bladeMat),
        new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, l * 0.86), bladeMat)
      );
      group.add(mainRotor);
      rotors.push(mainRotor);

      const tailRotor = new THREE.Group();
      tailRotor.position.set(w * 0.18, baseY + h * 0.22, l * 0.65);
      tailRotor.add(
        new THREE.Mesh(new THREE.BoxGeometry(0.06, h * 0.34, 0.14), bladeMat),
        new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, h * 0.34), bladeMat)
      );
      group.add(tailRotor);
      rotors.push(tailRotor);

      group.userData.rotors = rotors;
      return { group, wheels: [] };
    }

    const wheelR = 0.42;
    const lowerH = h * 0.52;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(w, lowerH, l), bodyMat);
    lower.position.y = wheelR + lowerH * 0.5;
    lower.castShadow = true;
    lower.receiveShadow = true;
    group.add(lower);

    if (typeKey === 'auto_rickshaw') {
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, 0.16, l * 0.5), bodyMat);
      canopy.position.set(0, wheelR + lowerH + h * 0.45, 0.1);
      group.add(canopy);
      for (const side of [-1, 1]) {
        for (const zz of [-0.5, 0.6]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, h * 0.4, 0.08), bodyMat);
          post.position.set(side * w * 0.45, wheelR + lowerH + h * 0.25, zz);
          group.add(post);
        }
      }
    }
    if (typeKey === 'tempo_truck' || typeKey === 'delivery_van') {
      const cargo = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, h * 0.7, l * 0.5), darkMat);
      cargo.position.set(0, wheelR + lowerH + h * 0.3, l * 0.12);
      group.add(cargo);
    }

    const hlGeo = new THREE.BoxGeometry(0.32, 0.18, 0.1);
    const tlGeo = new THREE.BoxGeometry(0.34, 0.16, 0.1);
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(hlGeo, lightMat);
      hl.position.set(side * (w * 0.34), wheelR + lowerH * 0.55, -l * 0.5 - 0.03);
      group.add(hl);

      const tl = new THREE.Mesh(tlGeo, tailMat);
      tl.position.set(side * (w * 0.34), wheelR + lowerH * 0.58, l * 0.5 + 0.03);
      group.add(tl);
    }

    if (typeKey === 'oil_tanker') {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.44, w * 0.44, l * 0.74, 14), bodyMat);
      tank.rotation.x = Math.PI * 0.5;
      tank.position.set(0, wheelR + lowerH + w * 0.38, 0.15);
      tank.castShadow = true;
      group.add(tank);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.22, l * 0.82), hazardMat);
      stripe.position.set(0, wheelR + lowerH * 0.85, 0);
      group.add(stripe);
    } else if (typeKey === 'bus') {
      const upperH = Math.max(0.7, h - lowerH);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, upperH, l * 0.88), darkMat);
      cabin.position.set(0, wheelR + lowerH + upperH * 0.5, 0);
      cabin.castShadow = true;
      group.add(cabin);
      const band = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.24, l * 0.9), bodyMat);
      band.position.set(0, wheelR + lowerH + upperH * 0.65, 0);
      group.add(band);
    } else {
      const upperH = Math.max(0.38, h - lowerH);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, upperH, l * 0.56), darkMat);
      cabin.position.set(0, wheelR + lowerH + upperH * 0.5 - 0.03, -0.1);
      cabin.castShadow = true;
      group.add(cabin);
    }

    if (typeKey === 'taxi') {
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.28), hazardMat);
      sign.position.set(0, wheelR + h + 0.08, -0.1);
      group.add(sign);
    }

    if (['police', 'ambulance', 'fire_truck', 'swat_van'].includes(typeKey)) {
      const redMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const blueMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6 });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.2, 0.32), darkMat);
      bar.position.set(0, wheelR + h + 0.08, -0.05);
      group.add(bar);
      const rLamp = new THREE.Mesh(new THREE.BoxGeometry(w * 0.32, 0.22, 0.34), redMat);
      rLamp.position.set(-w * 0.18, wheelR + h + 0.09, -0.05);
      group.add(rLamp);
      const bLamp = new THREE.Mesh(new THREE.BoxGeometry(w * 0.32, 0.22, 0.34), blueMat);
      bLamp.position.set(w * 0.18, wheelR + h + 0.09, -0.05);
      group.add(bLamp);
    }

    const isHeavy = ['pickup', 'tow_truck', 'box_truck', 'cement_mixer', 'dump_truck', 'oil_tanker'].includes(typeKey);
    if (isHeavy) {
      const cargo = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.96, h * 0.95, l * 0.5),
        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6, metalness: 0.25 })
      );
      cargo.position.set(0, wheelR + lowerH + h * 0.42, l * 0.22);
      cargo.castShadow = true;
      group.add(cargo);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(w * 0.98, 0.18, l * 0.52), hazardMat);
      stripe.position.set(0, wheelR + lowerH + h * 0.82, l * 0.22);
      group.add(stripe);
    }

    const isSport = ['coupe', 'muscle', 'supercar', 'sports', 'roadster', 'rally_car', 'drift_car', 'grand_tourer'].includes(typeKey);
    if (isSport) {
      const spoiler = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.14, 0.5), darkMat);
      spoiler.position.set(0, wheelR + h + 0.08, l * 0.4);
      group.add(spoiler);
      for (const sx of [-w * 0.34, w * 0.34]) {
        const mount = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.32, 0.12), darkMat);
        mount.position.set(sx, wheelR + h - 0.06, l * 0.4);
        group.add(mount);
      }
    }

    if (typeKey === 'limousine') {
      for (const wx of [-w * 0.26, 0, w * 0.26]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.2, 0.5, 0.1), lightMat);
        win.position.set(wx, wheelR + h * 0.85, -l * 0.1);
        group.add(win);
      }
    }

    const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.32, 10);
    wheelGeo.rotateZ(Math.PI * 0.5);
    const wx = w * 0.5;
    const wz = l * 0.32;
    for (const [cx, cz] of [[-wx, wz], [wx, wz], [-wx, -wz], [wx, -wz]]) {
      const wm = new THREE.Mesh(wheelGeo, tireMat);
      wm.position.set(cx, wheelR, cz);
      wm.castShadow = true;
      group.add(wm);
      wheels.push(wm);
    }

    this._applyTrafficDetailUpgrade(group, col, w, h, l, wheelR);
    return { group, wheels };
  }

  buildTraffic() {
    this.trafficGroup.clear();
    this.trafficPool.length = 0;

    const typeKeys = Object.keys(VEHICLE_TYPES || TRAFFIC_CFG.types).filter(
      (k) => (VEHICLE_TYPES[k] ? VEHICLE_TYPES[k].spawnWeight : 1) > 0
    );
    for (let i = 0; i < TRAFFIC_CFG.poolSize; i++) {
      const typeKey = typeKeys[i % typeKeys.length];
      const tCfg = VEHICLE_TYPES[typeKey] || TRAFFIC_CFG.types[typeKey] || TRAFFIC_CFG.types.sedan;
      const colors = tCfg.colors || [0x3b82f6];
      const colorHex = colors[i % colors.length];
      const { group, wheels } = this._createVehicleMesh(typeKey, colorHex);
      this.trafficGroup.add(group);

      const agent = {
        typeKey,
        width: tCfg.w || tCfg.width || 2.0,
        length: tCfg.l || tCfg.length || 4.1,
        baseSpeed: randRange(tCfg.speedMin, tCfg.speedMax),
        currentSpeed: 0,
        group,
        wheels,
        axis: 'z',
        dir: 1,
        laneCoord: 0,
        posAlongAxis: 0,
        heading: 0,
        turning: false,
        turnTargetHeading: 0,
        lastIntersectionKey: ''
      };
      this._respawnTrafficAgent(agent, { x: 0, z: 0 }, true);
      this.trafficPool.push(agent);
    }
  }

  _respawnTrafficAgent(agent, playerPos, initial = false) {
    const axis = Math.random() < 0.5 ? 'z' : 'x';
    const dir = Math.random() < 0.5 ? 1 : -1;
    const street = this.streetCoords[Math.floor(Math.random() * this.streetCoords.length)] || 0;
    const laneCoord = street + (axis === 'z' ? dir : -dir) * WORLD_CFG.laneOffset;

    const minD = initial ? 24 : TRAFFIC_CFG.spawnMinDist;
    const maxD = initial ? 120 : TRAFFIC_CFG.spawnMaxDist;
    const offsetDist = randRange(minD, maxD) * (Math.random() < 0.78 ? 1 : -1);

    let x = 0;
    let z = 0;
    let heading = 0;

    if (axis === 'z') {
      x = laneCoord;
      z = playerPos.z + offsetDist;
      heading = dir > 0 ? Math.PI : 0;
    } else {
      z = laneCoord;
      x = playerPos.x + offsetDist;
      heading = dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
    }

    agent.axis = axis;
    agent.dir = dir;
    agent.laneCoord = laneCoord;
    agent.heading = heading;
    agent.turning = false;
    agent.turnTargetHeading = heading;
    agent.currentSpeed = agent.baseSpeed;
    agent.lastIntersectionKey = '';

    // don't spawn traffic off-street: clamp into the city grid + onto its lane street.
    const hs = WORLD_CFG.halfSpan || 587;
    x = clamp(x, -hs + 8, hs - 8);
    z = clamp(z, -hs + 8, hs - 8);
    agent.group.position.set(x, 0, z);
    agent.group.rotation.y = heading;
  }

  buildPedestrians() {
    this.pedGroup.clear();
    this.pedPool.length = 0;

    const headMat = new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.6 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
    const headGeo = new THREE.BoxGeometry(0.34, 0.34, 0.34);
    const torsoGeo = new THREE.BoxGeometry(0.46, 0.62, 0.28);
    const limbGeo = new THREE.BoxGeometry(0.16, 0.56, 0.16);

    for (let i = 0; i < PED_CFG.poolSize; i++) {

      const root = new THREE.Group();
const skinColors = [0xf1c27d, 0xe0ac69, 0x8d5524, 0xc68642, 0xffdbac];
    const shirtColors = [0x2563eb, 0xdc2626, 0x16a34a, 0xd97706, 0x475569, 0x0891b2];
    const hairColors = [0x1e1b18, 0x451a03, 0x78350f, 0xd97706, 0x334155];

    const bodyPivot = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: skinColors[i % skinColors.length], roughness: 0.72 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColors[(i * 3) % shirtColors.length], roughness: 0.65 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hairColors[(i * 2) % hairColors.length], roughness: 0.85 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.75 });
    const beltMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.4 });
    const packMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });

    // Torso / jacket + collar + belt
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.66, 0.28), shirtMat);
    torso.position.set(0, 1.02, 0);
    torso.castShadow = true;
    bodyPivot.add(torso);

    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.3), shoeMat);
    collar.position.set(0, 1.36, 0);
    bodyPivot.add(collar);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.08, 0.3), beltMat);
    belt.position.set(0, 0.72, 0);
    bodyPivot.add(belt);

    if (i % 2 === 0) {
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.18), packMat);
      pack.position.set(0, 1.04, -0.22);
      pack.castShadow = true;
      bodyPivot.add(pack);
    }

    // Rounded head + hair cap + nose
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), skinMat);
    head.position.set(0, 1.56, 0);
    head.castShadow = true;
    bodyPivot.add(head);

    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.225, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
    hair.position.set(0, 1.58, -0.02);
    hair.rotation.x = -0.15;
    bodyPivot.add(hair);

    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.08), skinMat);
    nose.position.set(0, 1.54, 0.21);
    bodyPivot.add(nose);

    // Arms + hands + legs + shoes
    const armGeo = new THREE.BoxGeometry(0.15, 0.56, 0.15);
    const handGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    const legGeo = new THREE.BoxGeometry(0.18, 0.66, 0.18);
    const shoeGeo = new THREE.BoxGeometry(0.2, 0.12, 0.3);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.35, 1.28, 0);
    const lArmMesh = new THREE.Mesh(armGeo, shirtMat);
    lArmMesh.position.y = -0.26;
    lArmMesh.castShadow = true;
    const lHand = new THREE.Mesh(handGeo, skinMat);
    lHand.position.y = -0.56;
    leftArm.add(lArmMesh, lHand);
    bodyPivot.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.35, 1.28, 0);
    const rArmMesh = new THREE.Mesh(armGeo, shirtMat);
    rArmMesh.position.y = -0.26;
    rArmMesh.castShadow = true;
    const rHand = new THREE.Mesh(handGeo, skinMat);
    rHand.position.y = -0.56;
    rightArm.add(rArmMesh, rHand);
    bodyPivot.add(rightArm);

    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.14, 0.68, 0);
    const lLegMesh = new THREE.Mesh(legGeo, beltMat);
    lLegMesh.position.y = -0.33;
    lLegMesh.castShadow = true;
    const lShoe = new THREE.Mesh(shoeGeo, shoeMat);
    lShoe.position.set(0, -0.62, 0.05);
    leftLeg.add(lLegMesh, lShoe);
    bodyPivot.add(leftLeg);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.14, 0.68, 0);
    const rLegMesh = new THREE.Mesh(legGeo, beltMat);
    rLegMesh.position.y = -0.33;
    rLegMesh.castShadow = true;
    const rShoe = new THREE.Mesh(shoeGeo, shoeMat);
    rShoe.position.set(0, -0.62, 0.05);
    rightLeg.add(rLegMesh, rShoe);
    bodyPivot.add(rightLeg);

      root.add(bodyPivot);
      this.pedGroup.add(root);

      const ped = {
        root,
        bodyPivot,
        leftLeg,
        rightLeg,
        leftArm,
        rightArm,
        speed: randRange(PED_CFG.walkSpeedMin, PED_CFG.walkSpeedMax),
        vx: 0,
        vz: 0,
        phase: randRange(0, Math.PI * 2),
        dodgeOffsetX: 0,
        dodgeOffsetZ: 0
      };
      this._respawnPedestrian(ped, { x: 0, z: 0 }, true);
      this.pedPool.push(ped);
    }

    // A few peds wait at each bus stop until a bus arrives.
    for (let si = 0; si < this.busStops.length; si++) {
      const stop = this.busStops[si];
      for (let k = 0; k < 2; k++) {
        const ped = this.pedPool[si * 2 + k];
        if (!ped) continue;
        ped.waiting = true;
        ped.busStop = stop;
        ped.root.position.set(stop.shelterX + (k ? 0.8 : -0.8), WORLD_CFG.sidewalkHeight, stop.shelterZ + 0.5);
        ped.root.rotation.y = 0;
      }
    }
  }

_respawnPedestrian(ped, playerPos, initial = false) {
    const SC = this.streetCoords;
    const halfSpan = WORLD_CFG.gridSpan * 0.5;
    // 1) Choose a target anchor near the player (or anywhere for initial).
    let ax = playerPos.x, az = playerPos.z;
    if (!initial) {
      const ang = Math.random() * Math.PI * 2;
      const r = PED_CFG.spawnMinDist + Math.random() * (PED_CFG.spawnMaxDist - PED_CFG.spawnMinDist);
      ax = playerPos.x + Math.cos(ang) * r;
      az = playerPos.z + Math.sin(ang) * r;
    } else {
      ax = (Math.random() * 2 - 1) * halfSpan * 0.9;
      az = (Math.random() * 2 - 1) * halfSpan * 0.9;
    }

    // 2) Snap to nearest street coordinate along each axis.
    const nearestStreet = (v) => {
      let best = SC[0], bd = Math.abs(v - SC[0]);
      for (let i = 1; i < SC.length; i++) {
        const d = Math.abs(v - SC[i]);
        if (d < bd) { bd = d; best = SC[i]; }
      }
      return best;
    };
    // 3) Quantize the along-road coordinate to a fixed slot grid so crowds look ordered.
    const slotSpacing = PED_CFG.slotSpacing || 2.6;
    const quantize = (v) => Math.round(v / slotSpacing) * slotSpacing;

    const halfRoad = WORLD_CFG.roadWidth * 0.5;
    const sideBase = halfRoad + WORLD_CFG.sidewalkWidth * 0.5;
    const laneJitter = (PED_CFG.sidewalkLaneCount || 2) > 1
      ? (Math.random() * ((PED_CFG.sidewalkLaneCount || 2) - 1)) * 0.6
      : 0;

    // 4) Pick a random street (x=const or z=const) and a side.
    const alongX = Math.random() < 0.5; // true => walk along X on a Z=const sidewalk
    let streetCoord, alongCoord, side, crossCoord;

    if (alongX) {
      streetCoord = nearestStreet(az);
      // clamp near range so ped lands near player even after snap
      const cand = [streetCoord - (sideBase + laneJitter), streetCoord + (sideBase + laneJitter)];
      side = (Math.random() < 0.5) ? -1 : 1;
      crossCoord = cand[side < 0 ? 0 : 1];
      alongCoord = quantize(nearestStreet(ax) + (Math.random() * 2 - 1) * 20);
      // keep inside a block span (never inside a building)
      const blockHalf = WORLD_CFG.blockSize * 0.5;
      const streetIdx = SC.indexOf(streetCoord);
      // clamp along-road coord between this street and the next
      const nextStreet = SC[Math.min(streetIdx + 1, SC.length - 1)];
      const prevStreet = SC[Math.max(streetIdx - 1, 0)];
      if (alongCoord < prevStreet + halfRoad + 0.5) alongCoord = prevStreet + halfRoad + 0.5;
      if (alongCoord > nextStreet - halfRoad - 0.5) alongCoord = nextStreet - halfRoad - 0.5;
      ped.root.position.set(alongCoord, WORLD_CFG.sidewalkHeight, crossCoord);
      // keep-right: peds on the +side walk toward -alongX, on -side toward +alongX
      ped.sidewalkAxis = 'x';
      ped.dir = side > 0 ? -1 : 1;
      ped.lane = laneJitter > 0 ? 1 : 0;
      ped.sidewalkStreetCoord = streetCoord;
    } else {
      streetCoord = nearestStreet(ax);
      const cand = [streetCoord - (sideBase + laneJitter), streetCoord + (sideBase + laneJitter)];
      side = (Math.random() < 0.5) ? -1 : 1;
      crossCoord = cand[side < 0 ? 0 : 1];
      alongCoord = quantize(nearestStreet(az) + (Math.random() * 2 - 1) * 20);
      const streetIdx = SC.indexOf(streetCoord);
      const nextStreet = SC[Math.min(streetIdx + 1, SC.length - 1)];
      const prevStreet = SC[Math.max(streetIdx - 1, 0)];
      if (alongCoord < prevStreet + halfRoad + 0.5) alongCoord = prevStreet + halfRoad + 0.5;
      if (alongCoord > nextStreet - halfRoad - 0.5) alongCoord = nextStreet - halfRoad - 0.5;
      ped.root.position.set(crossCoord, WORLD_CFG.sidewalkHeight, alongCoord);
      ped.sidewalkAxis = 'z';
      ped.dir = side > 0 ? 1 : -1;
      ped.lane = laneJitter > 0 ? 1 : 0;
      ped.sidewalkStreetCoord = streetCoord;
    }

    // 5) Legacy velocity fields kept so other systems don't break; they mirror dir on the sidewalk axis.
    ped.vx = ped.sidewalkAxis === 'x' ? ped.dir * ped.speed : 0;
    ped.vz = ped.sidewalkAxis === 'z' ? ped.dir * ped.speed : 0;
    ped.root.rotation.y = Math.atan2(ped.vx, ped.vz);
    ped.phase = Math.random() * Math.PI * 2;
    ped.dodgeOffsetX = 0; ped.dodgeOffsetZ = 0;
    ped.scatterX = 0; ped.scatterZ = 0; ped.scatterTimer = 0;
    ped.boarding = false; ped.boardTimer = 0;
    if (ped.root) ped.root.visible = true;
  }

  showPedSpeech(ped, text) {
    if (!ped || !ped.root || typeof THREE === 'undefined') return;
    if (!Array.isArray(this._activeSpeeches)) this._activeSpeeches = [];
    if (this._activeSpeeches.length >= 4) return;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(8,15,30,0.86)';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 60);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(text).slice(0, 16), 128, 34);
    const tex = new THREE.CanvasTexture(canvas);
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    spr.scale.set(2.4, 0.6, 1);
    spr.position.set(0, 2.4, 0);
    ped.root.add(spr);
    this._activeSpeeches.push({ ped, spr, tex, time: 2.6 });
  }

  _updateSpeech(dt) {
    if (!Array.isArray(this._activeSpeeches) || !this._activeSpeeches.length) return;
    for (let i = this._activeSpeeches.length - 1; i >= 0; i--) {
      const s = this._activeSpeeches[i];
      s.time -= dt;
      if (s.time > 0) continue;
      if (s.spr.parent) s.spr.parent.remove(s.spr);
      if (s.spr.material) s.spr.material.dispose();
      if (s.tex) s.tex.dispose();
      this._activeSpeeches.splice(i, 1);
    }
  }

  scatterPeds(x, z, radius = 12, strength = 3.2) {
    if (!Array.isArray(this.pedPool)) return;
    for (const ped of this.pedPool) {
      if (!ped || !ped.root || ped.waiting) continue;
      const p = ped.root.position;
      const dx = p.x - x;
      const dz = p.z - z;
      const d = Math.hypot(dx, dz);
      if (d >= radius || d < 0.001) continue;
      ped.scatterX = (dx / d) * strength;
      ped.scatterZ = (dz / d) * strength;
      ped.scatterTimer = 1.4;
    }
  }

  _updateTrafficLights(dt) {
    const cycle = WORLD_CFG.lightCycleDurationSec;
    const t = (this.time % cycle) / cycle;
    let nsState = 'green';
    let ewState = 'red';

    if (t < WORLD_CFG.redLightRatio) {
      nsState = 'red';
      ewState = 'green';
    } else if (t < WORLD_CFG.redLightRatio + WORLD_CFG.yellowLightRatio) {
      nsState = 'yellow';
      ewState = 'red';
    } else {
      nsState = 'green';
      ewState = 'yellow';
    }

    const colorFor = (state) =>
      state === 'green'
        ? COLORS.trafficGreen
        : state === 'yellow'
          ? COLORS.trafficYellow
          : COLORS.trafficRed;

    for (const tl of this.trafficLights) {
      tl.nsState = nsState;
      tl.ewState = ewState;
      tl.nsMat.color.setHex(colorFor(nsState));
      tl.ewMat.color.setHex(colorFor(ewState));
    }
  }

  _isStoppedAtRedLight(agent) {
    const pos = agent.group.position;
    const stopDist = WORLD_CFG.roadWidth * 0.5 + TRAFFIC_CFG.stopLineBuffer;

    for (const tl of this.trafficLights) {
      if (agent.axis === 'z') {
        if (tl.nsState !== 'red') continue;
        if (Math.abs(pos.x - tl.x) > WORLD_CFG.roadWidth) continue;
        const delta = (tl.z - pos.z) * agent.dir;
        if (delta > 1.5 && delta < stopDist) {
          return true;
        }
      } else {
        if (tl.ewState !== 'red') continue;
        if (Math.abs(pos.z - tl.z) > WORLD_CFG.roadWidth) continue;
        const delta = (tl.x - pos.x) * agent.dir;
        if (delta > 1.5 && delta < stopDist) {
          return true;
        }
      }
    }
    return false;
  }

  _hasTrafficAhead(agent) {
    const p = agent.group.position;
    const fwdX = -Math.sin(agent.heading);
    const fwdZ = -Math.cos(agent.heading);

    for (const other of this.trafficPool) {
      if (other === agent) continue;
      const dx = other.group.position.x - p.x;
      const dz = other.group.position.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist > TRAFFIC_CFG.minVehicleGap + agent.length * 0.5 + other.length * 0.5) continue;
      if (dist < 0.01) continue;
      const dot = (dx * fwdX + dz * fwdZ) / dist;
      if (dot > 0.75) {
        return true;
      }
    }
    return false;
  }

  _updateTraffic(dt, playerPos) {
    const ramps = (this.elevatedSurfaces || []).filter((s) => s.y0 !== s.y1);
    for (const agent of this.trafficPool) {
      if (agent._destroyed) continue;   // Step 95
      const pos = agent.group.position;
      let onRamp = false;
      for (const s of ramps) {
        const dx = s.bx - s.ax;
        const dz = s.bz - s.az;
        const len2 = dx * dx + dz * dz;
        if (len2 < 0.001) continue;
        const t = ((pos.x - s.ax) * dx + (pos.z - s.az) * dz) / len2;
        if (t < -0.05 || t > 1.05) continue;
        const px = s.ax + dx * Math.max(0, Math.min(1, t));
        const pz = s.az + dz * Math.max(0, Math.min(1, t));
        if (Math.hypot(pos.x - px, pos.z - pz) < (s.width || 14) * 0.5 + 3) { onRamp = true; break; }
      }
      if (onRamp) {
        this._respawnTrafficAgent(agent, playerPos, false);
        continue;
      }
      const distToPlayer = Math.hypot(pos.x - playerPos.x, pos.z - playerPos.z);
      this._applyTrafficLOD(agent, distToPlayer, this._gameQuality === 'low');
      if (distToPlayer > TRAFFIC_CFG.recycleDist) {
        this._respawnTrafficAgent(agent, playerPos, false);
        continue;
      }

      const redStop = this._isStoppedAtRedLight(agent);
      const blocked = this._hasTrafficAhead(agent);
      let busWait = false;
      if (agent.typeKey === 'bus') {
        if (agent.busStopTimer > 0) {
          agent.busStopTimer -= dt;
          busWait = true;
        } else if (Array.isArray(this.busStops)) {
          if (agent.lastBusStop &&
              Math.hypot(pos.x - agent.lastBusStop.x, pos.z - agent.lastBusStop.z) > 14) {
            agent.lastBusStop = null;
          }
          for (const stop of this.busStops) {
            const dx = pos.x - stop.x;
            const dz = pos.z - stop.z;
            if (Math.hypot(dx, dz) > 14) continue;
            if (Math.abs(dx) < 6 && Math.abs(dz) < 2.5 && agent.lastBusStop !== stop) {
              agent.busStopTimer = 2.5;
              agent.lastBusStop = stop;
              busWait = true;
              this.scatterPeds(stop.shelterX, stop.shelterZ, 9, 1.8);
              if (Array.isArray(this.pedPool)) {
                for (const ped of this.pedPool) {
                  if (ped.waiting && ped.busStop === stop) {
                    ped.waiting = false;
                    ped.boarding = true;
                    ped.boardingTarget = { x: pos.x, z: pos.z };
                  }
                }
              }
              break;
            }
          }
        }
      }
      if (blocked && !redStop && !busWait) {
        agent._blockedTime = (agent._blockedTime || 0) + dt;
        agent._hornTimer = (agent._hornTimer || 0) + dt;
        if (agent._hornTimer > 3 && typeof this.onHorn === 'function') {
          this.onHorn(pos.x, pos.z);
          agent._hornTimer = 0;
        }
        if (agent._blockedTime > 1.6 && !agent.turning && agent.typeKey !== 'bus') {
          let base = this.streetCoords[0] || 0;
          let bd = Infinity;
          for (const s of this.streetCoords) {
            const d = Math.abs(agent.laneCoord - s);
            if (d < bd) { bd = d; base = s; }
          }
          const lim = WORLD_CFG.roadWidth * 0.5 - 1.4;
          agent.laneCoord = clamp(agent.laneCoord + (Math.random() < 0.5 ? 1 : -1) * 1.7, base - lim, base + lim);
          agent._blockedTime = 0;
        }
      } else {
        agent._blockedTime = 0;
        agent._hornTimer = 0;
      }

      let targetSpeed = redStop || blocked || busWait ? 0 : agent.baseSpeed;
      if (targetSpeed > 0) {
        for (const zone of (this.schoolZones || []).concat(this.marketZones || [])) {
          if (Math.hypot(pos.x - zone.x, pos.z - zone.z) < zone.radius) { targetSpeed *= 0.55; break; }
        }
      }
      if (this.emergencyActive && this.emergencyPos) {
        const e = this.emergencyPos;
        const epd = Math.hypot(pos.x - e.x, pos.z - e.z);
        if (epd < 42) {
          targetSpeed *= 0.25;
          const shift = agent.axis === 'x'
            ? ((pos.z - e.z) >= 0 ? 1 : -1)
            : ((pos.x - e.x) >= 0 ? 1 : -1);
          agent.laneCoord = clamp(agent.laneCoord + shift * dt * 6, agent.laneCoord - 2.4, agent.laneCoord + 2.4);
        }
      }
      agent.currentSpeed = lerp(agent.currentSpeed, targetSpeed, dt * 6);
      // Recycle vehicles that stay parked in traffic instead of leaving them frozen.
      if (agent.currentSpeed < 0.5) agent._stallTimer = (agent._stallTimer || 0) + dt;
      else agent._stallTimer = 0;
      if (agent._stallTimer > 9) {
        this._respawnTrafficAgent(agent, playerPos, false);
        continue;
      }

      if (!agent.turning && !redStop && Array.isArray(this.intersectionGrid)) {
        const grid = this.intersectionGrid;
        const gi = clamp(Math.round((pos.x - this.streetStart) / this.streetPitch), 0, grid.length - 1);
        const gj = clamp(Math.round((pos.z - this.streetStart) / this.streetPitch), 0, grid.length - 1);
        outer:
        for (let di = -1; di <= 1; di++) {
          for (let dj = -1; dj <= 1; dj++) {
            const row = grid[gi + di];
            const node = row ? row[gj + dj] : null;
            if (!node || node.key === agent.lastIntersectionKey) continue;
            if (Math.hypot(pos.x - node.ix, pos.z - node.iz) >= 2.2) continue;
            if (Math.random() >= TRAFFIC_CFG.turnProbability * dt * 12) continue;
            agent.lastIntersectionKey = node.key;
            const turnDir = Math.random() < 0.5 ? 1 : -1;
            if (agent.axis === 'z') {
              agent.axis = 'x';
              agent.dir = turnDir;
              agent.laneCoord = node.iz - turnDir * WORLD_CFG.laneOffset;
              agent.turnTargetHeading = turnDir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
            } else {
              agent.axis = 'z';
              agent.dir = turnDir;
              agent.laneCoord = node.ix + turnDir * WORLD_CFG.laneOffset;
              agent.turnTargetHeading = turnDir > 0 ? Math.PI : 0;
            }
            agent.turning = true;
            break outer;
          }
        }
      }

      if (agent.turning) {
        let diff = agent.turnTargetHeading - agent.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        agent.heading += diff * Math.min(1, dt * 8);
        if (Math.abs(diff) < 0.05) {
          agent.heading = agent.turnTargetHeading;
          agent.turning = false;
        }
      }

      const step = agent.currentSpeed * dt;
      const moving = agent.currentSpeed > 0.4;
      if (agent.axis === 'z') {
        pos.z += agent.dir * step;
        if (moving) pos.x = lerp(pos.x, agent.laneCoord, Math.min(1, dt * 8));
      } else {
        pos.x += agent.dir * step;
        if (moving) pos.z = lerp(pos.z, agent.laneCoord, Math.min(1, dt * 8));
      }

      agent.group.rotation.y = agent.heading;
      const wheelRot = (step / 0.42);
      for (const w of agent.wheels) {
        w.rotation.x -= wheelRot * agent.dir;
      }
    }
  }

_updatePedestrians(dt, playerPos) {
    const halfSpan = WORLD_CFG.gridSpan * 0.5;
    const SC = this.streetCoords;
    const halfRoad = WORLD_CFG.roadWidth * 0.5;
    const sideBase = halfRoad + WORLD_CFG.sidewalkWidth * 0.5;
    const turnProb = PED_CFG.turnProbability != null ? PED_CFG.turnProbability : 0.75;

    // Precompute nearest-street helper index for turn detection
    const nearestStreetIdx = (v) => {
      let bi = 0, bd = Math.abs(v - SC[0]);
      for (let i = 1; i < SC.length; i++) {
        const d = Math.abs(v - SC[i]);
        if (d < bd) { bd = d; bi = i; }
      }
      return bi;
    };

    for (let i = 0; i < this.pedPool.length; i++) {
      const ped = this.pedPool[i];
      ped.turnCooldown = Math.max(0, (ped.turnCooldown || 0) - dt);
      const p = ped.root.position;

      // ---- crossing a marked crosswalk while cross traffic is stopped ----
      if (ped.crossing) {
        const cAxis = ped.sidewalkAxis || 'x';
        const cStep = ped.speed * 1.6 * dt;
        if (cAxis === 'x') {
          p.x += (ped.crossDir || 1) * cStep;
          ped.vx = (ped.crossDir || 1) * ped.speed;
          ped.vz = 0;
          if ((ped.crossDir || 1) > 0 ? p.x >= ped.crossTarget : p.x <= ped.crossTarget) {
            p.x = ped.crossTarget;
            ped.crossing = false;
            ped.turnCooldown = 1.2;
          }
        } else {
          p.z += (ped.crossDir || 1) * cStep;
          ped.vz = (ped.crossDir || 1) * ped.speed;
          ped.vx = 0;
          if ((ped.crossDir || 1) > 0 ? p.z >= ped.crossTarget : p.z <= ped.crossTarget) {
            p.z = ped.crossTarget;
            ped.crossing = false;
            ped.turnCooldown = 1.2;
          }
        }
        ped.root.rotation.y = Math.atan2(ped.vx, ped.vz);
        ped.phase += dt * (2.2 + ped.speed * 0.9);
        const cSwing = Math.sin(ped.phase);
        ped.leftLeg.rotation.x = cSwing * 0.7;
        ped.rightLeg.rotation.x = -cSwing * 0.7;
        ped.leftArm.rotation.x = -cSwing * 0.6;
        ped.rightArm.rotation.x = cSwing * 0.6;
        ped.bodyPivot.position.y = Math.abs(Math.cos(ped.phase)) * 0.05;
        continue;
      }

      if (ped.waiting) {
        ped.phase += dt * 1.1;
        const wSwing = Math.sin(ped.phase) * 0.12;
        ped.leftLeg.rotation.x = wSwing;
        ped.rightLeg.rotation.x = -wSwing;
        ped.leftArm.rotation.x = -wSwing * 0.5;
        ped.rightArm.rotation.x = wSwing * 0.5;
        ped.bodyPivot.position.y = Math.abs(Math.cos(ped.phase)) * 0.03;
        continue;
      }

      if (ped.boarding && ped.boardingTarget) {
        const bx = ped.boardingTarget.x - p.x;
        const bz = ped.boardingTarget.z - p.z;
        const bd = Math.hypot(bx, bz);
        if (bd <= 1.6) {
          ped.boarding = false;
          ped.boardTimer = 3.2;
          ped.root.visible = false;
        } else {
          const bStep = ped.speed * 1.7 * dt;
          p.x += (bx / bd) * bStep;
          p.z += (bz / bd) * bStep;
          ped.root.rotation.y = Math.atan2(bx, bz);
          ped.phase += dt * 8;
          const bSwing = Math.sin(ped.phase) * 0.7;
          ped.leftLeg.rotation.x = bSwing;
          ped.rightLeg.rotation.x = -bSwing;
          ped.leftArm.rotation.x = -bSwing * 0.6;
          ped.rightArm.rotation.x = bSwing * 0.6;
          ped.bodyPivot.position.y = Math.abs(Math.cos(ped.phase)) * 0.05;
        }
        continue;
      }

      if ((ped.boardTimer || 0) > 0) {
        ped.boardTimer -= dt;
        if (ped.boardTimer <= 0) {
          ped.root.visible = true;
          this._respawnPedestrian(ped, playerPos, false);
        }
        continue;
      }

      // ---- recycle far peds ----
      const dx = p.x - playerPos.x;
      const dz = p.z - playerPos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > PED_CFG.recycleDist * PED_CFG.recycleDist) {
        this._respawnPedestrian(ped, playerPos);
        continue;
      }

      // ---- player dodge (only on cross-road axis to preserve flows) ----
      const dist = Math.sqrt(d2) || 1;
      let dodgeX = 0, dodgeZ = 0;
      if (dist < PED_CFG.avoidRadius) {
        const s = (PED_CFG.avoidRadius - dist) / PED_CFG.avoidRadius;
        dodgeX = (dx / dist) * s * PED_CFG.avoidStepDist * 4;
        dodgeZ = (dz / dist) * s * PED_CFG.avoidStepDist * 4;
      }
      let scatterX = 0;
      let scatterZ = 0;
      if ((ped.scatterTimer || 0) > 0) {
        ped.scatterTimer = Math.max(0, ped.scatterTimer - dt);
        scatterX = ped.scatterX || 0;
        scatterZ = ped.scatterZ || 0;
      }
      ped.dodgeOffsetX += (dodgeX + scatterX - ped.dodgeOffsetX) * Math.min(1, dt * 6);
      ped.dodgeOffsetZ += (dodgeZ + scatterZ - ped.dodgeOffsetZ) * Math.min(1, dt * 6);

      // ---- advance along the sidewalk ----
      const step = ped.speed * dt;
      let along, cross, axis = ped.sidewalkAxis || 'x';
      if (axis === 'x') {
        along = p.x + ped.dir * step;
        cross = p.z;
        // clamp cross to sidewalk strip: street ± (sideBase + [0,0.6,...])
        const sIdx = nearestStreetIdx(cross);
        const sc = SC[sIdx];
        const sign = (cross - sc) >= 0 ? 1 : -1;
        const laneOff = sideBase + (ped.lane || 0) * 0.6;
        const minOff = halfRoad + WORLD_CFG.sidewalkWidth * 0.15;
        const maxOff = halfRoad + WORLD_CFG.sidewalkWidth + 0.6;
        let off = Math.abs(cross - sc);
        if (off < minOff) off = minOff;
        if (off > maxOff) off = maxOff;
        cross = sc + sign * Math.min(off, laneOff + 0.6);
        // clamp along between the bounding streets so no one walks into a building
        const nIdx = Math.min(sIdx + (ped.dir > 0 ? 1 : -1), SC.length - 1);
        const nIdx2 = Math.max(nIdx, 0);
        const limit = SC[nIdx2];
        const lo = Math.min(sc, limit) + halfRoad + 0.4;
        const hi = Math.max(sc, limit) - halfRoad - 0.4;
        if (along < lo) along = lo;
        if (along > hi) along = hi;
        p.x = along;
        p.z = cross;
      } else {
        along = p.z + ped.dir * step;
        cross = p.x;
        const sIdx = nearestStreetIdx(cross);
        const sc = SC[sIdx];
        const sign = (cross - sc) >= 0 ? 1 : -1;
        const laneOff = sideBase + (ped.lane || 0) * 0.6;
        const minOff = halfRoad + WORLD_CFG.sidewalkWidth * 0.15;
        const maxOff = halfRoad + WORLD_CFG.sidewalkWidth + 0.6;
        let off = Math.abs(cross - sc);
        if (off < minOff) off = minOff;
        if (off > maxOff) off = maxOff;
        cross = sc + sign * Math.min(off, laneOff + 0.6);
        const nIdx = Math.min(sIdx + (ped.dir > 0 ? 1 : -1), SC.length - 1);
        const nIdx2 = Math.max(nIdx, 0);
        const limit = SC[nIdx2];
        const lo = Math.min(sc, limit) + halfRoad + 0.4;
        const hi = Math.max(sc, limit) - halfRoad - 0.4;
        if (along < lo) along = lo;
        if (along > hi) along = hi;
        p.z = along;
        p.x = cross;
      }

      // ---- apply dodge offset on the cross axis only (keeps flows parallel) ----
      if (ped.sidewalkAxis === 'x') {
        p.x += ped.dodgeOffsetX * dt * 4;
        p.z += ped.dodgeOffsetZ * dt * 4;
      } else {
        p.z += ped.dodgeOffsetZ * dt * 4;
        p.x += ped.dodgeOffsetX * dt * 4;
      }

      // ---- corner turn: at the end of a block, turn onto the perpendicular sidewalk ----
      const axisNow = ped.sidewalkAxis || 'x';
      const alongVal = axisNow === 'x' ? p.x : p.z;
      const crossVal = axisNow === 'x' ? p.z : p.x;
      const crossSC = SC[nearestStreetIdx(crossVal)];
      const endSC = SC[nearestStreetIdx(alongVal)];
      const alongSign = (alongVal - endSC) >= 0 ? 1 : -1;
      const cornerEdge = endSC + alongSign * (halfRoad + 0.45);
      const atCorner = Math.abs(alongVal - cornerEdge) < 0.7;

      let crossingLight = null;
      let lightDist = Infinity;
      if (Array.isArray(this.trafficLights)) {
        for (const light of this.trafficLights) {
          const ld = Math.hypot(light.x - endSC, light.z - crossSC);
          if (ld < lightDist) { lightDist = ld; crossingLight = light; }
        }
      }
      const crossTrafficStopped = crossingLight && lightDist < 8 &&
        (axisNow === 'x' ? crossingLight.nsState === 'red' : crossingLight.ewState === 'red');

      if (atCorner && (ped.turnCooldown || 0) <= 0 && crossTrafficStopped &&
          Math.random() < (PED_CFG.crossProbability || 0.4)) {
        // Wait at the curb until cross traffic is red, then use the marked crosswalk.
        ped.lane = (Math.random() * (PED_CFG.sidewalkLaneCount || 2)) | 0;
        ped.crossing = true;
        ped.crossDir = -alongSign;
        ped.crossTarget = endSC - alongSign * (sideBase + ped.lane * 0.6);
        ped.turnCooldown = 2.5;
      } else if (atCorner && (ped.turnCooldown || 0) <= 0 && Math.random() < turnProb) {
        ped.turnCooldown = 1.4;
        ped.lane = (Math.random() * (PED_CFG.sidewalkLaneCount || 2)) | 0;
        const laneOff = sideBase + ped.lane * 0.6;
        const crossSign = (crossVal - crossSC) >= 0 ? 1 : -1;
        const newCross = endSC + alongSign * laneOff;
        if (axisNow === 'x') {
          // was walking along X, now walk along Z beside the street we just reached
          p.x = newCross;
          ped.sidewalkAxis = 'z';
          ped.dir = crossSign > 0 ? 1 : -1;
        } else {
          // was walking along Z, now walk along X beside the street we just reached
          p.z = newCross;
          ped.sidewalkAxis = 'x';
          ped.dir = crossSign > 0 ? -1 : 1;
        }
      }
      ped.vx = ped.sidewalkAxis === 'x' ? ped.dir * ped.speed : 0;
      ped.vz = ped.sidewalkAxis === 'z' ? ped.dir * ped.speed : 0;

      // ---- bounds recycle ----
      if (Math.abs(p.x) > halfSpan || Math.abs(p.z) > halfSpan) {
        this._respawnPedestrian(ped, playerPos);
        continue;
      }

      // ---- facing + limb animation (unchanged feel) ----
      ped.root.rotation.y = Math.atan2(ped.vx, ped.vz);
      ped.phase += dt * (2.2 + ped.speed * 0.9);
      const sAnim = Math.sin(ped.phase);
      ped.leftLeg.rotation.x = sAnim * 0.7;
      ped.rightLeg.rotation.x = -sAnim * 0.7;
      ped.leftArm.rotation.x = -sAnim * 0.6;
      ped.rightArm.rotation.x = sAnim * 0.6;
      ped.bodyPivot.position.y = Math.abs(Math.cos(ped.phase)) * 0.05;
    }
  }

  _updateDayNight(dt) {
    const cycle = WORLD_CFG.dayCycleDurationSec;
    // Start at midday; keep a long daylight window for the first play session.
    this.lightPhase = (this.time % cycle) / cycle;
    const daylight = 0.5 + 0.5 * Math.cos(this.lightPhase * Math.PI * 2);
    const dayBoost = this.time < cycle * 0.5 ? 0.35 : 0;
    const dayLight = Math.min(1, daylight + dayBoost);
    if (Array.isArray(this._buildingMats)) {
      for (const m of this._buildingMats) { if (m) m.emissiveIntensity = lerp(0.85, 0.0, dayLight); }
    }
    this._updateNightGlow(dayLight);

    const sunset = Math.max(0, 1 - Math.abs(dayLight - 0.36) / 0.28);
    const topCol = new THREE.Color(COLORS.skyNightTop).lerp(new THREE.Color(COLORS.skyDayTop), dayLight);
    topCol.lerp(new THREE.Color(0xfb923c), sunset * 0.55);
    const fogCol = new THREE.Color(COLORS.fogNight).lerp(new THREE.Color(COLORS.fogDay), dayLight);
    fogCol.lerp(new THREE.Color(0xfda4af), sunset * 0.4);
    const sunCol = new THREE.Color(COLORS.sunNight).lerp(new THREE.Color(COLORS.sunDay), dayLight);
    sunCol.lerp(new THREE.Color(0xf97316), sunset * 0.6);

    this.scene.background = topCol;
    if (this.scene.fog) {
      this.scene.fog.color.copy(fogCol);
    }
    if (this._skyUniforms) {
      if (this._skyUniforms.horizonColor) { this._skyUniforms.horizonColor.value.copy(new THREE.Color(COLORS.skyNightHorizon ?? COLORS.fogNight ?? 0x0f172a)).lerp(new THREE.Color(COLORS.skyDayHorizon ?? COLORS.fogDay ?? 0x93c5fd), dayLight); }
      if (this._skyUniforms.sunDir && this.sunLight) { this._skyUniforms.sunDir.value.copy(this.sunLight.position).normalize(); }
      if (this._skyUniforms.topColor) this._skyUniforms.topColor.value.copy(topCol);
      if (this._skyUniforms.bottomColor) this._skyUniforms.bottomColor.value.copy(fogCol);
    }
    if (this._sunDisc) {
      const a = this.lightPhase * Math.PI * 2 - Math.PI * 0.5;
      this._sunDisc.position.set(Math.cos(a) * 240, Math.sin(a) * 200, -140);
      this._sunDisc.lookAt(0, 0, 0);
      this._sunDisc.visible = dayLight > 0.06;
      this._sunDisc.material.color.setHex(sunset > 0.35 ? 0xffb347 : 0xfffbeb);
    }
    if (this._moonDisc) {
      this._moonDisc.position.set(-Math.cos(this.lightPhase * Math.PI * 2) * 240, 190, 140);
      this._moonDisc.lookAt(0, 0, 0);
      this._moonDisc.visible = dayLight < 0.45;
    }
    if (this.sunLight) {
      this.sunLight.color.copy(sunCol);
      this.sunLight.intensity = lerp(0.7, 2.1, dayLight) * (1 - sunset * 0.3);
    }
  }

  update(dt, playerPos = { x: 0, z: 0 }, wantedLevel = 0, onFoot = false) {
    const safeDt = Math.min(dt, 0.05);
    this.time += safeDt;
    this.playerPos = playerPos;
    this.currentWanted = wantedLevel || 0;
    this.playerY = playerPos.y || 0;
    if (this.pedGroup) this.pedGroup.visible = !onFoot;
    if (Array.isArray(this.storyNpcs)) {
      for (const npc of this.storyNpcs) {
        if (npc && npc.group) npc.group.visible = !onFoot;
      }
    }
    if (this.parade && this.parade.group) this.parade.group.visible = !onFoot && this.parade.active;

    this._updateTrafficLights(safeDt);
    this._updateTraffic(safeDt, playerPos);
    this._updatePedestrians(safeDt, playerPos);
    this.updateCollectibles(safeDt, playerPos);
    this._updateSpeech(safeDt);
    this._updateBillboards(safeDt);
    this._updateFlyover(safeDt);
    this._cullDistant(safeDt, playerPos);
    const dayLightNow = 0.5 + 0.5 * Math.cos((this.time / WORLD_CFG.dayCycleDurationSec) * Math.PI * 2);
    this._updateCityLife(safeDt, dayLightNow);
    if (Array.isArray(this.flyoverLights)) {
      for (const bulb of this.flyoverLights) {
        if (bulb && bulb.material) bulb.material.emissiveIntensity = 0.15 + (1 - dayLightNow) * 1.4;
      }
    }
    // Step 76: night market string lights + lanterns glow as daylight falls
    if (this.nightMarketBulbMat) this.nightMarketBulbMat.emissiveIntensity = 0.08 + (1 - dayLightNow) * 1.7;
    this._updateRain(safeDt, playerPos);
    if (this.harbourCrane && this.harbourCrane.arm) this.harbourCrane.arm.rotation.y += safeDt * 0.3;
    // Step 76: construction crane slowly slews
    if (this.constructionCrane) this.constructionCrane.rotation.y += safeDt * 0.1;
    if (Array.isArray(this.storyNpcs)) {
      for (const npc of this.storyNpcs) {
        if (!npc || npc.done || !npc.marker) continue;
        npc.marker.rotation.y += safeDt * 2;
      }
    }
    this._updateDayNight(safeDt);
    this._updatePolice(safeDt, playerPos, wantedLevel || 0, Boolean(onFoot));

    if ((wantedLevel || 0) >= 2 && Array.isArray(this.policePool)) {
      this._sirenScatterTimer = (this._sirenScatterTimer || 0) + safeDt;
      if (this._sirenScatterTimer >= 1.6) {
        this._sirenScatterTimer = 0;
        for (const cop of this.policePool) {
          if (cop && cop.mesh) this.scatterPeds(cop.mesh.position.x, cop.mesh.position.z, 15, 2.4);
        }
      }
    }
    this._updateFuelStation(safeDt, playerPos);
    this._updateTrain(safeDt);
    this._updateTaxiMarker(safeDt);
    this._updateOpenWorld(playerPos);
  }

  _buildRoadDetails() {
    if (!this.cityGroup || !Array.isArray(this.streetCoords) || this.streetCoords.length === 0) return;

    const patchMat = new THREE.MeshStandardMaterial({ color: 0x11151f, roughness: 0.95, metalness: 0.05 });
    const crackMat = new THREE.MeshBasicMaterial({ color: 0x090c14 });
    const manholeMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.75 });
    const bayMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    const arrowMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });

    const patchGeo = new THREE.PlaneGeometry(3.4, 2.2);
    patchGeo.rotateX(-Math.PI * 0.5);
    const crackGeo = new THREE.PlaneGeometry(0.14, 2.8);
    crackGeo.rotateX(-Math.PI * 0.5);
    const manholeGeo = new THREE.CylinderGeometry(0.58, 0.58, 0.03, 12);
    const bayGeo = new THREE.PlaneGeometry(0.18, 2.6);
    bayGeo.rotateX(-Math.PI * 0.5);
    const arrowGeo = new THREE.ConeGeometry(0.55, 1.4, 3);
    arrowGeo.rotateX(-Math.PI * 0.5);

    const roadW = WORLD_CFG.roadWidth || 14;
    const laneOff = roadW * 0.25;
    let added = 0;
    const cap = 260;

    for (let i = 0; i < this.streetCoords.length && added < cap; i++) {
      const s = this.streetCoords[i];

      for (let j = 0; j < this.streetCoords.length && added < cap; j += 2) {
        const ix = this.streetCoords[j];
        const iz = s;

        const mh = new THREE.Mesh(manholeGeo, manholeMat);
        mh.position.set(ix + laneOff, 0.032, iz + laneOff);
        this.cityGroup.add(mh);
        added++;

        if (added < cap) {
          const patch = new THREE.Mesh(patchGeo, patchMat);
          patch.position.set(ix + 14, 0.031, iz - laneOff);
          patch.rotation.y = (i + j) * 0.35;
          this.cityGroup.add(patch);
          added++;
        }

        if (added < cap && (i + j) % 3 === 0) {
          const crack = new THREE.Mesh(crackGeo, crackMat);
          crack.position.set(ix - 16, 0.033, iz + laneOff);
          crack.rotation.z = 0.25;
          this.cityGroup.add(crack);
          added++;
        }
      }

      if (added < cap) {
        const bay = new THREE.Mesh(bayGeo, bayMat);
        bay.position.set(s + roadW * 0.5 - 1.2, 0.032, 0);
        this.cityGroup.add(bay);
        added++;
      }

      if (added < cap && i % 2 === 1) {
        const arr = new THREE.Mesh(arrowGeo, arrowMat);
        arr.position.set(s - laneOff, 0.034, -18);
        this.cityGroup.add(arr);
        added++;
      }
    }
  }

  _buildSkyDome() {
    if (!this.scene) return;
    if (this._skyDomeGroup) {
      this.scene.remove(this._skyDomeGroup);
    }

    const grp = new THREE.Group();
    grp.renderOrder = -1;

    const topCol = new THREE.Color(COLORS.skyDayTop ?? 0x38bdf8);
    const botCol = new THREE.Color(COLORS.fogDay ?? 0x93c5fd);

    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: topCol },
        bottomColor: { value: botCol },
        horizonColor: { value: new THREE.Color(COLORS.skyDayHorizon ?? COLORS.fogDay ?? 0x93c5fd) },
        sunDir: { value: new THREE.Vector3(0.4, 0.7, 0.5).normalize() }
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 bottomColor;
        uniform vec3 sunDir;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y * 1.4, 0.0, 1.0);
          vec3 lowToMid = mix(bottomColor, horizonColor, smoothstep(0.0, 0.35, h));
          vec3 col = mix(lowToMid, topColor, smoothstep(0.35, 1.0, h));
          float sunAmt = max(dot(dir, normalize(sunDir)), 0.0);
          col += vec3(1.0, 0.86, 0.62) * pow(sunAmt, 12.0) * 0.28;
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });

    this._skyUniforms = skyMat.uniforms;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(390, 24, 16), skyMat);
    dome.renderOrder = -1;
    grp.add(dome);

    const sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(14, 20),
      new THREE.MeshBasicMaterial({
        color: 0xfffbeb,
        fog: false,
        depthWrite: false
      })
    );
    sunDisc.position.set(140, 210, 120);
    sunDisc.lookAt(0, 0, 0);
    sunDisc.renderOrder = -1;
    grp.add(sunDisc);
    this._sunDisc = sunDisc;

    const moonDisc = new THREE.Mesh(
      new THREE.CircleGeometry(9, 20),
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0, fog: false, depthWrite: false })
    );
    moonDisc.position.set(-140, 180, -120);
    moonDisc.lookAt(0, 0, 0);
    moonDisc.renderOrder = -1;
    grp.add(moonDisc);
    this._moonDisc = moonDisc;

    const cCanvas = document.createElement('canvas');
    cCanvas.width = 128;
    cCanvas.height = 128;
    const cCtx = cCanvas.getContext('2d');
    const grad = cCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
    grad.addColorStop(0.6, 'rgba(255, 255, 255, 0.22)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    cCtx.fillStyle = grad;
    cCtx.fillRect(0, 0, 128, 128);
    const cloudTex = new THREE.CanvasTexture(cCanvas);
    cloudTex.colorSpace = THREE.SRGBColorSpace;

    const cloudMat = new THREE.SpriteMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      fog: false
    });

    const cloudCoords = [
      [-110, 125, -90],
      [95, 138, -120],
      [-140, 118, 85],
      [125, 132, 95]
    ];
    for (const [cx, cy, cz] of cloudCoords) {
      const sp = new THREE.Sprite(cloudMat);
      sp.position.set(cx, cy, cz);
      sp.scale.set(68, 28, 1);
      sp.renderOrder = -1;
      grp.add(sp);
    }

    this._skyDomeGroup = grp;
    this.scene.add(grp);
  }

  _buildOilDistrict() {
    const size = (SURVIVAL && SURVIVAL.oilDistrictSize) || 44;
    const targetBlock = this.blockCenters[this.blockCenters.length - 1] || {
      x: WORLD_CFG.halfSpan * 0.5,
      z: WORLD_CFG.halfSpan * 0.5
    };
    const group = new THREE.Group();
    group.position.set(targetBlock.x, 0, targetBlock.z);

    const padMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
    const tankMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.6 });
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45, metalness: 0.5 });
    const hazardMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

    const pad = new THREE.Mesh(new THREE.BoxGeometry(size, 0.25, size), padMat);
    pad.position.y = 0.125;
    pad.receiveShadow = true;
    group.add(pad);

    const tankOffsets = [[-10, -8, 4.2, 11], [8, -9, 4.8, 13], [-9, 9, 3.6, 8.5]];
    for (const [tx, tz, rad, h] of tankOffsets) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, h, 14), tankMat);
      tank.position.set(tx, 0.25 + h * 0.5, tz);
      tank.castShadow = true;
      group.add(tank);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(rad + 0.08, rad + 0.08, 0.5, 14), hazardMat);
      band.position.set(tx, 0.25 + h * 0.22, tz);
      group.add(band);
      this.colliders.push({
        minX: targetBlock.x + tx - rad,
        maxX: targetBlock.x + tx + rad,
        minZ: targetBlock.z + tz - rad,
        maxZ: targetBlock.z + tz + rad
      });
    }

    const pump = new THREE.Mesh(new THREE.BoxGeometry(4.5, 3.2, 4.5), pipeMat);
    pump.position.set(9, 1.85, 9);
    pump.castShadow = true;
    group.add(pump);

    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 18, 8), pipeMat);
    pipe.rotation.z = Math.PI * 0.5;
    pipe.position.set(0, 2.2, -8);
    group.add(pipe);

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 250, 58);
    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 32px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('OIL CO', 128, 34);
    const signTex = new THREE.CanvasTexture(canvas);
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 2.5),
      new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide })
    );
    signMesh.position.set(0, 6.5, size * 0.46);
    group.add(signMesh);

    const flood = new THREE.PointLight(0xffedd5, 1.4, 36);
    flood.position.set(0, 9, 0);
    group.add(flood);

    this.scene.add(group);
  }

  findNearestEnterableVehicle(x, z, maxDist = 11) {
    if (typeof x !== 'number' || typeof z !== 'number') return null;
    let best = null;
    let bestDist = maxDist;

    if (Array.isArray(this.trafficPool)) {
      for (let i = 0; i < this.trafficPool.length; i++) {
        const agent = this.trafficPool[i];
        const obj = agent && (agent.group || agent.mesh);
        if (!obj || !obj.position || obj.visible === false) continue;
        const d = Math.hypot(obj.position.x - x, obj.position.z - z);
        if (d < bestDist) {
          bestDist = d;
          best = { kind: 'traffic', agent, obj, typeKey: agent.typeKey || 'coupe', dist: d };
        }
      }
    }

    if (Array.isArray(this.policePool)) {
      for (let i = 0; i < this.policePool.length; i++) {
        const cop = this.policePool[i];
        const obj = cop && (cop.mesh || cop.group);
        if (!obj || !obj.position || obj.visible === false) continue;
        const d = Math.hypot(obj.position.x - x, obj.position.z - z);
        if (d < bestDist) {
          bestDist = d;
          best = { kind: 'police', agent: cop, obj, typeKey: 'police', dist: d };
        }
      }
    }

    return best;
  }

  _spawnPolice(wantedLevel = 0, playerPos = { x: 0, z: 0 }, onFoot = false) {
    if (!Array.isArray(this.policePool)) this.policePool = [];
    const targetCount = clamp(
      Math.floor(wantedLevel) - 1,
      0,
      3
    );
    while (this.policePool.length < targetCount) {
      const idx = this.policePool.length;
      const built = this._createVehicleMesh('police', 0x0f172a);
      const mesh = built.group || built;
      const angle = (idx / Math.max(1, targetCount)) * Math.PI * 2;
      const dist = onFoot ? (92 + idx * 10) : (34 + idx * 7);
      mesh.position.set(
        clamp((playerPos.x || 0) + Math.cos(angle) * dist, -WORLD_CFG.halfSpan + 4, WORLD_CFG.halfSpan - 4),
        0,
        clamp((playerPos.z || 0) + Math.sin(angle) * dist, -WORLD_CFG.halfSpan + 4, WORLD_CFG.halfSpan - 4)
      );
      this.scene.add(mesh);
      this.policePool.push({ mesh, heading: 0, speed: onFoot ? 10 : 26 });
    }
    while (this.policePool.length > targetCount) {
      const removed = this.policePool.pop();
      if (removed && removed.mesh) this.scene.remove(removed.mesh);
    }
  }

  _updatePolice(dt, playerPos = { x: 0, z: 0 }, wantedLevel = 0, onFoot = false) {
    this._spawnPolice(wantedLevel, playerPos, onFoot);
    if (!Array.isArray(this.policePool) || this.policePool.length === 0) return;
    const safeDt = Math.min(dt, 0.05);
    const px = playerPos.x || 0;
    const pz = playerPos.z || 0;
    const spanLimit = WORLD_CFG.halfSpan - 2;
    for (let i = 0; i < this.policePool.length; i++) {
      const cop = this.policePool[i];
      const pos = cop.mesh.position;
      const dx = px - pos.x;
      const dz = pz - pos.z;
      const dist = Math.hypot(dx, dz);
      const desiredHeading = Math.atan2(-dx, -dz);
      let diff = desiredHeading - cop.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      cop.heading += diff * Math.min(1, safeDt * 2.2);
      const baseSpeed = dist > 60 ? 12 : dist > 12 ? 18 + wantedLevel : 8;
      const targetSpeed = onFoot ? Math.min(baseSpeed, Math.min(10, 8 + wantedLevel * 0.5)) : baseSpeed;
      cop.speed = lerp(cop.speed, targetSpeed, safeDt * 2);
      pos.x = clamp(pos.x - Math.sin(cop.heading) * cop.speed * safeDt, -spanLimit, spanLimit);
      pos.z = clamp(pos.z - Math.cos(cop.heading) * cop.speed * safeDt, -spanLimit, spanLimit);
      cop.mesh.rotation.y = cop.heading;
    }
  }

  _buildTerrain() {
    if (!this.terrainGroup) {
      this.terrainGroup = new THREE.Group();
      this.scene.add(this.terrainGroup);
    }
    this.terrainGroup.clear();
  }




_buildGreenDistricts() {
    if (!this.cityGroup || !Array.isArray(this.blockCenters)) return;

    const grassMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.9 });
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.92 });
    const flowerMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.85 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.8 });
    const frondMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.75 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.7 });
    const winMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 });

    const yardGeo = new THREE.PlaneGeometry(WORLD_CFG.blockSize - 3, WORLD_CFG.blockSize - 3);
    yardGeo.rotateX(-Math.PI * 0.5);
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 3.2, 6);
    const leafGeo = new THREE.ConeGeometry(1.7, 3.6, 6);
    const palmTrunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 5.2, 6);
    const frondGeo = new THREE.ConeGeometry(2.1, 0.85, 5);
    const benchGeo = new THREE.BoxGeometry(1.8, 0.45, 0.65);
    const flowerGeo = new THREE.BoxGeometry(0.45, 0.25, 0.45);
    const houseBodyGeo = new THREE.BoxGeometry(5.6, 3.4, 5.2);
    const houseRoofGeo = new THREE.ConeGeometry(4.4, 2.2, 4);
    const houseWinGeo = new THREE.BoxGeometry(0.9, 0.8, 0.14);

    const maxIdx = Math.max(1, WORLD_CFG.blocksPerSide - 1);
    let placed = 0;

    for (let i = 0; i < this.blockCenters.length && placed < 260; i++) {
      if ((this.pizzaBlockKeys && this.pizzaBlockKeys.has(i)) || (this.fuelBlockKeys && this.fuelBlockKeys.has(i)) || i === this.landmarkBlockKey || (this.reservedBlockKeys && this.reservedBlockKeys.has(i))) continue;
      const b = this.blockCenters[i];
      const nx = b.bx / maxIdx;
      const nz = b.bz / maxIdx;

      const isReserved = (this.pizzaBlockKeys && this.pizzaBlockKeys.has(i)) || (this.fuelBlockKeys && this.fuelBlockKeys.has(i));
      if (isReserved) continue;

      const isBeach = nz > 0.72 && nx > 0.15 && nx < 0.85;
      const isSuburbs = !isBeach && nx < 0.75 && nz < 0.85 && (b.bx + b.bz) % 2 === 0;
      if (!isBeach && !isSuburbs) continue;

      const yard = new THREE.Mesh(yardGeo, isBeach ? sandMat : grassMat);
      yard.position.set(b.x, WORLD_CFG.sidewalkHeight + 0.03, b.z);
      yard.receiveShadow = true;
      this.cityGroup.add(yard);
      placed++;

      if (!isBeach) {
        const halfPlot = 6.2;
        const railH = 0.75;
        for (const [fx, fz, fw, fd] of [
          [0, -halfPlot, halfPlot * 2, 0.12],
          [0, halfPlot, halfPlot * 2, 0.12],
          [-halfPlot, 0, 0.12, halfPlot * 2],
          [halfPlot, 0, 0.12, halfPlot * 2]
        ]) {
          if (placed >= 258) break;
          const fenceRail = new THREE.Mesh(
            new THREE.BoxGeometry(fw, railH, fd),
            fenceMat
          );
          fenceRail.position.set(b.x + fx, WORLD_CFG.sidewalkHeight + railH * 0.5, b.z + fz);
          this.cityGroup.add(fenceRail);
          placed++;
        }
      }

      if (isBeach) {
        for (let p = 0; p < 3 && placed < 260; p++) {
          const px = b.x + randRange(-12, 12);
          const pz = b.z + randRange(-12, 12);
          const trunk = new THREE.Mesh(palmTrunkGeo, trunkMat);
          trunk.position.set(px, WORLD_CFG.sidewalkHeight + 2.6, pz);
          trunk.castShadow = true;
          this.cityGroup.add(trunk);

          const fronds = new THREE.Mesh(frondGeo, frondMat);
          fronds.position.set(px, WORLD_CFG.sidewalkHeight + 5.3, pz);
          fronds.castShadow = true;
          this.cityGroup.add(fronds);
          placed += 2;
        }
      } else {
        for (const [hx, hz] of [
          [-9.5, -8.5],
          [9.5, 8.5]
        ]) {
          if (placed >= 256) break;
          const house = new THREE.Group();
          house.position.set(b.x + hx, WORLD_CFG.sidewalkHeight, b.z + hz);

          const body = new THREE.Mesh(houseBodyGeo, wallMat);
          body.position.y = 1.7;
          body.castShadow = true;
          body.receiveShadow = true;
          house.add(body);

          const roof = new THREE.Mesh(houseRoofGeo, roofMat);
          roof.position.y = 4.5;
          roof.rotation.y = Math.PI * 0.25;
          roof.castShadow = true;
          house.add(roof);

          const win = new THREE.Mesh(houseWinGeo, winMat);
          win.position.set(0, 1.9, 2.64);
          house.add(win);

          this.cityGroup.add(house);
          this.colliders.push({
            minX: b.x + hx - 2.9,
            maxX: b.x + hx + 2.9,
            minZ: b.z + hz - 2.7,
            maxZ: b.z + hz + 2.7
          });
          placed += 3;
        }

        const tree = new THREE.Mesh(leafGeo, leafMat);
        tree.position.set(b.x + 8.5, WORLD_CFG.sidewalkHeight + 4.2, b.z - 8.5);
        tree.castShadow = true;
        this.cityGroup.add(tree);

        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.set(b.x + 8.5, WORLD_CFG.sidewalkHeight + 1.6, b.z - 8.5);
        this.cityGroup.add(trunk);

        const bench = new THREE.Mesh(benchGeo, benchMat);
        bench.position.set(b.x - 8.5, WORLD_CFG.sidewalkHeight + 0.25, b.z + 9.5);
        this.cityGroup.add(bench);

        const flower = new THREE.Mesh(flowerGeo, flowerMat);
        flower.position.set(b.x - 6.5, WORLD_CFG.sidewalkHeight + 0.14, b.z + 9.5);
        this.cityGroup.add(flower);
        placed += 4;
      }
    }
  }

  _buildDesertAirport() {
    if (!this.cityGroup) return;

    const span = WORLD_CFG.gridSpan || 560;
    const half = WORLD_CFG.halfSpan || span * 0.5;
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.94 });
    const cactusMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.75 });
    const tarmacMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const hangarMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6, metalness: 0.3 });
    const planeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.4 });

    const desertPad = new THREE.Mesh(new THREE.PlaneGeometry(96, 96), sandMat);
    desertPad.rotation.x = -Math.PI * 0.5;
    desertPad.position.set(-half + 48, 0.03, half - 48);
    desertPad.receiveShadow = true;
    this.cityGroup.add(desertPad);

    const cactusGeo = new THREE.CylinderGeometry(0.45, 0.55, 3.8, 7);
    for (let i = 0; i < 16; i++) {
      const c = new THREE.Mesh(cactusGeo, cactusMat);
      c.position.set(
        -half + 14 + (i % 4) * 20,
        1.9,
        half - 14 - Math.floor(i / 4) * 20
      );
      c.castShadow = true;
      this.cityGroup.add(c);
    }

    const ax = half - 54;
    const az = -half + 54;
    this.airportCenter = { x: ax, z: az };
    this.planes = [];
    const runway = new THREE.Mesh(new THREE.BoxGeometry(18, 0.08, 110), tarmacMat);
    runway.position.set(ax, 0.04, az);
    runway.receiveShadow = true;
    this.cityGroup.add(runway);

    for (let z = -42; z <= 42; z += 14) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 5.5), stripeMat);
      dash.rotation.x = -Math.PI * 0.5;
      dash.position.set(ax, 0.09, az + z);
      this.cityGroup.add(dash);
    }

    for (const hOff of [-30, 30]) {
      const hangar = new THREE.Mesh(new THREE.BoxGeometry(14, 7, 18), hangarMat);
      hangar.position.set(ax + 20, 3.5, az + hOff);
      hangar.castShadow = true;
      this.cityGroup.add(hangar);

      this.colliders.push({
        minX: ax + 13,
        maxX: ax + 27,
        minZ: az + hOff - 9,
        maxZ: az + hOff + 9
      });
    }

    const terminal = new THREE.Mesh(new THREE.BoxGeometry(24, 8, 14), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 }));
    terminal.position.set(ax - 28, 4, az + 40);
    terminal.castShadow = true;
    this.cityGroup.add(terminal);
    const termCanvas = document.createElement('canvas');
    termCanvas.width = 512;
    termCanvas.height = 96;
    const tCtx = termCanvas.getContext('2d');
    tCtx.fillStyle = '#0f172a';
    tCtx.fillRect(0, 0, 512, 96);
    tCtx.fillStyle = '#38bdf8';
    tCtx.font = '900 40px sans-serif';
    tCtx.textAlign = 'center';
    tCtx.textBaseline = 'middle';
    tCtx.fillText('AIRPORT', 256, 50);
    const termTex = new THREE.CanvasTexture(termCanvas);
    termTex.colorSpace = THREE.SRGBColorSpace;
    const termSign = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 2.2),
      new THREE.MeshBasicMaterial({ map: termTex, side: THREE.DoubleSide })
    );
    termSign.position.set(ax - 28, 9.4, az + 47.2);
    this.cityGroup.add(termSign);

    for (let p = 0; p < 2; p++) {
      const plane = new THREE.Group();
      const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 9.5, 10), planeMat);
      fuselage.rotation.x = Math.PI * 0.5;
      plane.add(fuselage);

      const wing = new THREE.Mesh(new THREE.BoxGeometry(11, 0.25, 2.2), planeMat);
      wing.position.set(0, 0.1, 0.5);
      plane.add(wing);

      const tail = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.2, 1.4), planeMat);
      tail.position.set(0, 0.3, 4.1);
      plane.add(tail);

      plane.position.set(ax - 2 + p * 4, 1.15, az - 18 + p * 36);
      this.cityGroup.add(plane);
      this.planes.push({ group: plane, home: { x: plane.position.x, z: plane.position.z } });
    }
  }

_buildFuelStation() {
    if (!this.cityGroup || typeof THREE === 'undefined') return;

    this.fuelStations = [];
    this.fuelStation = null;

    const baseY = WORLD_CFG.sidewalkHeight || 0;
    const forecourtMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.9, metalness: 0.05 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.35 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4, metalness: 0.3 });
    const colMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.75 });
    const pumpMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.3 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.7, transparent: true, opacity: 0.5 });
    const storeMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75, metalness: 0.15 });
    const binMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.75 });
    const stripMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    const bayMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

    this.fuelMarkerMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    const forecourtGeo = new THREE.BoxGeometry(24, 0.12, 24);
    const canopyGeo = new THREE.BoxGeometry(16, 0.55, 11);
    const stripGeo = new THREE.BoxGeometry(14.6, 0.12, 0.35);
    const colGeo = new THREE.CylinderGeometry(0.26, 0.3, 4.4, 10);
    const pumpGeo = new THREE.BoxGeometry(0.75, 1.55, 0.55);
    const screenGeo = new THREE.BoxGeometry(0.45, 0.24, 0.08);
    const storeGeo = new THREE.BoxGeometry(8.5, 3.6, 6.2);
    const winGeo = new THREE.BoxGeometry(6.8, 1.5, 0.12);
    const signGeo = new THREE.BoxGeometry(5.2, 0.95, 0.22);
    const bayGeo = new THREE.PlaneGeometry(3.2, 0.18);
    bayGeo.rotateX(-Math.PI * 0.5);
    const binGeo = new THREE.CylinderGeometry(0.32, 0.28, 0.85, 8);
    const ringGeo = new THREE.RingGeometry(2.6, 3.3, 24);
    ringGeo.rotateX(-Math.PI * 0.5);

    const signCanvas = document.createElement('canvas');
    signCanvas.width = 128;
    signCanvas.height = 64;
    const sCtx = signCanvas.getContext('2d');
    sCtx.fillStyle = '#0f172a';
    sCtx.fillRect(0, 0, 128, 64);
    sCtx.strokeStyle = '#facc15';
    sCtx.lineWidth = 4;
    sCtx.strokeRect(4, 4, 120, 56);
    sCtx.fillStyle = '#fef08a';
    sCtx.font = 'bold 22px sans-serif';
    sCtx.textAlign = 'center';
    sCtx.textBaseline = 'middle';
    sCtx.fillText('FUEL MART', 64, 34);
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });

    const blockIndices = Array.isArray(this.fuelBlockKeys) && this.fuelBlockKeys.length > 0
      ? this.fuelBlockKeys
      : [10, 42, 95, 160];

    for (let idx = 0; idx < blockIndices.length; idx++) {
      const bIdx = blockIndices[idx];
      const b = this.blockCenters && this.blockCenters[bIdx];
      if (!b) continue;

      const grp = new THREE.Group();
      grp.position.set(b.x, baseY, b.z);

      const court = new THREE.Mesh(forecourtGeo, forecourtMat);
      court.position.y = 0.06;
      court.receiveShadow = true;
      grp.add(court);

      const canopy = new THREE.Mesh(canopyGeo, canopyMat);
      canopy.position.set(0, 4.5, 2.5);
      canopy.castShadow = true;
      canopy.receiveShadow = true;
      grp.add(canopy);

      const fascia = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.24, 11.2), trimMat);
      fascia.position.set(0, 4.22, 2.5);
      grp.add(fascia);

      for (const zOff of [-1.8, 6.8]) {
        const lightStrip = new THREE.Mesh(stripGeo, stripMat);
        lightStrip.position.set(0, 4.18, zOff);
        grp.add(lightStrip);
      }

      for (const cx of [-5.2, 5.2]) {
        for (const cz of [-0.5, 5.5]) {
          const col = new THREE.Mesh(colGeo, colMat);
          col.position.set(cx, 2.2, cz);
          col.castShadow = true;
          grp.add(col);
        }
      }

      for (let p = 0; p < 4; p++) {
        const px = -4.5 + p * 3.0;
        const pz = 2.5;
        const pump = new THREE.Mesh(pumpGeo, pumpMat);
        pump.position.set(px, 0.85, pz);
        pump.castShadow = true;
        grp.add(pump);

        const disp = new THREE.Mesh(screenGeo, stripMat);
        disp.position.set(px, 1.25, pz + 0.3);
        grp.add(disp);

        const bay = new THREE.Mesh(bayGeo, bayMat);
        bay.position.set(px, 0.14, pz + 2.4);
        grp.add(bay);
      }

      const store = new THREE.Mesh(storeGeo, storeMat);
      store.position.set(0, 1.85, -7.2);
      store.castShadow = true;
      store.receiveShadow = true;
      grp.add(store);

      const win = new THREE.Mesh(winGeo, glassMat);
      win.position.set(0, 1.65, -4.02);
      grp.add(win);

      const signBoard = new THREE.Mesh(signGeo, signMat);
      signBoard.position.set(0, 4.15, -6.5);
      grp.add(signBoard);

      for (const bx of [-6.2, -5.2]) {
        const bin = new THREE.Mesh(binGeo, binMat);
        bin.position.set(bx, 0.52, -4.3);
        grp.add(bin);
      }

      const ring = new THREE.Mesh(ringGeo, this.fuelMarkerMat);
      ring.position.set(0, 0.16, 7.8);
      grp.add(ring);

      this.cityGroup.add(grp);
      const stationData = { x: b.x, z: b.z + 7.8, ring };
      this.fuelStations.push(stationData);
      if (!this.fuelStation) this.fuelStation = stationData;

      if (Array.isArray(this.colliders)) {
        this.colliders.push({ x: b.x, z: b.z - 7.2, halfW: 4.4, halfD: 3.2, height: 3.8 });
        for (const cx of [-5.2, 5.2]) {
          for (const cz of [-0.5, 5.5]) {
            this.colliders.push({ x: b.x + cx, z: b.z + cz, halfW: 0.4, halfD: 0.4, height: 4.5 });
          }
        }
      }
    }
  }

  _updateFuelStation(dt, playerPos = { x: 0, z: 0 }) {
    const list = (Array.isArray(this.fuelStations) && this.fuelStations.length)
      ? this.fuelStations
      : (this.fuelStation ? [this.fuelStation] : []);
    if (!list.length) return false;

    const radius = (typeof FUEL !== 'undefined' && FUEL.stationRadius) || 11;
    let nearest = null;
    let bestD = Infinity;
    for (const st of list) {
      const d = Math.hypot((playerPos.x || 0) - st.x, (playerPos.z || 0) - st.z);
      if (d < bestD) { bestD = d; nearest = st; }
    }
    const inside = bestD <= radius;

    if (this.fuelMarkerMat) {
      const pulse = 0.45 + 0.25 * Math.sin((this.time || 0) * (inside ? 9 : 3));
      this.fuelMarkerMat.color.setHex(inside ? 0x4ade80 : 0x22d3ee);
      this.fuelMarkerMat.opacity = pulse;
    }
    return inside;
  }

  

_buildRailway() {
    if (!this.cityGroup || typeof THREE === 'undefined') return;
    const coords = Array.isArray(this.streetCoords) && this.streetCoords.length >= 4
      ? this.streetCoords
      : [-180, -60, 60, 180];

    const i1 = Math.floor(coords.length * 0.25);
    const i2 = Math.floor(coords.length * 0.5);
    const i3 = Math.min(coords.length - 1, Math.floor(coords.length * 0.75));

    const cMin = coords[i1];
    const cMid = coords[i2];
    const cMax = coords[i3];

    this.trainLoop = [
      { x: cMin, z: cMin },
      { x: cMax, z: cMin },
      { x: cMax, z: cMax },
      { x: cMin, z: cMax }
    ];
    this.trainDistance = 0;
    this.railX = cMin;

    const railMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.75, roughness: 0.35 });
    const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 });
    const platformMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.7 });

    for (let e = 0; e < this.trainLoop.length; e++) {
      const a = this.trainLoop[e];
      const b = this.trainLoop[(e + 1) % this.trainLoop.length];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      const yaw = Math.atan2(dx, dz);
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;

      for (const offset of [-0.65, 0.65]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, len), railMat);
        rail.position.set(mx + Math.cos(yaw) * offset, 0.08, mz - Math.sin(yaw) * offset);
        rail.rotation.y = yaw;
        rail.receiveShadow = true;
        this.cityGroup.add(rail);
      }

      const sleeperCount = Math.max(4, Math.floor(len / 3.2));
      const sleeperGeo = new THREE.BoxGeometry(2.1, 0.08, 0.32);
      for (let s = 0; s <= sleeperCount; s++) {
        const t = s / sleeperCount;
        const sl = new THREE.Mesh(sleeperGeo, sleeperMat);
        sl.position.set(a.x + dx * t, 0.04, a.z + dz * t);
        sl.rotation.y = yaw;
        this.cityGroup.add(sl);
      }

      if (e === 0) {
        const plat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.55, 16), platformMat);
        plat.position.set(cMid + 2.4, 0.28, cMin);
        plat.castShadow = true;
        plat.receiveShadow = true;
        this.cityGroup.add(plat);
      }
    }
  }


  _buildTrain() {
    if (!this.scene) return;
    if (!this.trainGroup) {
      this.trainGroup = new THREE.Group();
      this.scene.add(this.trainGroup);
    }
    this.trainGroup.clear();
    this.trainCars = [];

    const count = (typeof TRAIN !== 'undefined' && TRAIN.carCount) || 4;
    const carLen = (typeof TRAIN !== 'undefined' && TRAIN.carLength) || 9;
    const halfSpan = WORLD_CFG.halfSpan || 260;
    this.trainZ = -halfSpan + 20;

    const locoMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.5 });
    const coachMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35, metalness: 0.4 });
    const winMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.8 });
    const noseMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.5 });

    const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.3, 12);
    wheelGeo.rotateZ(Math.PI * 0.5);

    for (let i = 0; i < count; i++) {
      const isEngine = i === 0;
      const carGrp = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 2.5, carLen),
        isEngine ? locoMat : coachMat
      );
      body.position.y = 1.45;
      body.castShadow = true;
      carGrp.add(body);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.25, carLen * 0.96), noseMat);
      roof.position.y = 2.8;
      carGrp.add(roof);

      const winGeo = new THREE.BoxGeometry(2.66, 0.65, 1.3);
      for (const wz of [-2.4, 0, 2.4]) {
        const win = new THREE.Mesh(winGeo, winMat);
        win.position.set(0, 1.85, wz);
        carGrp.add(win);
      }

      if (isEngine) {
        const nose = new THREE.Mesh(new THREE.ConeGeometry(1.45, 2.4, 4), noseMat);
        nose.rotation.x = Math.PI * 0.5;
        nose.rotation.z = Math.PI * 0.25;
        nose.position.set(0, 1.35, carLen * 0.5 + 1.0);
        carGrp.add(nose);

        const light = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xffffff })
        );
        light.position.set(0, 1.75, carLen * 0.5 + 1.8);
        carGrp.add(light);
      }

      const wheels = [];
      for (const wx of [-1.2, 1.2]) {
        for (const wz of [-carLen * 0.32, carLen * 0.32]) {
          const wm = new THREE.Mesh(wheelGeo, wheelMat);
          wm.position.set(wx, 0.45, wz);
          carGrp.add(wm);
          wheels.push(wm);
        }
      }

      this.trainGroup.add(carGrp);
      this.trainCars.push({ group: carGrp, wheels, index: i });
    }
  }

_trainPointAt(distance) {
    const loop = Array.isArray(this.trainLoop) ? this.trainLoop : [];
    if (loop.length < 2) {
      return { x: this.railX || 0, z: distance || 0, yaw: 0 };
    }

    const segs = [];
    let totalLen = 0;
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i];
      const b = loop[(i + 1) % loop.length];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      segs.push({ a, b, dx, dz, len, start: totalLen, end: totalLen + len });
      totalLen += len;
    }

    const d = ((distance % totalLen) + totalLen) % totalLen;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (d <= s.end || i === segs.length - 1) {
        const t = clamp((d - s.start) / s.len, 0, 1);
        return {
          x: s.a.x + s.dx * t,
          z: s.a.z + s.dz * t,
          yaw: Math.atan2(s.dx, s.dz)
        };
      }
    }
    return { x: loop[0].x, z: loop[0].z, yaw: 0 };
  }

  _updateTrain(dt = 0) {
    if (!Array.isArray(this.trainCars) || this.trainCars.length === 0) return;
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    const speed = (typeof TRAIN !== 'undefined' && typeof TRAIN.speed === 'number') ? TRAIN.speed : 16;
    const carSpacing = (typeof TRAIN !== 'undefined' && typeof TRAIN.carSpacing === 'number') ? TRAIN.carSpacing : 9.6;

    this.trainDistance = (typeof this.trainDistance === 'number' ? this.trainDistance : 0) + speed * safeDt;
    this.trainZ = this.trainDistance;

    for (let i = 0; i < this.trainCars.length; i++) {
      const carObj = this.trainCars[i];
      if (!carObj) continue;
      const pt = this._trainPointAt(this.trainDistance - i * carSpacing);
      if (carObj.position) {
        carObj.position.set(pt.x, 0.2, pt.z);
        carObj.rotation.y = pt.yaw;
      } else if (carObj.group) {
        carObj.group.position.set(pt.x, 0.2, pt.z);
        carObj.group.rotation.y = pt.yaw;
      }
    }

    if (Array.isArray(this.trainWheels)) {
      for (let i = 0; i < this.trainWheels.length; i++) {
        const w = this.trainWheels[i];
        if (w && w.rotation) {
          w.rotation.x += speed * safeDt * 1.4;
        }
      }
    }
  }


  _buildVehicleShop() {
    if (!this.scene) return;
    if (!this.shopGroup) {
      this.shopGroup = new THREE.Group();
      this.scene.add(this.shopGroup);
    }
    this.shopGroup.clear();

    const streets = Array.isArray(this.streetCoords) && this.streetCoords.length > 0 ? this.streetCoords : [0];
    const idx = Math.min(streets.length - 1, Math.max(0, Math.floor(streets.length * 0.35)));
    const sx = (streets[idx] || 0) + (WORLD_CFG.roadWidth || 14) * 0.5 + 11;
    const sz = (streets[idx] || 0) + (WORLD_CFG.roadWidth || 14) * 0.5 + 12;
    this.shopPosition = { x: sx, z: sz };

    const grp = new THREE.Group();
    grp.position.set(sx, 0, sz);

    const floorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.3 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.32,
      roughness: 0.1,
      metalness: 0.8
    });
    const padMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3, metalness: 0.6 });

    const floor = new THREE.Mesh(new THREE.BoxGeometry(20, 0.2, 14), floorMat);
    floor.position.y = 0.1;
    floor.receiveShadow = true;
    grp.add(floor);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(20, 4.5, 0.5), wallMat);
    backWall.position.set(0, 2.25, -6.75);
    backWall.castShadow = true;
    grp.add(backWall);

    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(19, 3.8, 0.2), glassMat);
    frontGlass.position.set(0, 1.9, 6.75);
    grp.add(frontGlass);

    this.colliders.push({
      minX: sx - 10.2,
      maxX: sx + 10.2,
      minZ: sz - 7.1,
      maxZ: sz - 6.4
    });

    const displayTypes = ['sports', 'muscle', 'bike'];
    displayTypes.forEach((tKey, i) => {
      const px = -5.5 + i * 5.5;
      const pz = 0.5;
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.0, 0.25, 16), padMat);
      pedestal.position.set(px, 0.32, pz);
      grp.add(pedestal);

      if (typeof this._createVehicleMesh === 'function') {
        const built = this._createVehicleMesh(tKey, 0xfacc15);
        const disp = built && built.group ? built.group : built;
        if (disp && disp.position) {
          disp.position.set(px, 0.45, pz);
          disp.rotation.y = 0.55;
          grp.add(disp);
        }
      }
    });

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#090d1a';
    ctx.fillRect(0, 0, 512, 96);
    ctx.strokeStyle = '#00f5d4';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 504, 88);
    ctx.fillStyle = '#00f5d4';
    ctx.font = '900 36px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CITY MOTORS', 256, 50);

    const signTex = new THREE.CanvasTexture(canvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 2.1),
      new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide })
    );
    sign.position.set(0, 5.4, 6.85);
    grp.add(sign);

    this.scene.add(grp);
  }

  _updateTaxiMarker(dt) {
    if (!this.scene) return;
    const safeDt = Math.min(dt, 0.05);

    if (!this.taxiTarget) {
      if (this.taxiMarker) {
        this.taxiMarker.visible = false;
      }
      return;
    }

    if (!this.taxiMarker) {
      const geo = new THREE.CylinderGeometry(3.2, 3.2, 2.6, 20, 1, true);
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      this.taxiMarker = new THREE.Mesh(geo, mat);
      this.scene.add(this.taxiMarker);
    }

    this.taxiMarker.visible = true;
    this.taxiMarker.position.set(this.taxiTarget.x || 0, 1.35, this.taxiTarget.z || 0);
    this.taxiMarker.rotation.y += safeDt * 2.2;
    if (this.taxiMarker.material) {
      this.taxiMarker.material.opacity = 0.35 + 0.2 * Math.sin((this.time || 0) * 6);
    }
  }
// Note: Call this._buildRailway(), this._buildTrain(), and this._buildVehicleShop() at the end of buildCity(); call this._updateTrain(dt) and this._updateTaxiMarker(dt) inside update().

  _addStreetDetails() {
    if (!this.cityGroup || !Array.isArray(this.streetCoords) || this.streetCoords.length === 0) return;

    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.7 });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfbbf24,
      emissiveIntensity: 1.1,
      roughness: 0.2
    });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.85 });
    const foliageMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.78 });
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 });
    const shelterMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.5 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.35,
      roughness: 0.1,
      metalness: 0.8
    });
    const binMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.65 });
    const cwMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });

    const poleGeo = new THREE.CylinderGeometry(0.08, 0.12, 5.6, 8);
    const bulbGeo = new THREE.SphereGeometry(0.24, 8, 8);
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 2.4, 6);
    const crownGeo = new THREE.ConeGeometry(1.35, 2.8, 6);
    const benchGeo = new THREE.BoxGeometry(1.7, 0.42, 0.6);
    const roofGeo = new THREE.BoxGeometry(3.4, 0.2, 1.8);
    const postGeo = new THREE.BoxGeometry(0.14, 2.6, 0.14);
    const paneGeo = new THREE.BoxGeometry(3.0, 1.8, 0.08);
    const binGeo = new THREE.BoxGeometry(0.62, 0.9, 0.62);
    const cwGeo = new THREE.PlaneGeometry(0.55, 2.4);
    cwGeo.rotateX(-Math.PI * 0.5);

    const roadW = WORLD_CFG.roadWidth || 14;
    const edgeOffset = roadW * 0.5 + 1.1;
    let count = 0;

    for (let i = 0; i < this.streetCoords.length && count < 180; i++) {
      const s = this.streetCoords[i];

      for (let j = 0; j < this.streetCoords.length && count < 180; j += 2) {
        const ix = this.streetCoords[j];
        const iz = s;

        for (const [dx, dz] of [
          [-1, -1],
          [1, 1]
        ]) {
          const cw = new THREE.Mesh(cwGeo, cwMat);
          cw.position.set(ix + dx * 1.4, 0.035, iz + dz * (roadW * 0.5 + 1.4));
          this.cityGroup.add(cw);
          count++;
        }

        const lx = ix + edgeOffset;
        const lz = iz + 12;
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.set(lx, 2.8, lz);
        pole.castShadow = true;
        this.cityGroup.add(pole);

        const bulb = new THREE.Mesh(bulbGeo, bulbMat);
        bulb.position.set(lx - 0.35, 5.6, lz);
        this.cityGroup.add(bulb);
        count += 2;
      }

      if (i % 2 === 0) {
        const tx = s + edgeOffset;
        const tz = 0;
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.set(tx, 1.2, tz);
        trunk.castShadow = true;
        this.cityGroup.add(trunk);

        const crown = new THREE.Mesh(crownGeo, foliageMat);
        crown.position.set(tx, 3.4, tz);
        crown.castShadow = true;
        this.cityGroup.add(crown);

        const bench = new THREE.Mesh(benchGeo, benchMat);
        bench.position.set(tx + 0.3, 0.21, tz + 5.5);
        this.cityGroup.add(bench);

        const bin = new THREE.Mesh(binGeo, binMat);
        bin.position.set(tx + 0.35, 0.45, tz + 7.2);
        this.cityGroup.add(bin);
        count += 4;
      }

      if (i === Math.floor(this.streetCoords.length * 0.5)) {
        const bx = s + edgeOffset + 0.4;
        const bz = -16;
        const shelter = new THREE.Group();
        shelter.position.set(bx, 0, bz);

        const bRoof = new THREE.Mesh(roofGeo, shelterMat);
        bRoof.position.y = 2.65;
        bRoof.castShadow = true;
        shelter.add(bRoof);

        for (const px of [-1.4, 1.4]) {
          const p = new THREE.Mesh(postGeo, shelterMat);
          p.position.set(px, 1.3, 0);
          shelter.add(p);
        }

        const pane = new THREE.Mesh(paneGeo, glassMat);
        pane.position.set(0, 1.25, -0.75);
        shelter.add(pane);

        this.cityGroup.add(shelter);
        count += 4;
      }
    }
  }

_buildNaturalHomes() {
    if (!this.cityGroup || !Array.isArray(this.blockCenters)) return;

    const pastelColors = [0xfde68a, 0xfbcfe8, 0xbfdbfe, 0xdbf4ff, 0xfef3c7, 0xd8b4fe];
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.72 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.48 });
    const chimneyMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.85 });
    const yardMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.9 });
    const driveMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
    const flowerMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    const winGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.65,
      roughness: 0.25
    });

    const yardGeo = new THREE.PlaneGeometry(12.5, 12.5);
    yardGeo.rotateX(-Math.PI * 0.5);
    const driveGeo = new THREE.PlaneGeometry(3.2, 6.2);
    driveGeo.rotateX(-Math.PI * 0.5);
    const wallGeo = new THREE.BoxGeometry(5.8, 3.5, 5.2);
    const gableSlopeGeo = new THREE.BoxGeometry(4.2, 0.24, 5.5);
    const chimneyGeo = new THREE.BoxGeometry(0.65, 1.9, 0.65);
    const porchGeo = new THREE.BoxGeometry(5.8, 0.3, 1.6);
    const colGeo = new THREE.CylinderGeometry(0.12, 0.12, 2.5, 6);
    const flowerGeo = new THREE.BoxGeometry(1.2, 0.26, 0.26);
    const winGeo = new THREE.BoxGeometry(0.95, 0.85, 0.14);
    const fenceRailGeo = new THREE.BoxGeometry(12.2, 0.14, 0.12);

    const maxIdx = Math.max(1, WORLD_CFG.blocksPerSide - 1);
    let built = 0;

    for (let i = 0; i < this.blockCenters.length && built < 130; i++) {
      if ((this.pizzaBlockKeys && this.pizzaBlockKeys.has(i)) || (this.fuelBlockKeys && this.fuelBlockKeys.has(i)) || i === this.landmarkBlockKey || (this.reservedBlockKeys && this.reservedBlockKeys.has(i))) continue;
      const b = this.blockCenters[i];
      const nx = b.bx / maxIdx;
      const nz = b.bz / maxIdx;
      if (nx > 0.58 || nz > 0.72) continue;

      const facadeMat = new THREE.MeshStandardMaterial({
        color: pastelColors[i % pastelColors.length],
        roughness: 0.62
      });

      const plots = [
        [-10.2, -9.5],
        [10.2, -9.5],
        [-10.2, 9.5],
        [10.2, 9.5]
      ];

      for (const [hx, hz] of plots) {
        if (built >= 130) break;
        const home = new THREE.Group();
        home.position.set(b.x + hx, WORLD_CFG.sidewalkHeight, b.z + hz);

        const yard = new THREE.Mesh(yardGeo, yardMat);
        yard.position.y = 0.03;
        yard.receiveShadow = true;
        home.add(yard);

        const drive = new THREE.Mesh(driveGeo, driveMat);
        drive.position.set(1.6, 0.04, 3.2);
        drive.receiveShadow = true;
        home.add(drive);

        const wall = new THREE.Mesh(wallGeo, facadeMat);
        wall.position.y = 1.78;
        wall.castShadow = true;
        wall.receiveShadow = true;
        home.add(wall);

        const slopeL = new THREE.Mesh(gableSlopeGeo, roofMat);
        slopeL.position.set(-1.35, 4.35, 0);
        slopeL.rotation.z = 0.52;
        slopeL.castShadow = true;
        home.add(slopeL);

        const slopeR = new THREE.Mesh(gableSlopeGeo, roofMat);
        slopeR.position.set(1.35, 4.35, 0);
        slopeR.rotation.z = -0.52;
        slopeR.castShadow = true;
        home.add(slopeR);

        const chimney = new THREE.Mesh(chimneyGeo, chimneyMat);
        chimney.position.set(1.6, 4.85, -1.2);
        home.add(chimney);

        const porch = new THREE.Mesh(porchGeo, trimMat);
        porch.position.set(0, 0.18, 3.1);
        home.add(porch);

        for (const cx of [-2.2, 2.2]) {
          const col = new THREE.Mesh(colGeo, trimMat);
          col.position.set(cx, 1.42, 3.65);
          home.add(col);
        }

        for (const wx of [-1.5, 1.5]) {
          const win = new THREE.Mesh(winGeo, winGlowMat);
          win.position.set(wx, 2.0, 2.64);
          home.add(win);
        }

        const flowers = new THREE.Mesh(flowerGeo, flowerMat);
        flowers.position.set(-1.5, 1.42, 2.68);
        home.add(flowers);

        const fence = new THREE.Mesh(fenceRailGeo, trimMat);
        fence.position.set(0, 0.75, 6.0);
        home.add(fence);

        this.cityGroup.add(home);
        built++;
      }
    }
  }

_decorateBuildings() {
    if (!this.cityGroup || !Array.isArray(this.blockCenters)) return;

    const acMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.45, metalness: 0.5 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.7 });
    const tankMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.8 });
    const antMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 });
    const neonMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.15,
      roughness: 0.2
    });
    const warmWinMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.85,
      roughness: 0.25
    });

    const acGeo = new THREE.BoxGeometry(1.15, 0.85, 0.75);
    const balconyGeo = new THREE.BoxGeometry(3.6, 0.22, 1.2);
    const railGeo = new THREE.BoxGeometry(3.6, 0.75, 0.12);
    const tankGeo = new THREE.CylinderGeometry(1.3, 1.3, 2.2, 10);
    const antGeo = new THREE.CylinderGeometry(0.05, 0.09, 5.2, 6);
    const neonGeo = new THREE.BoxGeometry(4.6, 0.65, 0.25);
    const stripGeo = new THREE.BoxGeometry(5.2, 0.45, 0.16);

    const maxIdx = Math.max(1, WORLD_CFG.blocksPerSide - 1);
    let added = 0;

    for (let i = 0; i < this.blockCenters.length && added < 140; i++) {
      if ((this.pizzaBlockKeys && this.pizzaBlockKeys.has(i)) || (this.fuelBlockKeys && this.fuelBlockKeys.has(i)) || i === this.landmarkBlockKey || (this.reservedBlockKeys && this.reservedBlockKeys.has(i))) continue;
      const b = this.blockCenters[i];
      const nx = b.bx / maxIdx;
      const nz = b.bz / maxIdx;
      if (nx < 0.2 || nx > 0.85 || nz < 0.2 || nz > 0.85) continue;

      const frontZ = b.z + WORLD_CFG.blockSize * 0.25;

      const balcony = new THREE.Mesh(balconyGeo, railMat);
      balcony.position.set(b.x - 2.5, 6.2, frontZ);
      this.cityGroup.add(balcony);

      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.set(b.x - 2.5, 6.65, frontZ + 0.52);
      this.cityGroup.add(rail);

      const ac = new THREE.Mesh(acGeo, acMat);
      ac.position.set(b.x + 2.8, 7.1, frontZ);
      this.cityGroup.add(ac);

      const winStrip = new THREE.Mesh(stripGeo, warmWinMat);
      winStrip.position.set(b.x, 9.4, frontZ + 0.06);
      this.cityGroup.add(winStrip);

      added += 4;

      if (i % 2 === 0 && added < 138) {
        const sign = new THREE.Mesh(neonGeo, neonMat);
        sign.position.set(b.x, 3.8, frontZ + 0.35);
        this.cityGroup.add(sign);

        const tank = new THREE.Mesh(tankGeo, tankMat);
        tank.position.set(b.x + 3.2, 19.5, b.z - 2.0);
        this.cityGroup.add(tank);
        added += 2;
      }

      if (i % 3 === 0 && added < 139) {
        const ant = new THREE.Mesh(antGeo, antMat);
        ant.position.set(b.x - 3.5, 21.0, b.z);
        this.cityGroup.add(ant);
        added += 1;
      }
    }
  }

  getColliders() {
    return this.colliders;
  }
}

export default World;