import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import anime from 'animejs';
import { WORLD_CFG, CAR_CFG, SPEED_LEVELS, FLIGHT, COLORS, INPUT, SURVIVAL, FUEL, PIZZA, TRAIN, TAXI, SHOP, VEHICLE_TYPES, MISSION_LIST, LEVEL_TITLES, LEVEL_AREAS, RADIO_STATIONS, WEAPONS, ENEMIES, ACTS, STORY_NPCS, TERRITORIES, SAFEHOUSE, clamp, lerp } from './config.js';
import Car from './car.js';
import World from './world.js';
import Effects from './effects.js';
import { CityStorage } from './cityStorage.js';
import { AudioManager } from './audio.js';

export class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.minimapCanvas = document.getElementById('minimap');
    this.minimapCtx = this.minimapCanvas ? this.minimapCanvas.getContext('2d') : null;
    this.menuOverlay = document.getElementById('menu-overlay');
    this.goButton = document.getElementById('go-button');

    this.speedEl = document.getElementById('hud-speed-big');
    this.timeEl = document.getElementById('hud-time');
    this.coinsEl = document.getElementById('hud-coins');

    this.state = 'menu';
    this.elapsedTime = 0;
    this.displayedCoins = 0;
    this.profile = CityStorage.get();
    this.coins = this.profile.coins || 0;
    this.level = this.profile.level || 1;
    this.ownedVehicles = (this.profile.ownedVehicles || ['sedan']).slice();
    this.currentVehicle = this.profile.currentVehicle || 'sedan';
    this.controlLayout = this.profile.layout || 'compact';
    this.speedLevel = this.profile.speedLevel ?? 1;
    this.faresCompleted = this.profile.faresCompleted || 0;
    this.taxiLevel = this.profile.taxiLevel || 0;
    this.taxiGarage = this.profile.taxiGarage || 0;
    this.taxiDrivers = this.profile.taxiDrivers || 0;
    this.activeMission = null;
    this._missionFilter = 'story';   // JOB panel starts with story only
    this.radioStation = 0;           // in-car radio station index
    this.throttleLevel = 0;
    this.onFoot = false;
    this.player = { x: 0, y: 0, z: 0, heading: 0, health: 100, mesh: null };
    this.weapon = 'fists';
    this.dualWield = Boolean(this.profile.dualWield);
    this.candyQty = this.profile.candyQty || 0;
    this.candyAvg = this.profile.candyAvg || 0;
    this.movieOwned = Boolean(this.profile.movieOwned);
    this.moviePromo = this.profile.moviePromo || 0;
    this._movieTimer = 0;
    this.ammo = { fists: Infinity, pistol: 12, smg: 45, rifle: 8 };
    this._fireCooldown = 0;
    this._recoil = 0;
    this._aimPitch = 0;
    this._lastKillMeta = {};
    this.enemies = [];
    this._enemyRespawnTimer = 0;
    this.combatKills = 0;
    this.flightMode = false;
    this.flightAltitude = 0;
    this.rideMode = null;
    this.rideVehicle = null;
    this.planeRide = null;
    this.health = SURVIVAL.maxHealth;
    this._lastCrashTime = -999;
    this._lastCarPos = null;
    this._distanceAccum = 0;
    this.collisionCooldown = 0;
    this._pedHitCooldown = 0;
    this._tollCooldown = 0;
    this._fpsFrames = 0;
    this._fpsTimer = 0;
    this._fps = 0;
    this._autoQualityDone = false;
    this._qualityManual = false;
    this.paused = false;
    this._missionVehicleRestore = null;
    // Step 78: validate mission registry once at startup (non-fatal)
    this._missionListIssues = this._validateMissionList();
    if (this._missionListIssues.length && typeof console !== 'undefined' && console.warn) {
      console.warn('[missions] registry issues:', this._missionListIssues);
    }
    this.showFps = false;
    this.catMesh = null;
    this.catPhase = 0;
    this.catCooldown = 0;
    this.properties = this.profile.properties || { apartment: 0, store: 0, carpark: 0 };
    this.territories = this.profile.territories || {};
    this.safehouseOwned = Boolean(this.profile.safehouseOwned);
    this.armor = this.profile.armor || 0;
    this.reserveAmmo = this.profile.reserveAmmo || { pistol: 60, smg: 180, rifle: 40 };
    this._reloadTimer = 0;
    this.aiming = false;
    this._playerHitCooldown = 0;

    this.keys = new Set();
    this.audio = new AudioManager();
    this.padInput = { left: false, right: false, gas: false, brake: false, nos: false };
    this._padPrev = {};
    this.touchInput = {
      left: false,
      right: false,
      gas: false,
      brake: false,
      nos: false,
      flyThrottle: false,
      footSteer: 0,
      footMove: 0
    };

    this._initScene();
    this.car = new Car(this.scene);
    if (typeof this.car.setSpeedLevel === 'function') this.car.setSpeedLevel(this.speedLevel);
    this.world = new World(this.scene, this.sunLight);
    if (this.car && Array.isArray(this.world.elevatedSurfaces)) {
      this.car.elevatedSurfaces = this.world.elevatedSurfaces;
      this.car.world = this.world;
    }
    // Start in an open downtown intersection, not under the flyover deck.
    this.spawnPoint = this.safehouseOwned
      ? { x: SAFEHOUSE.x, z: SAFEHOUSE.z, heading: -Math.PI * 0.5 }
      : { x: 116, z: 116, heading: -Math.PI * 0.5 };
    if (typeof this.world.setSafehouseOwned === 'function') this.world.setSafehouseOwned(this.safehouseOwned);
    if (this.car && this.car.group) {
      this.car.group.position.set(this.spawnPoint.x, 0, this.spawnPoint.z);
      this.car.heading = this.spawnPoint.heading;
      this.car.group.rotation.y = this.spawnPoint.heading;
    }
    this.world.onHorn = (x, z) => {
      if (this.audio && typeof this.audio.horn === 'function') this.audio.horn();
      if (typeof this.world.scatterPeds === 'function') this.world.scatterPeds(x, z, 10, 2.2);
    };
    this.collectedPackages = new Set(Array.isArray(this.profile.packages) ? this.profile.packages : []);
    this.world.setCollectedPackages(this.collectedPackages);
    this.world.onCollectible = (i) => this._collectPackage(i);
    if (typeof this.world.setTerritories === 'function') this.world.setTerritories(this.territories);
    this.effects = new Effects(this.scene, this.camera, this.sunLight);

    this._bindEvents();
    this._applyLayoutPreset(this.controlLayout || 'compact');
    this._updateHud();
    this._updateMinimap();

    this.lastTime = performance.now();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(COLORS.skyDayTop);
    this.scene.fog = new THREE.FogExp2(COLORS.fogDay, WORLD_CFG.fogDensity);

    const width = window.innerWidth || 1280;
    const height = window.innerHeight || 720;

    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.4, 900);
    this.camera.position.set(
      CAR_CFG.cameraOffset.x,
      CAR_CFG.cameraOffset.y,
      CAR_CFG.cameraOffset.z
    );

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas || undefined,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.28;

    this.composer = null;
    this._bloomPass = null;
    try {
      const res = new THREE.Vector2(Math.max(1, width * 0.5), Math.max(1, height * 0.5));
      const composer = new EffectComposer(this.renderer);
      composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      composer.setSize(width, height);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloomPass = new UnrealBloomPass(res, 0.35, 0.4, 0.85);
      composer.addPass(bloomPass);
      this.composer = composer;
      this._bloomPass = bloomPass;
    } catch (_e) {
      this.composer = null;
      this._bloomPass = null;
    }

    if ('useLegacyLights' in this.renderer) {
      this.renderer.useLegacyLights = false;
    }
    this._setQuality(this.profile.quality || 'med', true);

    if (!this.canvas && this.renderer.domElement) {
      document.body.appendChild(this.renderer.domElement);
    }

    this.hemiLight = new THREE.HemisphereLight(0xbfe3ff, 0x64748b, 1.25);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4e0, 1.65);
    this.sunLight.position.set(60, 95, 50);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 260;
    const d = 90;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
  }

  _bindEvents() {
    window.addEventListener('resize', () => {
      const w = window.innerWidth || 1280;
      const h = window.innerHeight || 720;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      const rotEl = document.getElementById('rotate-overlay');
      if (rotEl) {
        const isPortraitPhone = h > w && Boolean(this.isTouch || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches));
        rotEl.style.display = isPortraitPhone ? 'flex' : 'none';
      }
    });

    const allMappedCodes = new Set([
      ...(INPUT.forward || []),
      ...(INPUT.backward || []),
      ...(INPUT.left || []),
      ...(INPUT.right || []),
      ...(INPUT.nos || [])
    ]);

    window.addEventListener('keydown', (e) => {
      if (allMappedCodes.has(e.code)) {
        e.preventDefault();
      }
      const wasDown = this.keys.has(e.code);
      this.keys.add(e.code);
      if (wasDown) return;
      if (e.code === 'KeyM') {
        const on = this.audio.toggle();
        if (typeof this._toast === 'function') this._toast(on ? 'SOUND ON' : 'SOUND OFF', 1000);
      } else if (e.code === 'KeyH') {
        this.audio.horn();
        if (this.world && typeof this.world.scatterPeds === 'function' && this.car) {
          const p = this.car.getPosition ? this.car.getPosition() : { x: 0, z: 0 };
          this.world.scatterPeds(p.x, p.z, 18, 2.8);
          let near = null;
          let bestD = 12;
          for (const ped of (this.world.pedPool || [])) {
            if (!ped || !ped.root || ped.waiting || ped.boarding) continue;
            const d = Math.hypot(ped.root.position.x - p.x, ped.root.position.z - p.z);
            if (d < bestD) { bestD = d; near = ped; }
          }
          if (near && typeof this.world.showPedSpeech === 'function') {
            this.world.showPedSpeech(near, 'WATCH OUT!');
          }
        }
      } else if (e.code === 'KeyT') {
        this.taxiMode = !this.taxiMode;
        if (!this.taxiMode) {
          this._clearJobActors();
          this.taxiPassenger = null;
          this.taxiPickupPoint = null;
          if (typeof this._clearFareMarker === 'function') this._clearFareMarker();
          if (this.world) this.world.taxiTarget = null;
        } else if (typeof this._startFare === 'function') {
          this._startFare();
        }
        this._updateHud();
      } else if (e.code === 'KeyB') {
        const panel = document.getElementById('shop-panel-vehicles');
        if (panel) panel.classList.toggle('hidden');
      } else if (e.code === 'KeyG') {
        const panel = document.getElementById('garage-panel');
        if (panel) panel.classList.toggle('hidden');
      } else if (e.code === 'KeyN') {
        this._useMetro();
      } else if (e.code === 'KeyI') {
        if (this._inShop) this._exitShop();
        else this._enterShop();
      } else if (e.code === 'KeyY') {
        this._talkNearestNpc();
      } else if (e.code === 'KeyK') {
        this._useMonorail();
      } else if (e.code === 'KeyC') {
        this._petCat();
      } else if (e.code === 'KeyR') {
        this._reload();
      } else if (e.code === 'KeyZ' && this.onFoot) {
        this.aiming = !this.aiming;
        const cross = document.getElementById('crosshair');
        if (cross) cross.classList.toggle('hidden', !this.aiming);
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyF') this.touchInput.flyThrottle = false;
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.touchInput.left = false;
      this.touchInput.right = false;
      this.touchInput.gas = false;
      this.touchInput.brake = false;
      this.touchInput.nos = false;
      this.touchInput.flyThrottle = false;
      this.touchInput.footSteer = 0;
      this.touchInput.footMove = 0;
    });

    const touchMap = [
      { id: 'touch-left', key: 'left' },
      { id: 'touch-right', key: 'right' },
      { id: 'touch-gas', key: 'gas' },
      { id: 'touch-brake', key: 'brake' },
      { id: 'touch-nos', key: 'nos' },
    ];

    for (const item of touchMap) {
      const el = document.getElementById(item.id);
      if (!el) continue;

      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try {
          el.setPointerCapture(e.pointerId);
        } catch (_) {}
        this.touchInput[item.key] = true;
      });

      const release = (e) => {
        e.preventDefault();
        this.touchInput[item.key] = false;
        if (el.hasPointerCapture && el.hasPointerCapture(e.pointerId)) {
          try {
            el.releasePointerCapture(e.pointerId);
          } catch (_) {}
        }
      };

      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('lostpointercapture', () => {
        this.touchInput[item.key] = false;
      });
    }

    if (this.goButton) {
      this.goButton.addEventListener('click', () => {
        this.audio.ensure();
        this.audio.resume();
        this.startGame();
      });
    }

    document.querySelectorAll('[data-vehicle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vType = btn.getAttribute('data-vehicle');
        if (!vType) return;
        const freeTypes = typeof VEHICLE_TYPES !== 'undefined' ? Object.keys(VEHICLE_TYPES) : [];
        if (!freeTypes.includes(vType)) return;
        if (!this.ownedVehicles) this.ownedVehicles = ['sedan'];
        let unlocked = false;
        if (!this.ownedVehicles.includes(vType)) {
          this.ownedVehicles.push(vType);
          unlocked = true;
        }
        CityStorage.unlockVehicle(vType);
        this.currentVehicle = vType;
        if (this.car && this.car.group) this.car.group.visible = true;
        if (this.car && typeof this.car.setVehicleType === 'function') {
          this.car.setVehicleType(vType);
        }
        const isHeliChoice = vType === 'helicopter' || vType === 'army_helicopter' || vType === 'mini_chopper';
        {
          this.flightMode = isHeliChoice;
          this.throttleLevel = 0;
          this.flightAltitude = 0;
          this._flightVel = 0;
          this._flightYawRate = 0;
          if (this.car) {
            if (!isHeliChoice) this.car.rotors = [];
            if (this.car.chassis && this.car.chassis.position) {
              this.car.chassis.position.y = 0;
              this.car.chassis.rotation.x = 0;
              this.car.chassis.rotation.z = 0;
            }
            if (this.car.group && this.car.group.position) this.car.group.position.y = 0;
          }
        }
        const savedColor = CityStorage.get().vehicleColors[vType];
        if (typeof savedColor === 'number' && this.car && typeof this.car.setBodyColor === 'function') {
          this.car.setBodyColor(savedColor);
        }
        if (typeof this._toast === 'function') {
          this._toast(unlocked && vType === 'bike' ? 'BIKE UNLOCKED - PRESS GAS TO RIDE'
            : unlocked ? `${vType.toUpperCase()} UNLOCKED - READY TO DRIVE`
            : `${vType.toUpperCase()} SELECTED`);
        }
        this._updateHud();
      });
    });

    document.querySelectorAll('#shop-panel-vehicles [data-category]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', (e) => {
        e.preventDefault();
        const cat = tabBtn.getAttribute('data-category') || 'all';
        document.querySelectorAll('#shop-panel-vehicles [data-category]').forEach((b) => {
          b.classList.toggle('active', b === tabBtn);
        });
        document.querySelectorAll('#shop-panel-vehicles [data-vehicle]').forEach((vBtn) => {
          const vCat = vBtn.getAttribute('data-category') || '';
          const show = cat === 'all' || vCat === cat;
          vBtn.style.display = show ? '' : 'none';
        });
      });
    });

    document.querySelectorAll('[data-color]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const hex = Number(btn.getAttribute('data-color'));
        if (!Number.isFinite(hex)) return;
        if (this.car && typeof this.car.setBodyColor === 'function') this.car.setBodyColor(hex);
        CityStorage.setVehicleColor(this.currentVehicle, hex);
        document.querySelectorAll('[data-color]').forEach((b) => b.classList.toggle('active', b === btn));
        this._toast('COLOUR APPLIED', 1400);
      });
    });



    const repairBtn = document.querySelector('[data-repair]');
    if (repairBtn) {
      repairBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const dmg = this.car && typeof this.car.damage === 'number' ? this.car.damage : 0;
        if (dmg <= 0) {
          if (typeof this._toast === 'function') this._toast('NO DAMAGE TO REPAIR', 1300);
          return;
        }
        if ((this.coins || 0) < 200) {
          if (typeof this._toast === 'function') this._toast('NEED $200 FOR REPAIRS', 1500);
          return;
        }
        this.coins -= 200;
        if (typeof this.car.repairVehicle === 'function') this.car.repairVehicle();
        if (typeof CityStorage.save === 'function') CityStorage.save({ coins: this.coins });
        if (typeof this._toast === 'function') this._toast('VEHICLE REPAIRED', 1400);
        this._updateHud();
      });
    }
    const sellBtn = document.querySelector('[data-sell]');
    if (sellBtn) {
      sellBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const vk = this.currentVehicle || 'sedan';
        if (vk === 'sedan') {
          if (typeof this._toast === 'function') this._toast('CANNOT SELL YOUR FIRST RIDE', 1400);
          return;
        }
        const price = (typeof SHOP !== 'undefined' && SHOP.prices && SHOP.prices[vk]) || 250;
        const payout = Math.max(100, Math.round(price * 0.4));
        this.coins = (this.coins || 0) + payout;
        this.ownedVehicles = (this.ownedVehicles || []).filter((v) => v !== vk);
        this.currentVehicle = 'sedan';
        if (this.car && typeof this.car.setVehicleType === 'function') this.car.setVehicleType('sedan');
        if (typeof CityStorage.save === 'function') CityStorage.save({ coins: this.coins, ownedVehicles: this.ownedVehicles, currentVehicle: 'sedan' });
        if (typeof this._toast === 'function') this._toast(`SOLD ${vk.toUpperCase()} +$${payout}`, 1700);
        this._updateHud();
      });
    }

    const armorBtn = document.querySelector('[data-armor]');
    if (armorBtn) {
      armorBtn.addEventListener('click', () => {
        if ((this.coins || 0) < 600 || this.armor >= 100) {
          if (typeof this._toast === 'function') this._toast(this.armor >= 100 ? 'ARMOUR FULL' : 'NEED $600', 1400);
          return;
        }
        this.coins -= 600;
        this.armor = Math.min(100, this.armor + 50);
        if (typeof CityStorage.save === 'function') CityStorage.save({ coins: this.coins, armor: this.armor });
        if (typeof this._toast === 'function') this._toast(`BODY ARMOUR ${this.armor}/100`, 1600);
      });
    }
    const ammoBtn = document.querySelector('[data-ammo]');
    if (ammoBtn) {
      ammoBtn.addEventListener('click', () => {
        if ((this.coins || 0) < 200) {
          if (typeof this._toast === 'function') this._toast('NEED $200', 1400);
          return;
        }
        this.coins -= 200;
        this.reserveAmmo.pistol += 60;
        this.reserveAmmo.smg += 180;
        this.reserveAmmo.rifle += 40;
        if (typeof CityStorage.save === 'function') CityStorage.save({ coins: this.coins, reserveAmmo: this.reserveAmmo });
        if (typeof this._toast === 'function') this._toast('RESERVE AMMO RESTOCKED', 1600);
      });
    }
    const dualBtn = document.querySelector('[data-dual]');
    if (dualBtn) {
      dualBtn.addEventListener('click', () => {
        if (this.dualWield) {
          if (typeof this._toast === 'function') this._toast('DUAL WIELD OWNED', 1400);
          return;
        }
        if ((this.coins || 0) < 1500) {
          if (typeof this._toast === 'function') this._toast('NEED $1500', 1400);
          return;
        }
        this.coins -= 1500;
        this.dualWield = true;
        if (typeof CityStorage.save === 'function') CityStorage.save({ coins: this.coins, dualWield: true });
        if (typeof this._toast === 'function') this._toast('DUAL WIELD UNLOCKED', 1600);
        if (typeof this._updateHud === 'function') this._updateHud();
      });
    }

    document.querySelectorAll('[data-property]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const kind = btn.getAttribute('data-property');
        const costs = { apartment: 3000, store: 5000, carpark: 4000 };
        const cost = costs[kind] || 3000;
        if ((this.coins || 0) < cost) {
          if (typeof this._toast === 'function') this._toast(`NEED $${cost}`, 1500);
          return;
        }
        this.properties[kind] = (this.properties[kind] || 0) + 1;
        this.coins -= cost;
        if (typeof CityStorage.save === 'function') {
          CityStorage.save({ coins: this.coins, properties: this.properties });
        }
        if (this.world && typeof this.world.setProperties === 'function') this.world.setProperties(this.properties);
        if (typeof this._toast === 'function') this._toast(`${kind.toUpperCase()} BOUGHT - INCOME UP`, 1800);
        this._updateHud();
      });
    });

    document.querySelectorAll('[data-company]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const kind = btn.getAttribute('data-company');
        const cost = kind === 'garage' ? 2000 : 800;
        if ((this.coins || 0) < cost) {
          if (typeof this._toast === 'function') this._toast(`NEED $${cost}`, 1500);
          return;
        }
        const patch = { coins: (this.coins || 0) - cost };
        if (kind === 'garage') {
          this.taxiGarage += 1;
          patch.taxiGarage = this.taxiGarage;
        } else {
          if (this.taxiDrivers >= 8) {
            if (typeof this._toast === 'function') this._toast('MAX 8 DRIVERS', 1500);
            return;
          }
          this.taxiDrivers += 1;
          patch.taxiDrivers = this.taxiDrivers;
        }
        if (typeof CityStorage.save === 'function') CityStorage.save(patch);
        this.coins = patch.coins;
        if (typeof this._toast === 'function') this._toast(kind === 'garage' ? 'GARAGE BOUGHT' : 'DRIVER HIRED', 1600);
        this._updateHud();
      });
    });

    document.querySelectorAll('[data-upgrade]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const kind = btn.getAttribute('data-upgrade');
        if (kind !== 'taxi') return;
        const cost = 400 * ((this.taxiLevel || 0) + 1);
        if ((this.coins || 0) < cost) {
          if (typeof this._toast === 'function') this._toast(`NEED $${cost} FOR METER UPGRADE`, 1500);
          return;
        }
        this.coins -= cost;
        this.taxiLevel = (this.taxiLevel || 0) + 1;
        if (typeof CityStorage.save === 'function') CityStorage.save({ taxiLevel: this.taxiLevel, coins: this.coins });
        btn.textContent = `UPGRADE METER - $${400 * (this.taxiLevel + 1)}`;
        if (typeof this._toast === 'function') this._toast(`TAXI METER LV ${this.taxiLevel} - FARES +15%`, 1800);
        this._updateHud();
      });
    });

    document.querySelectorAll('[data-part]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const part = btn.getAttribute('data-part');
        if (!part || !this.car || typeof this.car.setPart !== 'function') return;
        this.partFlags = this.partFlags || {};
        const next = !this.partFlags[part];
        this.partFlags[part] = next;
        this.car.setPart(part, next);
        btn.textContent = `${part.toUpperCase()}: ${next ? 'ON' : 'OFF'}`;
        btn.classList.toggle('active', next);
        if (typeof CityStorage.save === 'function') CityStorage.save({ partFlags: this.partFlags });
        this._toast(`${part.toUpperCase()} ${next ? 'FITTED' : 'REMOVED'}`, 1300);
      });
    });

    const flyBtn = document.getElementById('touch-fly');
    if (flyBtn) {
      flyBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const labels = (typeof FLIGHT !== 'undefined' && Array.isArray(FLIGHT.throttleLabels))
          ? FLIGHT.throttleLabels
          : ['IDLE', 'LOW', 'MED', 'HIGH'];
        this.throttleLevel = ((typeof this.throttleLevel === 'number' ? this.throttleLevel : 0) + 1) % labels.length;
        if (this.throttleLevel > 0) {
          this.flightMode = true;
        }
        if (typeof this._toast === 'function') {
          this._toast(`ROTOR THROTTLE: ${labels[this.throttleLevel]}`, 1400);
        }
        if (typeof this._updateHud === 'function') {
          this._updateHud();
        }
      });
    }
    const footBtn = document.getElementById('touch-foot');
    if (footBtn) {
      footBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.onFoot && typeof this._exitFoot === 'function') this._exitFoot();
        else if (typeof this._enterFoot === 'function') this._enterFoot();
      });
    }

    const rideBtn = document.getElementById('touch-ride');
    if (rideBtn) {
      rideBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (typeof this._tryRide === 'function') this._tryRide();
      });
    }

    const metroBtn = document.getElementById('touch-metro');
    if (metroBtn) metroBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); this._useMetro(); });
    const enterBtn = document.getElementById('touch-enter');
    if (enterBtn) {
      enterBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this._inShop) this._exitShop();
        else this._enterShop();
      });
    }

    document.querySelectorAll('[data-fps]').forEach((btn) => {
      btn.onclick = () => {
        this.showFps = !this.showFps;
        btn.textContent = `FPS COUNTER: ${this.showFps ? 'ON' : 'OFF'}`;
        const chip = document.getElementById('hud-fps');
        if (chip) chip.classList.toggle('hidden', !this.showFps);
      };
    });
    document.querySelectorAll('[data-quality]').forEach((btn) => {
      btn.onclick = () => this._setQuality(btn.getAttribute('data-quality'));
    });

    // (weapon button now opens the gun store; shooting is on touch-fire)
    const safeBtn = document.getElementById('touch-safe');
    if (safeBtn) safeBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); this._useSafehouse(); });
    const safebuy = document.querySelector('[data-safehouse]');
    if (safebuy) {
      safebuy.addEventListener('click', () => {
        if (this.safehouseOwned || (this.coins || 0) < SAFEHOUSE.cost) {
          if (typeof this._toast === 'function') this._toast(this.safehouseOwned ? 'SAFE HOUSE OWNED' : `NEED $${SAFEHOUSE.cost}`, 1500);
          return;
        }
        this.coins -= SAFEHOUSE.cost;
        this.safehouseOwned = true;
        if (typeof CityStorage.save === 'function') CityStorage.save({ coins: this.coins, safehouseOwned: true });
        if (this.world && typeof this.world.setSafehouseOwned === 'function') this.world.setSafehouseOwned(true);
        this.spawnPoint = { x: SAFEHOUSE.x, z: SAFEHOUSE.z, heading: -Math.PI * 0.5 };
        if (typeof this._toast === 'function') this._toast('SAFE HOUSE BOUGHT - RESPAWN MOVED', 2000);
        this._updateHud();
      });
    }

    const levelContinue = document.getElementById('level-continue');
    if (levelContinue) {
      levelContinue.addEventListener('click', () => {
        const overlay = document.getElementById('level-overlay');
        if (overlay) overlay.classList.add('hidden');
        this.paused = false;
      });
    }

    const talkBtn = document.getElementById('touch-talk');
    if (talkBtn) talkBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); this._talkNearestNpc(); });
    const monoBtn = document.getElementById('touch-monorail');
    if (monoBtn) monoBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); this._useMonorail(); });
    const dialogueNext = document.getElementById('dialogue-next');
    if (dialogueNext) dialogueNext.addEventListener('click', () => this._advanceDialogue());
    const dialogueClose = document.getElementById('dialogue-close');
    if (dialogueClose) {
      dialogueClose.addEventListener('click', () => {
        const panel = document.getElementById('dialogue-panel');
        if (panel) panel.classList.add('hidden');
        this._dialogueNpc = null;
      });
    }

    document.querySelectorAll('[data-finish]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const order = ['gloss', 'matte', 'metallic'];
        const cur = this.profile.finish || 'gloss';
        const next = order[(order.indexOf(cur) + 1) % order.length];
        this.profile.finish = next;
        if (this.car && typeof this.car.setFinish === 'function') this.car.setFinish(next);
        if (typeof CityStorage.save === 'function') CityStorage.save({ finish: next });
        if (typeof this._toast === 'function') this._toast(`FINISH: ${next.toUpperCase()}`, 1300);
        this._updateHud();
      });
    });

    const gunBtn = document.getElementById('touch-weapon');
    // Part C+: full-map button
    const fullmapBtn = document.getElementById('touch-fullmap');
    if (fullmapBtn) fullmapBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (typeof this._openFullMap === 'function') this._openFullMap(); });
    const bribeBtn = document.getElementById('touch-bribe');
    if (bribeBtn) bribeBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (typeof this._bribeCops === 'function') this._bribeCops(); });
    const radioBtn = document.getElementById('touch-radio');
    if (radioBtn) radioBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (typeof this._cycleRadio === 'function') this._cycleRadio(); });
    if (gunBtn) {
      gunBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const panel = document.getElementById('gun-store-panel');
        if (panel) panel.classList.toggle('hidden');
      });
    }

    const garageBtn = document.getElementById('touch-garage');
    if (garageBtn) {
      garageBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const panel = document.getElementById('garage-panel');
        if (panel) panel.classList.toggle('hidden');
      });
    }

    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const id = btn.getAttribute('data-close');
        const panel = id ? document.getElementById(id) : null;
        if (panel) panel.classList.add('hidden');
      });
    });

    const fireBtn = document.getElementById('touch-fire');
    // mobile pitch controls feed _aimPitch (clamped; default 0 = old behavior)
    const pitchDownBtn = document.getElementById('touch-pitch-down');
    const pitchUpBtn = document.getElementById('touch-pitch-up');
    if (pitchDownBtn) pitchDownBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); this._aimPitch = clamp((this._aimPitch || 0) - 0.2, -1.2, 1.2); });
    if (pitchUpBtn) pitchUpBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); this._aimPitch = clamp((this._aimPitch || 0) + 0.2, -1.2, 1.2); });
    // Step 94 (mobile fix): touch AIM toggle, same behavior as KeyZ
    const aimBtn = document.getElementById('touch-aim');
    if (aimBtn) {
      aimBtn.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        this.aiming = !this.aiming;
        const cross = document.getElementById('crosshair');
        if (cross) cross.classList.toggle('hidden', !this.aiming);
        aimBtn.classList.toggle('aiming', this.aiming);
        if (typeof this._updateHud === 'function') this._updateHud();
      });
    }
    if (fireBtn) {
      fireBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (typeof this._shoot === 'function') this._shoot();
      });
    }
    const dodgeBtn = document.getElementById('touch-dodge');
    if (dodgeBtn) dodgeBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (typeof this._tryDodge === 'function') this._tryDodge(''); });
    const jumpBtn = document.getElementById('touch-jump');
    if (jumpBtn) jumpBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (typeof this._tryJump === 'function') this._tryJump(); });

    document.querySelectorAll('[data-weapon]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.weapon;
        if (!key || typeof WEAPONS === 'undefined' || !WEAPONS[key]) return;
        const spec = WEAPONS[key];
        const prof = (typeof CityStorage !== 'undefined' && CityStorage.get) ? CityStorage.get() : {};
        const coins = typeof prof.coins === 'number' ? prof.coins : (this.coins || 0);
        const owned = Array.isArray(prof.ownedWeapons) ? prof.ownedWeapons.slice() : ['fists'];

        if (!owned.includes(key) && (spec.price || 0) > 0) {
          if (coins < spec.price) {
            if (typeof this._toast === 'function') this._toast('NOT ENOUGH CASH', 1300);
            return;
          }
          if (typeof CityStorage !== 'undefined' && typeof CityStorage.addCoins === 'function') {
            CityStorage.addCoins(-spec.price);
          }
          owned.push(key);
        }

        this.weapon = key;
        if (this.ammo && key !== 'fists') {
          this.ammo[key] = spec.ammo || 12;
        }
        if (typeof CityStorage !== 'undefined' && typeof CityStorage.save === 'function') {
          CityStorage.save({ ownedWeapons: owned, currentWeapon: key });
        }
        if (typeof CityStorage !== 'undefined' && CityStorage.get) this.coins = CityStorage.get().coins;
        if (typeof this._toast === 'function') this._toast(`EQUIPPED ${key.toUpperCase()}`, 1300);
        if (typeof this._updateHud === 'function') this._updateHud();
      });
    });

    document.querySelectorAll('[data-spawn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vKey = btn.dataset.spawn === 'current' ? (this.currentVehicle || 'coupe') : btn.dataset.spawn;
        if (!this.car || typeof this.car.setVehicleType !== 'function') return;
        this.car.setVehicleType(vKey);
        const base = this.onFoot && this.player
          ? { x: this.player.x + Math.sin(this.player.heading || 0) * 3, z: this.player.z + Math.cos(this.player.heading || 0) * 3 }
          : (this.car.chassis && this.car.chassis.position ? this.car.chassis.position : { x: 0, z: 0 });
        if (this.car.chassis && this.car.chassis.position) {
          this.car.group.position.set(base.x || 0, 0, base.z || 0);
        }
        if (typeof this._toast === 'function') this._toast(`SPAWNED ${vKey.toUpperCase()}`, 1400);
      });
    });

    const footDial = document.getElementById('foot-dial');
    const footKnob = document.getElementById('foot-knob');
    if (footDial) {
      let activePointerId = null;
      const updateFootDial = (clientX, clientY) => {
        const rect = footDial.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const maxR = Math.max(24, rect.width * 0.42);
        const dx = clientX - cx;
        const dy = clientY - cy;
        const dist = Math.hypot(dx, dy);
        const clampedDist = Math.min(dist, maxR);
        const angle = Math.atan2(dy, dx);
        const kx = Math.cos(angle) * clampedDist;
        const ky = Math.sin(angle) * clampedDist;
        const nx = clamp(kx / maxR, -1, 1);
        const ny = clamp(-ky / maxR, -1, 1);
        this.touchInput.footSteer = Math.abs(nx) < 0.12 ? 0 : -nx;
        this.touchInput.footMove = Math.abs(ny) < 0.14 ? 0 : ny;
        if (footKnob) {
          footKnob.style.transform = `translate(calc(-50% + ${kx.toFixed(1)}px), calc(-50% + ${ky.toFixed(1)}px))`;
        }
      };
      const resetFootDial = () => {
        activePointerId = null;
        this.touchInput.footSteer = 0;
        this.touchInput.footMove = 0;
        if (footKnob) footKnob.style.transform = 'translate(-50%, -50%)';
      };
      footDial.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        activePointerId = e.pointerId;
        try { footDial.setPointerCapture(e.pointerId); } catch (_) {}
        footDial.classList.add('active');
        updateFootDial(e.clientX, e.clientY);
      });
      footDial.addEventListener('pointermove', (e) => {
        if (activePointerId !== e.pointerId) return;
        e.preventDefault();
        updateFootDial(e.clientX, e.clientY);
      });
      footDial.addEventListener('pointerup', (e) => {
        if (activePointerId !== e.pointerId) return;
        e.preventDefault();
        footDial.classList.remove('active');
        resetFootDial();
      });
      footDial.addEventListener('pointercancel', () => {
        footDial.classList.remove('active');
        resetFootDial();
      });
    }

    const missionBtn = document.getElementById('touch-missions');
    if (missionBtn) {
      missionBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (typeof this._openMissions === 'function') this._openMissions();
      });
    }
    const deliveryBtn = document.getElementById('touch-delivery');
    if (deliveryBtn) {
      deliveryBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.deliveryMode && this.deliveryMode.active) {
          if (typeof this._stopContinuousDelivery === 'function') this._stopContinuousDelivery();
          if (typeof this._toast === 'function') this._toast('DELIVERY MODE OFF', 1500);
        } else {
          if (typeof this._startContinuousDelivery === 'function') this._startContinuousDelivery();
          if (typeof this._toast === 'function') this._toast('DELIVERY MODE ON', 1500);
        }
        this._updateHud();
      });
    }

    const missionCloseBtn = document.getElementById('mission-close-button');
    if (missionCloseBtn) {
      missionCloseBtn.addEventListener('click', () => {
        const panel = document.getElementById('mission-panel');
        if (panel) panel.classList.add('hidden');
      });
    }

    const helpBtn = document.getElementById('help-button');
    if (helpBtn) {
      helpBtn.addEventListener('click', () => {
        const panel = document.getElementById('help-panel');
        if (panel) panel.classList.remove('hidden');
      });
    }

    const settingsBtn = document.getElementById('settings-button');
    if (settingsBtn) {
      settingsBtn.addEventListener('click', () => {
        if (typeof this._openSettings === 'function') this._openSettings();
        const panel = document.getElementById('settings-panel');
        if (panel) panel.classList.remove('hidden');
      });
    }

    const resumeBtn = document.getElementById('resume-button');
    if (resumeBtn) {
      resumeBtn.addEventListener('click', () => { this._togglePause(false); });
    }

    // Step 81: HOME + two-tap QUIT + ESC
    const pauseHome = document.getElementById('pause-home');
    if (pauseHome) pauseHome.addEventListener('click', (e) => { e.preventDefault(); this._goHome(); });
    const pauseQuit = document.getElementById('pause-quit');
    if (pauseQuit) pauseQuit.addEventListener('click', (e) => { e.preventDefault(); this._requestQuit(); });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' || e.key === 'Escape') { e.preventDefault(); if (this.state === 'play') this._togglePause(); }
    });
    // auto-pause when the tab/window loses focus
    document.addEventListener('visibilitychange', () => { if (document.hidden) this._togglePause(true); });
    window.addEventListener('blur', () => { if (this.state === 'play') this._togglePause(true); });

    const touchTaxi = document.getElementById('touch-taxi');
    if (touchTaxi) {
      touchTaxi.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.taxiMode = !this.taxiMode;
        if (!this.taxiMode) {
          this._clearJobActors();
          this.taxiPassenger = null;
          this.taxiPickupPoint = null;
          if (typeof this._clearFareMarker === 'function') this._clearFareMarker();
          if (this.world) this.world.taxiTarget = null;
        } else if (typeof this._startFare === 'function') {
          this._startFare();
        }
        this._updateHud();
      });
    }

    const touchShop = document.getElementById('touch-shop');
    if (touchShop) {
      touchShop.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const shopPanel = document.getElementById('shop-panel-vehicles');
        if (shopPanel) shopPanel.classList.toggle('hidden');
      });
    }

    const shopClose = document.getElementById('shop-close');
    if (shopClose) {
      shopClose.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const shopPanel = document.getElementById('shop-panel-vehicles');
        if (shopPanel) shopPanel.classList.add('hidden');
      });
    }

    const touchPause = document.getElementById('touch-pause');
    if (touchPause) {
      touchPause.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this._togglePause();
      });
    }

    const touchSpeed = document.getElementById('touch-speed');
    if (touchSpeed) {
      touchSpeed.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.speedLevel = ((this.speedLevel || 0) + 1) % SPEED_LEVELS.length;
        if (this.car && typeof this.car.setSpeedLevel === 'function') {
          this.car.setSpeedLevel(this.speedLevel);
        }
        CityStorage.save({ speedLevel: this.speedLevel });
        this._updateHud();
        if (typeof this._toast === 'function') {
          this._toast(`SPEED ${SPEED_LEVELS[this.speedLevel].label}`, 1400);
        }
      });
    }

    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyP') {
        this._togglePause();
      }
    if (e.code === 'KeyF' && !e.repeat) {
      const labels = (typeof FLIGHT !== 'undefined' && Array.isArray(FLIGHT.throttleLabels))
        ? FLIGHT.throttleLabels
        : ['IDLE', 'LOW', 'MED', 'HIGH'];
      this.throttleLevel = ((typeof this.throttleLevel === 'number' ? this.throttleLevel : 0) + 1) % labels.length;
      if (this.throttleLevel > 0) {
        this.flightMode = true;
      }
      if (typeof this._toast === 'function') {
        this._toast(`ROTOR THROTTLE: ${labels[this.throttleLevel]}`, 1400);
      }
      if (typeof this._updateHud === 'function') {
        this._updateHud();
      }
    }
      if (e.code === 'KeyV') {
        const btn = document.getElementById('touch-speed');
        if (btn) btn.click();
      }
      if (e.code === 'KeyE') {
        this._tryRide();
      }
      if (e.code === 'Digit3') {
        this._cycleRadio();
      }
      if (e.code === 'Space' && this.onFoot) {
        this._tryJump();
      }
    });
  }

  _applyLayoutPreset(preset = 'compact') {
    const valid = ['compact', 'large', 'xl', 'left', 'right'];
    const chosen = valid.includes(preset) ? preset : 'compact';
    this.controlLayout = chosen;
    if (document.body) {
      document.body.dataset.layout = chosen;
    }
    CityStorage.setLayout(chosen);
  }

  _openSettings() {
    let saved = this.controlLayout;
    if (!saved) {
      try {
        saved = localStorage.getItem('meow_open_city_layout') || 'compact';
      } catch (_) {
        saved = 'compact';
      }
    }
    this._applyLayoutPreset(saved);
    const panel = document.getElementById('settings-panel');
    if (panel) panel.classList.remove('hidden');

    panel?.querySelectorAll('[data-layout]').forEach((btn) => {
      btn.onclick = () => {
        this._applyLayoutPreset(btn.getAttribute('data-layout'));
      };
    });
    panel?.querySelectorAll('[data-quality]').forEach((btn) => {
      btn.onclick = () => this._setQuality(btn.getAttribute('data-quality'));
    });
    panel?.querySelectorAll('[data-fps]').forEach((btn) => {
      btn.onclick = () => {
        this.showFps = !this.showFps;
        btn.textContent = `FPS COUNTER: ${this.showFps ? 'ON' : 'OFF'}`;
        const chip = document.getElementById('hud-fps');
        if (chip) chip.classList.toggle('hidden', !this.showFps);
      };
    });
  }

  _setQuality(level = 'high', silent = false) {
    const chosen = ['low', 'med', 'high'].includes(level) ? level : 'high';
    this.quality = chosen;
    // A non-silent call comes from the settings buttons, i.e. an explicit user
    // choice - the auto-downgrade probe must never override it afterwards.
    if (!silent) this._qualityManual = true;
    if (this.world) this.world._gameQuality = chosen;
    this._qualityBloom = chosen === 'low' ? 0 : (chosen === 'med' ? 0.35 : 1);
    if (this.renderer) {
      const dpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;
      this.renderer.setPixelRatio(chosen === 'low' ? 1 : (chosen === 'med' ? Math.min(dpr, 1.25) : Math.min(dpr, 2)));
      if (this.renderer.shadowMap) this.renderer.shadowMap.enabled = chosen !== 'low';
    }
    if (this._bloomPass) this._bloomPass.strength *= this._qualityBloom;
    if (this.world && this.world.rainPoints && this.world.rainPoints.geometry) {
      const total = this.world.rainPoints.geometry.attributes.position.count || 700;
      this.world.rainPoints.geometry.setDrawRange(0, chosen === 'low' ? Math.min(180, total) : (chosen === 'med' ? Math.min(400, total) : total));
    }
    if (this.world && Array.isArray(this.world.pedPool)) {
      for (let i = 0; i < this.world.pedPool.length; i++) {
        const ped = this.world.pedPool[i];
        if (!ped || !ped.root) continue;
        ped.root.visible = chosen === 'low' ? (i % 3 === 0) : (chosen === 'med' ? (i % 2 === 0) : true);
      }
    }
    if (typeof CityStorage.save === 'function') CityStorage.save({ quality: chosen });
    if (!silent && typeof this._toast === 'function') this._toast(`QUALITY: ${chosen.toUpperCase()}`, 1400);
  }

  _closeSettings() {
    const panel = document.getElementById('settings-panel');
    if (panel) panel.classList.add('hidden');
  }

  startGame() {
    this.state = 'play';
    this.taxiMode = false;
    this.taxiPassenger = null;
    this.taxiEarnings = 0;
    const profile = CityStorage.get();
    this.coins = profile.coins || 0;
    this.properties = profile.properties || { apartment: 0, store: 0, carpark: 0 };
    this.territories = profile.territories || {};
    this.safehouseOwned = Boolean(profile.safehouseOwned);
    if (this.world && typeof this.world.setTerritories === 'function') this.world.setTerritories(this.territories);
    if (this.world && typeof this.world.setSafehouseOwned === 'function') this.world.setSafehouseOwned(this.safehouseOwned);
    this.spawnPoint = this.safehouseOwned
      ? { x: SAFEHOUSE.x, z: SAFEHOUSE.z, heading: -Math.PI * 0.5 }
      : { x: 116, z: 116, heading: -Math.PI * 0.5 };
    const ownedZones = Object.values(this.territories).filter((v) => v === 'player').length;
    const turfIncome = Math.floor(Math.max(0, Math.min((Date.now() - (profile.lastPlayed || Date.now())) / 1000, 8 * 3600)) / 60) * ownedZones * 8;
    if (turfIncome > 0) {
      this.coins += turfIncome;
      CityStorage.save({ coins: this.coins });
      if (typeof this._toast === 'function') this._toast(`TERRITORY INCOME +$${turfIncome}`, 2000);
    }
    if (this.world && typeof this.world.setProperties === 'function') this.world.setProperties(this.properties);
    const propAway = Math.max(0, Math.min((Date.now() - (profile.lastPlayed || Date.now())) / 1000, 8 * 3600));
    const propRate = (this.properties.apartment || 0) * 12 + (this.properties.store || 0) * 20 + (this.properties.carpark || 0) * 15;
    const propIncome = Math.floor(propAway / 60) * propRate;
    if (propIncome > 0) {
      this.coins += propIncome;
      CityStorage.save({ coins: this.coins });
      if (typeof this._toast === 'function') this._toast(`PROPERTY INCOME +$${propIncome}`, 2200);
    }
    this.taxiGarage = profile.taxiGarage || 0;
    this.taxiDrivers = profile.taxiDrivers || 0;
    const awaySec = Math.max(0, Math.min((Date.now() - (profile.lastPlayed || Date.now())) / 1000, 8 * 3600));
    const passiveRate = this.taxiDrivers * 3 + this.taxiGarage * 5;
    const passive = Math.floor(awaySec / 30) * passiveRate;
    if (passive > 0) {
      this.coins += passive;
      CityStorage.save({ coins: this.coins, lastPlayed: Date.now() });
      if (typeof this._toast === 'function') this._toast(`TAXI COMPANY INCOME +$${passive}`, 2200);
    }
    this.level = profile.level || 1;
    this.faresCompleted = profile.faresCompleted || 0;
    this.activeMission = null;
    this.rideMode = null;
    this.rideVehicle = null;
    this.planeRide = null;
    this._clearPizzaMarker();
    this.pizzaJob = null;
    if (this.rideMode) this.car.group.visible = true;
    this.rideMode = null;
    this.rideVehicle = null;
    this.planeRide = null;
    this.ownedVehicles = Array.isArray(profile.ownedVehicles) && profile.ownedVehicles.length
      ? profile.ownedVehicles.slice() : ['sedan'];
    this.currentVehicle = this.ownedVehicles.includes(profile.currentVehicle) ? profile.currentVehicle : 'sedan';
    this.speedLevel = typeof profile.speedLevel === 'number' ? profile.speedLevel : this.speedLevel;
    if (this.car && typeof this.car.setSpeedLevel === 'function') {
      this.car.setSpeedLevel(this.speedLevel);
    }
    if (this.car && typeof this.car.setVehicleType === 'function') {
      this.car.setVehicleType(this.currentVehicle);
    }
    const startColor = profile.vehicleColors && profile.vehicleColors[this.currentVehicle];
    if (typeof startColor === 'number' && this.car && typeof this.car.setBodyColor === 'function') {
      this.car.setBodyColor(startColor);
    }
    if (profile.finish && typeof this.car.setFinish === 'function') this.car.setFinish(profile.finish);
    this.partFlags = profile.partFlags || {};
    if (this.car && typeof this.car.setPart === 'function') {
      for (const [part, on] of Object.entries(this.partFlags)) this.car.setPart(part, Boolean(on));
    }
    this.health = SURVIVAL.maxHealth;
    this._lastCarPos = null;
    if (typeof FUEL !== 'undefined') this.fuel = FUEL.startAmount ?? FUEL.max ?? 100;
    if (this.menuOverlay) {
      this.menuOverlay.style.display = 'none';
      this.menuOverlay.classList.add('hidden');
    }
    anime({
      targets: this.camera.position,
      y: [CAR_CFG.cameraOffset.y + 1.8, CAR_CFG.cameraOffset.y],
      duration: 450,
      easing: 'easeOutCubic'
    });
  }

  _pollGamepad() {
    const pi = this.padInput;
    if (!navigator.getGamepads) {
      for (const k in pi) pi[k] = false;
      return;
    }
    const pads = navigator.getGamepads();
    let gp = null;
    for (const p of (pads || [])) { if (p && p.connected) { gp = p; break; } }
    if (!gp) {
      for (const k in pi) pi[k] = false;
      this._padPrev = {};
      return;
    }
    const ax = gp.axes[0] || 0;
    const ay = gp.axes[1] || 0;
    pi.left = ax < -0.35;
    pi.right = ax > 0.35;
    pi.gas = Boolean(gp.buttons[7] && gp.buttons[7].pressed) || ay < -0.4;
    pi.brake = Boolean(gp.buttons[6] && gp.buttons[6].pressed) || ay > 0.4;
    pi.nos = Boolean(gp.buttons[5] && gp.buttons[5].pressed);
    const pressed = (i) => Boolean(gp.buttons[i] && gp.buttons[i].pressed);
    const edge = (name, on, fn) => {
      if (on && !this._padPrev[name]) fn();
      this._padPrev[name] = on;
    };
    edge('foot', pressed(0), () => { const b = document.getElementById('touch-foot'); if (b) b.click(); });
    edge('fire', pressed(1), () => { const b = document.getElementById('touch-fire'); if (b) b.click(); });
    edge('horn', pressed(2), () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyH', bubbles: true })));
    edge('ride', pressed(3), () => this._tryRide());
    edge('pause', pressed(9), () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', bubbles: true })));
  }

  // Step 81 pause package ---------------------------------------------------
  _togglePause(force) {
    if (this.state !== 'play') return;   // nothing to pause on menu/loading
    const next = typeof force === 'boolean' ? force : !this.paused;
    this.paused = next;
    const pOv = document.getElementById('pause-overlay');
    if (pOv) pOv.classList.toggle('hidden', !this.paused);
    this._pauseQuitArmed = false;
    const q = document.getElementById('pause-quit');
    if (q) q.textContent = 'QUIT TO HOME';
    if (this.paused) this._updatePauseStats();
  }

  _updatePauseStats() {
    const el = document.getElementById('pause-stats');
    if (!el) return;
    const prof = (typeof CityStorage !== 'undefined' && CityStorage.get) ? CityStorage.get() : {};
    const fmt = (n) => (typeof n === 'number' ? n : 0).toLocaleString();
    const dist = prof.distanceMeters || prof.distance || 0;
    const missionsDone = Array.isArray(prof.missionsCompleted) ? prof.missionsCompleted.length : 0;
    const kills = prof.kills || this.combatKills || 0;
    const stats = [
      ['LEVEL', this.level || prof.level || 1],
      ['COINS', '$' + fmt(this.coins ?? prof.coins ?? 0)],
      ['MISSIONS', missionsDone],
      ['KILLS', kills],
      ['DISTANCE', Math.round(dist) + 'm'],
      ['VEHICLE', (this.currentVehicle || 'hatchback').replace(/_/g, ' ')]
    ];
    el.innerHTML = stats.map(([k, v]) => `<div class="pause-stat">${k}<br><b>${v}</b></div>`).join('');
  }

  _requestQuit() {
    if (this._pauseQuitArmed) { this._quitToHome(); return; }
    this._pauseQuitArmed = true;
    const btn = document.getElementById('pause-quit');
    if (btn) btn.textContent = 'TAP AGAIN TO QUIT';
    if (this._pauseQuitTimer) clearTimeout(this._pauseQuitTimer);
    this._pauseQuitTimer = setTimeout(() => {
      this._pauseQuitArmed = false;
      const b = document.getElementById('pause-quit');
      if (b) b.textContent = 'QUIT TO HOME';
    }, 2000);
  }

  _quitToHome() { this._goHome(); }

  _goHome() {
    // cancel everything in-flight, clear pause, return to the main menu
    this._cancelMission(null);
    if (this.pizzaJob && this.pizzaJob.active) { this.pizzaJob.active = false; this.pizzaJob.finished = true; }
    this.taxiPassenger = null; this.taxiPickupPoint = null; this.taxiTarget = null;
    this.onFoot = false;
    this.flightMode = false;
    this._clearMissionMarker();
    this._pauseQuitArmed = false;
    this.paused = false;
    const pOv = document.getElementById('pause-overlay');
    if (pOv) pOv.classList.add('hidden');
    this.state = 'menu';
    if (this.menuOverlay) this.menuOverlay.classList.remove('hidden');
    this._updateHud();
  }

  _readInput() {
    // Step 81: no gameplay input while paused
    if (this.paused || this._arrestPromptOpen || this._jailed) return { forward: false, backward: false, left: false, right: false, nos: false, steer: 0 };
    const hasCode = (list) => Array.isArray(list) && list.some((code) => this.keys.has(code));

    const pad = this.padInput || {};
    const forward = hasCode(INPUT.forward) || this.touchInput.gas || pad.gas;
    const backward = hasCode(INPUT.backward) || this.touchInput.brake || pad.brake;
    const left = hasCode(INPUT.left) || this.touchInput.left || pad.left;
    const right = hasCode(INPUT.right) || this.touchInput.right || pad.right;
    const nos = hasCode(INPUT.nos) || this.touchInput.nos || pad.nos;
    const flyUp = hasCode(INPUT.flyUp) || this.touchInput.flyUp;
    const flyDown = hasCode(INPUT.flyDown) || this.touchInput.flyDown;

    return {
      forward,
      backward,
      left,
      right,
      nos,
      flyUp,
      flyDown,
      flyThrottle: this.touchInput.flyThrottle
    };
  }

  // Step 80+: horizontal push-out for an airborne car. Never blocks overhead
  // flight (car above a span's top) or under-clearance (car below a span); only
  // prevents clipping into a wall / landing inside a footprint while airborne.
  _resolveAirborneWalls(pos, radius, carH) {
    const colliders = this.world && this.world.getColliders ? this.world.getColliders() : [];
    const carTop = pos.y + carH;
    for (let i = 0; i < colliders.length; i++) {
      const box = colliders[i];
      if (!box || typeof box.minX !== 'number' || typeof box.maxX !== 'number' ||
          typeof box.minZ !== 'number' || typeof box.maxZ !== 'number') continue;
      const minY = typeof box.minY === 'number' ? box.minY : 0;
      const maxY = typeof box.maxY === 'number' ? box.maxY
        : (typeof box.height === 'number' ? minY + box.height : Infinity);
      if (pos.y >= maxY - 0.02) continue;   // above the span
      if (carTop <= minY + 0.02) continue;  // below the span
      if (box.maxX < pos.x - radius || box.minX > pos.x + radius ||
          box.maxZ < pos.z - radius || box.minZ > pos.z + radius) continue;
      const overlapX = Math.min(pos.x + radius - box.minX, box.maxX - (pos.x - radius));
      const overlapZ = Math.min(pos.z + radius - box.minZ, box.maxZ - (pos.z - radius));
      if (overlapX <= 0 || overlapZ <= 0) continue;
      const cxBox = (box.minX + box.maxX) * 0.5;
      const czBox = (box.minZ + box.maxZ) * 0.5;
      if (overlapX < overlapZ) pos.x += (pos.x < cxBox ? -overlapX : overlapX);
      else pos.z += (pos.z < czBox ? -overlapZ : overlapZ);
    }
  }

  _resolveCollisions(dt) {
    if (this.collisionCooldown > 0) {
      this.collisionCooldown = Math.max(0, this.collisionCooldown - dt);
    }
    if (this._pedHitCooldown > 0) {
      this._pedHitCooldown = Math.max(0, this._pedHitCooldown - dt);
    }

    const pos = this.car.getPosition();
    if (!pos) return;
    const radius = CAR_CFG.collisionRadius || 2.1;

    // Vertical extent of the player vehicle above its ground contact point.
    // Height-bounded colliders (tunnel roofs, skybridges) must only block when
    // the body actually overlaps their Y span - otherwise a roof reads as a wall
    // and makes the road underneath impassable.
    const vSpec = (typeof VEHICLE_TYPES !== 'undefined' && VEHICLE_TYPES[this.currentVehicle]) || null;
    const carH = Math.max(CAR_CFG.height || 1.15, Number(vSpec && (vSpec.height || vSpec.h)) || 0) + 0.35;
    const carTop = pos.y + carH;

    // Step 80+: an airborne (ballistic) car must not clip through walls mid-arc
    // or land inside a building. Push out horizontally only; no new vertical logic.
    if (pos.y > 0.8 && this.car._airborne) { this._resolveAirborneWalls(pos, radius, carH); return; }
    if (pos.y > 0.8) return;

    const colliders = this.world.getColliders ? this.world.getColliders() : [];
    for (let i = 0; i < colliders.length; i++) {
      const box = colliders[i];
      if (!box || typeof box.minX !== 'number' || typeof box.maxX !== 'number' ||
          typeof box.minZ !== 'number' || typeof box.maxZ !== 'number') continue;
      if (typeof box.minY === 'number' && carTop <= box.minY) continue;
      if (typeof box.maxY === 'number' && pos.y >= box.maxY) continue;
      if (box.maxX < pos.x - radius || box.minX > pos.x + radius ||
          box.maxZ < pos.z - radius || box.minZ > pos.z + radius) continue;
      const closestX = clamp(pos.x, box.minX, box.maxX);
      const closestZ = clamp(pos.z, box.minZ, box.maxZ);
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        let nx = 0;
        let nz = 1;
        let overlap = radius;

        if (dist > 0.0001) {
          nx = dx / dist;
          nz = dz / dist;
          overlap = radius - dist;
        } else {
          const penLeft = Math.abs(pos.x - box.minX);
          const penRight = Math.abs(box.maxX - pos.x);
          const penTop = Math.abs(pos.z - box.minZ);
          const penBottom = Math.abs(box.maxZ - pos.z);
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);
          if (minPen === penLeft) { nx = -1; nz = 0; overlap = penLeft + radius; }
          else if (minPen === penRight) { nx = 1; nz = 0; overlap = penRight + radius; }
          else if (minPen === penTop) { nx = 0; nz = -1; overlap = penTop + radius; }
          else { nx = 0; nz = 1; overlap = penBottom + radius; }
        }

        pos.x += nx * overlap;
        pos.z += nz * overlap;
        this.car.collide(nx, nz, 1.0);

        if (this.collisionCooldown <= 0) {
          this.collisionCooldown = 0.22;
          this.effects.shake(0.45, 240);
          this.effects.impact({ x: closestX, y: 0.7, z: closestZ });
          this._onCrash({ x: closestX, y: 0.7, z: closestZ });
        }
      }
    }

    if (this.world.trafficPool) {
      for (let i = 0; i < this.world.trafficPool.length; i++) {
        const agent = this.world.trafficPool[i];
        if (agent._destroyed) continue;   // Step 95: destroyed vehicle stays removed
        const tPos = agent.group.position;
        const dx = pos.x - tPos.x;
        const dz = pos.z - tPos.z;
        const dist = Math.hypot(dx, dz);
        const minDist = radius + Math.max(agent.width || 2, (agent.length || 4) * 0.45);

        if (dist < minDist && dist > 0.001) {
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = minDist - dist;
          pos.x += nx * overlap * 0.75;
          pos.z += nz * overlap * 0.75;
          this.car.collide(nx, nz, 1.15);

          if (agent === this.bountyTarget && this.activeMission && this.activeMission.bounty) {
            this.activeMission.progress += 1;
            if (typeof this._toast === 'function') {
              this._toast(`BOUNTY HIT ${Math.floor(this.activeMission.progress)}/${this.activeMission.target}`, 1200);
            }
          }

          if (this.collisionCooldown <= 0) {
            this.collisionCooldown = 0.25;
            this.effects.shake(0.55, 280);
            this.effects.impact({ x: (pos.x + tPos.x) * 0.5, y: 0.8, z: (pos.z + tPos.z) * 0.5 });
            this._onCrash({ x: (pos.x + tPos.x) * 0.5, y: 0.8, z: (pos.z + tPos.z) * 0.5 });
          }
        }
      }
    }

    const peds = this.world && Array.isArray(this.world.pedPool) ? this.world.pedPool : [];
    if (this._pedHitCooldown <= 0 && Math.abs(this.car.speed || 0) > 3) {
      for (const ped of peds) {
        if (!ped || !ped.root) continue;
        const pp = ped.root.position;
        const d = Math.hypot(pos.x - pp.x, pos.z - pp.z);
        if (d < radius + 0.7) {
          this._pedHitCooldown = 1.5;
          this.wanted = Math.min(SURVIVAL.wantedMax || 5, (this.wanted || 0) + 0.35);
          this.coins = Math.max(0, (this.coins || 0) - 40);
          if (typeof this._toast === 'function') this._toast('HIT PEDESTRIAN - $40 FINE', 1700);
          if (typeof this.world.scatterPeds === 'function') this.world.scatterPeds(pp.x, pp.z, 11, 3.4);
          break;
        }
      }
    }
  }

_onCrash(worldPos) {
    if (this.car && typeof this.car.addDamage === 'function') this.car.addDamage(9);
    this.health = (typeof this.health === 'number' ? this.health : SURVIVAL.maxHealth) - SURVIVAL.crashDamage;
    this._lastCrashTime = this.elapsedTime || 0;
    this.wanted = Math.min(SURVIVAL.wantedMax, (this.wanted || 0) + 1);
    if (this.health <= 0) {
      this.health = SURVIVAL.maxHealth;
      this.wanted = 0;
      this.car.reset(this.spawnPoint ? this.spawnPoint.x : 116, this.spawnPoint ? this.spawnPoint.z : 116, this.spawnPoint ? this.spawnPoint.heading : -Math.PI * 0.5);
    }
  }

  _updateCamera(dt) {
    if (!this.camera) return;
    // In flight, _updateFlight() owns the camera (it knows altitude, yaw lead and
    // building clearance). Running both writers in the same frame makes the chase
    // cam stutter and fight itself.
    if (this.flightMode) return;
    if (this.onFoot && this.player && typeof THREE !== 'undefined') {
      const safeDt = Math.min(Math.max(dt || 0, 0), 0.05);
      const px = typeof this.player.x === 'number' ? this.player.x : 0;
      const py = typeof this.player.y === 'number' ? this.player.y : 0;
      const pz = typeof this.player.z === 'number' ? this.player.z : 0;
      const heading = typeof this.player.heading === 'number' ? this.player.heading : 0;
      const rightX = Math.cos(heading);
      const rightZ = -Math.sin(heading);
      const camX = px - Math.sin(heading) * 6.8 + rightX * 0.9;
      const camZ = pz - Math.cos(heading) * 6.8 + rightZ * 0.9;
      const camY = py + 3.6;

      this.camera.up.set(0, 1, 0);
      this.camera.position.lerp(new THREE.Vector3(camX, camY, camZ), Math.min(1, safeDt * 10));
      this.camera.lookAt(
        px + Math.sin(heading) * 4.0,
        py + 1.4,
        pz + Math.cos(heading) * 4.0
      );
      const targetFov = this.aiming ? 42 : 60;
      if (Math.abs(this.camera.fov - targetFov) > 0.1) {
        this.camera.fov = lerp(this.camera.fov, targetFov, Math.min(1, safeDt * 8));
        if (typeof this.camera.updateProjectionMatrix === 'function') this.camera.updateProjectionMatrix();
      }
      return;
    }
    if (!this.car) return;
    const pos = this.car.getPosition();
    const heading = this.car.getHeading();
    const vType = String(this.currentVehicle || this.car.vehicleType || this.car.typeKey || '');
    const isBike = vType.includes('bike') || vType.endsWith('_bike');

    const sinH = Math.sin(heading);
    const cosH = Math.cos(heading);

    const flying = this.flightMode;
    // Gemini: normalize over the full flight ceiling and lower the camera toward
    // the rotor plane as altitude rises, pitching the view up toward the sky.
    const maxAlt = (typeof FLIGHT !== 'undefined' && typeof FLIGHT.maxAltitude === 'number') ? FLIGHT.maxAltitude : 120;
    const level = flying ? clamp((pos.y || 0) / Math.max(1, maxAlt), 0, 1) : 0;
    const offX = flying ? 2.2 : (isBike ? 0 : CAR_CFG.cameraOffset.x);
    const offY = flying ? (4.8 - level * 3.6) : (isBike ? 3.2 : CAR_CFG.cameraOffset.y);
    const offZ = flying ? (13.5 + level * 2.5) : (isBike ? 7.2 : CAR_CFG.cameraOffset.z);

    const desiredX = pos.x + offX * cosH + offZ * sinH;
    const desiredY = pos.y + offY;
    const desiredZ = pos.z - offX * sinH + offZ * cosH;

    const lerpFactor = Math.min(1, dt * (flying ? 12 : CAR_CFG.cameraLerp));
    this.camera.position.x += (desiredX - this.camera.position.x) * lerpFactor;
    this.camera.position.y += (desiredY - this.camera.position.y) * lerpFactor;
    this.camera.position.z += (desiredZ - this.camera.position.z) * lerpFactor;

    const lookAhead = flying ? (10 + level * 6) : (isBike ? 9 : Math.abs(CAR_CFG.cameraLookAhead.z));
    const lookX = pos.x - sinH * lookAhead;
    const lookY = pos.y + (flying ? (1.5 + level * 3) : (isBike ? 1.1 : CAR_CFG.cameraLookAhead.y));
    const lookZ = pos.z - cosH * lookAhead;

    this.camera.lookAt(lookX, lookY, lookZ);

    if (this.camera && typeof this.camera.fov === 'number' && Math.abs(this.camera.fov - 60) > 0.02) {
      this.camera.fov = lerp(this.camera.fov, 60, Math.min(1, 0.15));
      if (typeof this.camera.updateProjectionMatrix === 'function') {
        this.camera.updateProjectionMatrix();
      }
    }
  }

  // Kept out of _updateCamera so the sun keeps tracking the player in flight
  // too, where _updateFlight() owns the camera instead.
  _followSun(x, z) {
    if (!this.sunLight) return;
    this.sunLight.position.set(x + 45, 75, z + 40);
    this.sunLight.target.position.set(x, 0, z);
    this.sunLight.target.updateMatrixWorld();
  }

  _bribeCops() {
    if (!this.wanted || this.wanted <= 0) {
      if (typeof this._toast === 'function') this._toast('NO WANTED LEVEL', 1400);
      return false;
    }
    const cost = 500 * Math.max(1, Math.ceil(this.wanted));
    if ((this.coins || 0) < cost) {
      if (typeof this._toast === 'function') this._toast('NEED $' + cost, 1500);
      return false;
    }
    this.coins -= cost;
    this.wanted = Math.max(0, this.wanted - 1);
    if (typeof this._toast === 'function') this._toast('BRIBED - WANTED DOWN', 1600);
    if (typeof this._updateHud === 'function') this._updateHud();
    return true;
  }

  _arrestPlayer() {
    if (this._arrestPromptOpen || this._jailed) return;
    this._arrestPromptOpen = true;
    this._arrestTimer = 0;
    this._arrestChoiceTimer = 8;
    this._arrestCost = 500 * Math.max(1, Math.ceil(this.wanted || 1));
    if (this.car) this.car.speed = 0;
    let ov = document.getElementById('arrest-overlay');
    if (!ov) { ov = document.createElement('div'); ov.id = 'arrest-overlay'; ov.className = 'overlay'; document.body.appendChild(ov); }
    ov.innerHTML = '<div class="overlay-card" style="max-width:min(92vw,420px);text-align:center">' + '<h2 class="pause-title">BUSTED</h2>' + '<div style="color:#cbd5e1;font-size:13px;margin:8px 0">YOU ARE UNDER ARREST</div>' + '<div style="color:#facc15;font-size:13px;margin:8px 0">BRIBE $' + this._arrestCost + ' TO KEEP YOUR WEAPONS?</div>' + '<div id="arrest-timer" style="color:#f87171;font-size:13px;margin:6px 0">JAIL IN 8s</div>' + '<div class="overlay-actions" style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">' + '<button class="secondary-button" id="arrest-bribe" type="button">BRIBE $' + this._arrestCost + '</button>' + '<button class="secondary-button" id="arrest-jail" type="button">GO TO JAIL</button>' + '</div></div>';
    ov.classList.remove('hidden');
    const bribe = document.getElementById('arrest-bribe');
    if (bribe) { if ((this.coins || 0) < this._arrestCost) { bribe.disabled = true; bribe.textContent = 'BRIBE (NEED $' + this._arrestCost + ')'; } bribe.addEventListener('click', () => this._closeArrestPrompt(true)); }
    const jail = document.getElementById('arrest-jail');
    if (jail) jail.addEventListener('click', () => this._closeArrestPrompt(false));
    if (typeof this._toast === 'function') this._toast('BUSTED - BRIBE OR JAIL', 1800);
  }
  _closeArrestPrompt(bribed) {
    const ov = document.getElementById('arrest-overlay');
    if (ov) ov.classList.add('hidden');
    this._arrestPromptOpen = false;
    this._arrestTimer = 0;
    this._arrestChoiceTimer = 0;
    const cost = this._arrestCost || 0;
    if (bribed && (this.coins || 0) >= cost) {
      this.coins -= cost;
      this.wanted = 0;
      if (typeof this._toast === 'function') this._toast('BRIBED - WEAPONS KEPT', 1700);
    } else {
      this.weapon = 'fists';
      this.ammo = { fists: Infinity, pistol: 0, smg: 0, rifle: 0 };
      this.reserveAmmo = { pistol: 0, smg: 0, rifle: 0 };
      this.wanted = 0;
      this.health = (typeof SURVIVAL !== 'undefined' && SURVIVAL.maxHealth) || 100;
      if (this.player) this.player.health = this.health;
      this._jailed = true;
      this._jailTimer = 5;
      this._jailReleasePos = (this.world && this.world.hospitalPos) ? this.world.hospitalPos : (this.spawnPoint || { x: 0, z: 0 });
      if (ov) {
        ov.innerHTML = '<div class="overlay-card" style="max-width:min(92vw,420px);text-align:center">' +
          '<h2 class="pause-title">JAILED</h2>' +
          '<div style="color:#cbd5e1;font-size:13px;margin:8px 0">THE COPS TOOK YOUR WEAPONS</div>' +
          '<div id="jail-timer" style="color:#f87171;font-size:15px;margin:8px 0">RELEASED IN 5s</div></div>';
        ov.classList.remove('hidden');
      }
      if (typeof this._toast === 'function') this._toast('JAILED - WEAPONS LOST', 1900);
    }
    if (typeof this._updateHud === 'function') this._updateHud();
  }

  _releaseFromJail() {
    const ov = document.getElementById('arrest-overlay');
    if (ov) ov.classList.add('hidden');
    this._jailed = false;
    this._jailTimer = 0;
    const hp = this._jailReleasePos || { x: 0, z: 0 };
    if (this.onFoot && this.player) {
      this.player.x = hp.x; this.player.z = hp.z;
      if (this.player.mesh && this.player.mesh.position) this.player.mesh.position.set(hp.x, this.player.y || 0, hp.z);
    } else if (this.car && typeof this.car.reset === 'function') {
      this.car.reset(hp.x, hp.z, 0);
    }
    if (typeof this._toast === 'function') this._toast('RELEASED FROM JAIL', 1700);
    if (typeof this._updateHud === 'function') this._updateHud();
  }

_toast(msg, ms = 1800) {
    if (!document.body) return;
    let el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = String(msg || '');
    el.style.opacity = '1';
    if (typeof anime === 'function') {
      anime.remove(el);
      anime({
        targets: el,
        opacity: [0, 1, 1, 0],
        translateY: [-8, 0, 0, -6],
        duration: ms,
        easing: 'easeOutQuad',
        complete: () => {
          if (el && el.parentNode) el.parentNode.removeChild(el);
        }
      });
    } else {
      setTimeout(() => {
        if (el && el.parentNode) el.parentNode.removeChild(el);
      }, ms);
    }
  }

  _clearFareMarker() {
    if (this.taxiFareMarker) {
      if (this.taxiFareMarker.parent) this.taxiFareMarker.parent.remove(this.taxiFareMarker);
      this.taxiFareMarker = null;
    }
  }

  _startFare() {
    if (!this.taxiMode || !this.world) return;
    this._clearFareMarker();
    this.taxiTarget = null;
    this.taxiPickupPoint = null;
    if (this.world) this.world.taxiTarget = null;

    const pPos = this.car && typeof this.car.getPosition === 'function'
      ? this.car.getPosition() : { x: 0, z: 0 };
    const streets = Array.isArray(this.world.streetCoords) && this.world.streetCoords.length
      ? this.world.streetCoords : [0];
    const min = (typeof TAXI !== 'undefined' && TAXI.fareSpawnMin) || 30;
    const max = (typeof TAXI !== 'undefined' && TAXI.fareSpawnMax) || 70;
    const mid = (min + max) * 0.5;
    let best = null;
    for (let i = 0; i < 30; i++) {
      const sx = streets[Math.floor(Math.random() * streets.length)] || 0;
      const sz = streets[Math.floor(Math.random() * streets.length)] || 0;
      const d = Math.hypot(sx - pPos.x, sz - pPos.z);
      if (!best || Math.abs(d - mid) < Math.abs(Math.hypot(best.x - pPos.x, best.z - pPos.z) - mid)) {
        best = { x: sx, z: sz };
      }
      if (d >= min && d <= max) { best = { x: sx, z: sz }; break; }
    }
    if (!best) best = { x: pPos.x + min, z: pPos.z + min };
    this.taxiPickupPoint = best;

    try {
      const marker = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(2.2, 3.0, 24),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      marker.add(ring);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.9, 1.7, 9, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.28, depthWrite: false })
      );
      beam.position.y = 4.5;
      marker.add(beam);
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.55, 1.1, 4, 8),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 })
      );
      body.position.y = 1.5;
      marker.add(body);
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xfef3c7 })
      );
      head.position.y = 2.6;
      marker.add(head);
      marker.position.set(best.x, 0, best.z);
      const parent = this.world.scene || this.world.cityGroup;
      if (parent) parent.add(marker);
      this.taxiFareMarker = marker;
    } catch (_) {}

    if (typeof this._toast === 'function') this._toast('NEW FARE - FOLLOW THE MAP MARKER', 2200);
    this._updateHud();
  }

  _endFare(farePaid = 0) {
    this._clearJobActors();
    this.taxiPassenger = null;
    this.taxiTarget = null;
    this.taxiPickupPoint = null;
    if (this.world) this.world.taxiTarget = null;
    this._clearFareMarker();
    if (farePaid > 0) {
      const p = CityStorage.addFare(farePaid);
      this.coins = p.coins;
      this._checkLevelUp(this.level);
      this.level = p.level;
      this.faresCompleted = p.faresCompleted;
      if (typeof this._toast === 'function') {
        this._toast(`FARE PAID $${Math.round(farePaid)} • LV ${p.level}`, 2000);
      }
    }
    if (this.taxiMode) this._startFare();
    this._updateHud();
  }

  _pickupHint(playerPos = { x: 0, z: 0 }) {
    if (!this.taxiMode) return 'EARN COINS VIA TAXI • JOBS • OPEN SHOP - ALL VEHICLES FREE';
    if (this.taxiPassenger && this.taxiTarget) {
      const dist = Math.round(Math.hypot((playerPos.x || 0) - this.taxiTarget.x, (playerPos.z || 0) - this.taxiTarget.z));
      return `FARE TO MARKER (${dist}m)`;
    }
    if (this.taxiPickupPoint) {
      const dist = Math.round(Math.hypot((playerPos.x || 0) - this.taxiPickupPoint.x, (playerPos.z || 0) - this.taxiPickupPoint.z));
      return `PICK UP PASSENGER (${dist}m) - FOLLOW YELLOW ROUTE`;
    }
    const radius = (typeof TAXI !== 'undefined' && TAXI.pickupRadius) || 8;
    const peds = this.world && Array.isArray(this.world.pedPool) ? this.world.pedPool : [];
    for (let i = 0; i < peds.length; i++) {
      const ped = peds[i];
      if (!ped || !ped.root || !ped.root.position) continue;
      const d = Math.hypot((playerPos.x || 0) - ped.root.position.x, (playerPos.z || 0) - ped.root.position.z);
      if (d <= radius * 1.4) {
        return 'PICKUP AVAILABLE — STOP NEAR PEDESTRIAN';
      }
    }
    return 'DRIVE NEAR A PEDESTRIAN TO PICK UP';
  }

  // restore-vehicle-on-mission-end -----------------------------------------
  _snapshotMissionVehicle() {
    // remember what the player was driving before a mission forces a vehicle
    if (this._missionVehicleRestore) return;   // don't overwrite an active snapshot
    const cur = this.currentVehicle || (this.car && (this.car.vehicleType || this.car.typeKey)) || 'hatchback';
    this._missionVehicleRestore = { currentVehicle: cur };
  }

  _restoreMissionVehicle() {
    const snap = this._missionVehicleRestore;
    if (!snap) return;
    this._missionVehicleRestore = null;
    const want = snap.currentVehicle;
    if (!want) return;
    if (typeof VEHICLE_TYPES !== 'undefined' && !VEHICLE_TYPES[want]) return;  // unknown id, leave as-is
    const curType = (this.car && (this.car.vehicleType || this.car.typeKey)) || this.currentVehicle;
    if (this.car && typeof this.car.setVehicleType === 'function' && want !== curType) {
      this.car.setVehicleType(want);
    }
    this.currentVehicle = want;
    if (typeof this._updateHud === 'function') this._updateHud();
  }

_clearMissionMarker() {
    // restore vehicle forced by a mission (bus / ambulance / fire) before clearing
    this._restoreMissionVehicle();
    if (this.activeMission && this.activeMission.marker && this.world && this.world.scene) {
      this.world.scene.remove(this.activeMission.marker);
      this.activeMission.marker = null;
    }
    this._clearRaceRivals();
    this.bountyTarget = null;
    if (this._missionScene && this.world && this.world.scene) {
      this.world.scene.remove(this._missionScene);
      this._missionScene = null;
    }
    // Step 77: remove temporary stunt-jump elevated surfaces
    if (Array.isArray(this._stuntSurfaces) && this._stuntSurfaces.length) {
      const surfaces = this.world && Array.isArray(this.world.elevatedSurfaces) ? this.world.elevatedSurfaces : null;
      if (surfaces) {
        for (const s of this._stuntSurfaces) {
          const idx = surfaces.indexOf(s);
          if (idx >= 0) surfaces.splice(idx, 1);
        }
      }
      this._stuntSurfaces = [];
    }
    if (this._drone && this.world && this.world.scene) {
      this.world.scene.remove(this._drone);
      this._drone = null;
    }
    this._clearJobActors();
    this._clearRangeTargets();
    if (this._wavePickup && this.world && this.world.scene) {
      this.world.scene.remove(this._wavePickup);
      this._wavePickup = null;
    }
  }

  _startJobBoarding(pos, kind) {
    const peds = this.world && Array.isArray(this.world.pedPool) ? this.world.pedPool : [];
    let ped = null;
    let best = 9;
    for (const p of peds) {
      if (!p || !p.root || p.waiting || p.boarding || (p.boardTimer || 0) > 0) continue;
      const d = Math.hypot(p.root.position.x - pos.x, p.root.position.z - pos.z);
      if (d < best) { best = d; ped = p; }
    }
    if (!ped) return null;
    ped.waiting = false;
    ped.boarding = true;
    ped.boardingTarget = { x: pos.x, z: pos.z };
    this._jobPassenger = ped;
    this._jobPassengerKind = kind;
    return ped;
  }

  _clearJobActors() {
    if (this._jobPassenger) {
      this._jobPassenger.boarding = false;
      this._jobPassenger.boardTimer = 0;
      if (this._jobPassenger.root) this._jobPassenger.root.visible = true;
      this._jobPassenger = null;
    }
    this._jobPassengerKind = null;
    this._fareBoarding = false;
    if (this._jobProp && this.world && this.world.scene) {
      this.world.scene.remove(this._jobProp);
      this._jobProp = null;
    }
  }

  _spawnJobProp(from, to, color = 0xf97316) {
    if (!this.world || !this.world.scene || typeof THREE === 'undefined') return;
    if (this._jobProp && this.world.scene) this.world.scene.remove(this._jobProp);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.5, 0.7),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25, roughness: 0.5 })
    );
    mesh.position.set(from.x, from.y || 1.4, from.z);
    this.world.scene.add(mesh);
    this._jobProp = { mesh, from: { ...from }, to: { ...to }, t: 0 };
  }

  _updateJobProps(dt) {
    if (this._fareBoarding && this._jobPassenger && (this._jobPassenger.boardTimer || 0) > 0) {
      this._fareBoarding = false;
      const pos = this.car && typeof this.car.getPosition === 'function' ? this.car.getPosition() : { x: 0, z: 0 };
      this._finalizeTaxiPickup(pos);
    }
    if (this._jobProp) {
      const jp = this._jobProp;
      jp.t = Math.min(1, jp.t + dt * 0.9);
      jp.mesh.position.x = jp.from.x + (jp.to.x - jp.from.x) * jp.t;
      jp.mesh.position.y = (jp.from.y || 1.4) + Math.sin(jp.t * Math.PI) * 1.2;
      jp.mesh.position.z = jp.from.z + (jp.to.z - jp.from.z) * jp.t;
      jp.mesh.rotation.y += dt * 3;
      if (jp.t >= 1) {
        if (this.world && this.world.scene) this.world.scene.remove(jp.mesh);
        this._jobProp = null;
      }
    }
  }

  _finalizeTaxiPickup(pPos) {
    this.taxiPassenger = this._jobPassenger || null;
    const streets = this.world && Array.isArray(this.world.streetCoords) && this.world.streetCoords.length
      ? this.world.streetCoords : [0];
    let tx = pPos.x + 90;
    let tz = pPos.z + 90;
    let bestTrip = Infinity;
    for (let k = 0; k < 30; k++) {
      const cx = streets[Math.floor(Math.random() * streets.length)] || 0;
      const cz = streets[Math.floor(Math.random() * streets.length)] || 0;
      const d = Math.hypot(cx - pPos.x, cz - pPos.z);
      if (d > 45 && d < 200) { tx = cx; tz = cz; break; }
      if (Math.abs(d - 120) < bestTrip) { bestTrip = Math.abs(d - 120); tx = cx; tz = cz; }
    }
    this.taxiPickupPos = { x: this.taxiPickupPoint ? this.taxiPickupPoint.x : pPos.x, z: this.taxiPickupPoint ? this.taxiPickupPoint.z : pPos.z };
    this.taxiTarget = { x: tx, z: tz };
    if (this.world) this.world.taxiTarget = this.taxiTarget;
    this.taxiPickupPoint = null;
    this._clearFareMarker();
    if (typeof this._toast === 'function') this._toast('FARE PICKED UP - DRIVE TO GREEN MARKER', 1800);
    this._updateHud();
  }

  _createIncident(x, z, type) {
    if (!this.world || !this.world.scene || typeof THREE === 'undefined') return null;
    const g = new THREE.Group();
    if (type === 'fire') {
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(2.2, 5, 9),
        new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xdc2626, emissiveIntensity: 0.9 })
      );
      flame.position.y = 2.5;
      const smoke = new THREE.Mesh(
        new THREE.SphereGeometry(2.6, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0x374151, transparent: true, opacity: 0.55 })
      );
      smoke.position.y = 6;
      g.add(flame, smoke);
    } else {
      const mat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x7f1d1d, emissiveIntensity: 0.8 });
      const a = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.9, 0.9), mat);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 3.4), mat);
      a.position.y = 1.6;
      b.position.y = 1.6;
      g.add(a, b);
    }
    g.position.set(x, 0, z);
    this.world.scene.add(g);
    return g;
  }

  _clearRaceRivals() {
    if (!Array.isArray(this.raceRivals)) {
      this.raceRivals = [];
      return;
    }
    for (const rival of this.raceRivals) {
      if (rival && rival.group && rival.group.parent) rival.group.parent.remove(rival.group);
    }
    this.raceRivals.length = 0;
  }

  _updateRaceRivals(dt, target) {
    if (!Array.isArray(this.raceRivals) || !target) return;
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    for (const rival of this.raceRivals) {
      if (!rival || !rival.group) continue;
      const pos = rival.group.position;
      const dx = target.x - pos.x;
      const dz = target.z - pos.z;
      const dist = Math.hypot(dx, dz);
      const desired = Math.atan2(-dx, -dz);
      let diff = desired - rival.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rival.heading += diff * Math.min(1, safeDt * 3.2);
      rival.group.rotation.y = rival.heading;
      const step = rival.speed * safeDt;
      pos.x += -Math.sin(rival.heading) * step;
      pos.z += -Math.cos(rival.heading) * step;
      if (dist < 9 && rival.lastTarget !== target) {
        rival.progress = (rival.progress || 0) + 1;
        rival.lastTarget = target;
      }
      if (Math.abs(pos.x) > 560 || Math.abs(pos.z) > 560) rival.heading += Math.PI;
    }
  }

  // Step 77 stunt jumps ----------------------------------------------------
  _pickStuntLocation(pPos) {
    const w = this.world || {};
    const blockSize = WORLD_CFG.blockSize || 44;
    const roadW = WORLD_CFG.roadWidth || 14;
    const halfSpan = WORLD_CFG.halfSpan || 587;
    const blocks = (w.blockCenters || []).filter((b) =>
      b && Math.abs(b.x) < halfSpan - 90 && Math.abs(b.z) < halfSpan - 90 &&
      Math.abs(Math.abs(b.x) - 560) > 60 && Math.abs(Math.abs(b.z) - 560) > 60);
    const block = blocks[Math.floor(Math.random() * blocks.length)] || { x: 0, z: 0 };
    // east street of the chosen block; pad runs along +Z mid-block
    return { x: block.x + blockSize * 0.5 + roadW * 0.5, z: block.z - 5 };
  }

  _wedgeMesh(w, h, d, mat) {
    const x0 = -w * 0.5, x1 = w * 0.5;
    const verts = [
      // bottom
      x0, 0, 0, x1, 0, 0, x1, 0, d, x0, 0, 0, x1, 0, d, x0, 0, d,
      // back
      x0, 0, d, x1, 0, d, x1, h, d, x0, 0, d, x1, h, d, x0, h, d,
      // sloped top
      x0, 0, 0, x0, h, d, x1, h, d, x0, 0, 0, x1, h, d, x1, 0, 0,
      // left side
      x0, 0, 0, x0, 0, d, x0, h, d,
      // right side
      x1, 0, 0, x1, h, d, x1, 0, d
    ];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat);
  }

  _buildStuntScene(x, z) {
    const worldScene = (this.world && this.world.scene) ? this.world.scene : this.scene;
    if (!worldScene || typeof THREE === 'undefined') return;
    if (this._missionScene) { worldScene.remove(this._missionScene); this._missionScene = null; }
    const g = new THREE.Group();
    const rampMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.7 });
    const platMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8, metalness: 0.2 });
    const kerbMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.85 });
    const w = 9, H = 5, runUp = 6, platLen = 12, runDown = 6;
    const platZ = z + 1 + runUp + platLen * 0.5;
    // up-ramp
    const up = this._wedgeMesh(w, H, runUp, rampMat); up.position.set(x, 0, z + 1); g.add(up);
    // elevated landing
    const plat = new THREE.Mesh(new THREE.BoxGeometry(w + 3, 1, platLen), platMat);
    plat.position.set(x, H - 0.5, platZ); g.add(plat);
    // down-ramp (wedge flipped to descend back to the street)
    const down = this._wedgeMesh(w, H, runDown, rampMat);
    down.rotation.y = Math.PI; down.position.set(x, H, z + 1 + runUp + platLen + runDown); g.add(down);
    // kerb rails beside the landing
    for (const s of [-1, 1]) {
      const kerb = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.7, platLen + 2), kerbMat);
      kerb.position.set(x + s * (w * 0.5 + 1.2), H + 0.2, platZ); g.add(kerb);
    }
    worldScene.add(g);
    this._missionScene = g;
    // matching elevated-surface physics (car already shares world.elevatedSurfaces)
    const surfaces = this.world && Array.isArray(this.world.elevatedSurfaces) ? this.world.elevatedSurfaces : null;
    this._stuntSurfaces = [];
    if (surfaces) {
      const addSurf = (ax, az, bx, bz, y0, y1, width) => {
        const s = { ax, az, bx, bz, y0, y1, width, axis: 'z', _stunt: true };
        surfaces.push(s); this._stuntSurfaces.push(s);
      };
      addSurf(x, z + 1, x, z + 1 + runUp, 0, H, w);                                   // up-ramp
      addSurf(x, z + 1 + runUp, x, z + 1 + runUp + platLen, H, H, w + 3);             // landing
      addSurf(x, z + 1 + runUp + platLen, x, z + 1 + runUp + platLen + runDown, H, 0, w); // down-ramp
    }
  }

  _createMissionRing(x, z, colorHex = 0x22d3ee) {
    if (!this.world || !this.world.scene || typeof THREE === 'undefined') return null;
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(5.5, 5.5, 2.2, 22, 1, true),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    mesh.position.set(x, 1.1, z);
    this.world.scene.add(mesh);
    return mesh;
  }

  _spawnRangeTargets(x, z) {
    if (!this.world || !this.world.scene || typeof THREE === 'undefined') return;
    this._clearRangeTargets();
    const geo = new THREE.BoxGeometry(2.2, 2.6, 0.3);
    const faceMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    this._miniTargets = [];
    for (let i = 0; i < 5; i++) {
      const board = new THREE.Mesh(geo, faceMat);
      const bull = new THREE.Mesh(new THREE.CircleGeometry(0.5, 12), ringMat);
      bull.position.z = 0.18;
      board.add(bull);
      const lane = i % 3;
      board.position.set(x + (lane - 1) * 6, 1.4 + lane * 0.4, z - 12 - lane * 13);
      this.world.scene.add(board);
      this._miniTargets.push({ mesh: board, lane, phase: i * 1.3, center: board.position.x });
    }
  }

  _clearRangeTargets() {
    if (!Array.isArray(this._miniTargets)) { this._miniTargets = []; return; }
    for (const t of this._miniTargets) {
      if (t && t.mesh && t.mesh.parent) t.mesh.parent.remove(t.mesh);
    }
    this._miniTargets.length = 0;
  }

  _updateRangeTargets(dt) {
    if (!Array.isArray(this._miniTargets)) return;
    for (const t of this._miniTargets) {
      if (!t || !t.mesh) continue;
      t.phase += dt * (0.8 + t.lane * 0.25);
      t.mesh.position.x = t.center + Math.sin(t.phase) * 4.5;
    }
  }

  _nearJobTarget(pos, target, radius, maxVertical = 4.5) {
    if (!pos || !target) return false;
    if (Math.abs((pos.y || 0) - (target.y || 0)) > maxVertical) return false;
    return Math.hypot((pos.x || 0) - (target.x || 0), (pos.z || 0) - (target.z || 0)) <= radius;
  }

  _pickMissionStreetPoint(playerPos, minDist = 60) {
    const streets = this.world && Array.isArray(this.world.streetCoords) && this.world.streetCoords.length > 0
      ? this.world.streetCoords
      : [0];
    const px = (playerPos && playerPos.x) || 0;
    const pz = (playerPos && playerPos.z) || 0;
    let best = {
      x: streets[Math.floor(Math.random() * streets.length)] || 0,
      z: streets[Math.floor(Math.random() * streets.length)] || 0
    };
    for (let attempt = 0; attempt < 8; attempt++) {
      const cx = streets[Math.floor(Math.random() * streets.length)] || 0;
      const cz = streets[Math.floor(Math.random() * streets.length)] || 0;
      best = { x: cx, z: cz };
      if (Math.hypot(cx - px, cz - pz) >= minDist) break;
    }
    return best;
  }

  _openMissions() {
    const panel = document.getElementById('mission-panel');
    const listEl = document.getElementById('mission-list');
    const lvlEl = document.getElementById('mission-level');
    if (!panel || !listEl) return;

    const prof = typeof CityStorage !== 'undefined' && CityStorage.get ? CityStorage.get() : (this.profile || {});
    const curLevel = prof.level || this.level || 1;
    const completedIds = Array.isArray(prof.missionsCompleted) ? prof.missionsCompleted : [];
    const titles = typeof LEVEL_TITLES !== 'undefined' ? LEVEL_TITLES : [];
    const title = titles[Math.min(titles.length - 1, Math.max(0, curLevel - 1))] || 'Driver';

    if (lvlEl) {
      lvlEl.textContent = `LEVEL ${curLevel} — ${title.toUpperCase()}`;
    }

    const missions = typeof MISSION_LIST !== 'undefined' ? MISSION_LIST : [];
    listEl.innerHTML = '';

    const filter = this._missionFilter || 'story';
    const storyBtn = document.getElementById('mission-filter-story');
    const allBtn = document.getElementById('mission-filter-all');
    if (storyBtn) {
      storyBtn.style.outline = filter === 'story' ? '2px solid #facc15' : '';
      storyBtn.onclick = () => { this._missionFilter = 'story'; this._openMissions(); };
    }
    if (allBtn) {
      allBtn.style.outline = filter === 'all' ? '2px solid #facc15' : '';
      allBtn.onclick = () => { this._missionFilter = 'all'; this._openMissions(); };
    }

    for (let i = 0; i < missions.length; i++) {
      const m = missions[i];
      if (filter === 'story' && !this._isStoryMission(m)) continue;
      const unlocked = curLevel >= (m.minLevel || 1) && this._isStoryUnlocked(m);
      const isDone = completedIds.includes(m.id);
      const payout = isDone ? Math.max(40, Math.round((m.reward || 100) * 0.45)) : (m.reward || 100);
      const rank = (prof.missionRanks && prof.missionRanks[m.id]) || 0;
      const rankStars = rank ? ` ${'★'.repeat(rank)}${'☆'.repeat(3 - rank)}` : '';

      const row = document.createElement('div');
      row.className = `mission-item${unlocked ? '' : ' locked'}`;

      const info = document.createElement('div');
      info.innerHTML = `<strong>${m.name}${rankStars}</strong> <small>(LV ${m.minLevel || 1})</small>${this._isStoryMission(m) ? ' <small class="story-tag">STORY</small>' : ''}<div>${m.description} +${payout} / +${m.xp || 50}XP</div>`;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = !unlocked;
      btn.textContent = !unlocked ? `LV ${m.minLevel}` : (isDone ? 'REPLAY' : 'START');
      btn.addEventListener('click', () => {
        this._startMission(m.id);
        panel.classList.add('hidden');
      });

      row.appendChild(info);
      row.appendChild(btn);
      listEl.appendChild(row);
    }

    panel.classList.remove('hidden');
  }

  _clearPizzaMarker() {
    if (this.pizzaJob && this.pizzaJob.marker) {
      if (this.pizzaJob.marker.parent) this.pizzaJob.marker.parent.remove(this.pizzaJob.marker);
      this.pizzaJob.marker = null;
    }
  }

  _makePizzaMarker(x, z, colorHex) {
    try {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(3.2, 4.6, 24),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false })
      );
      ring.rotation.x = -Math.PI * 0.5;
      ring.position.y = 0.08;
      g.add(ring);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.7, 1.5, 8, 10, 1, true),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.28, depthWrite: false })
      );
      beam.position.y = 4;
      g.add(beam);
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 1.2, 1.6),
        new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x7c2d12, emissiveIntensity: 0.5 })
      );
      box.position.y = 2.2;
      g.add(box);
      g.position.set(x, 0, z);
      if (this.world && this.world.scene) this.world.scene.add(g);
      return g;
    } catch (_) {
      return null;
    }
  }

  _setPizzaTarget(x, z, phase) {
    this._clearPizzaMarker();
    this.pizzaJob.target = { x, z };
    this.pizzaJob.marker = this._makePizzaMarker(x, z, phase === 'pickup' ? 0xfacc15 : 0x4ade80);
  }

  _randomDeliveryPoint(center, forceOutside = false) {
    const p = center || { x: 0, z: 0 };
    const streets = this.world && Array.isArray(this.world.streetCoords) && this.world.streetCoords.length
      ? this.world.streetCoords : [0];
    const half = WORLD_CFG.halfSpan || 300;
    if (forceOutside || Math.random() < 0.6) {
      const d = 150 + Math.random() * 220;
      const a = Math.random() * Math.PI * 2;
      let x = p.x + Math.cos(a) * d;
      let z = p.z + Math.sin(a) * d;
      if (Math.abs(x) < half + 50 && Math.abs(z) < half + 50) {
        const out = half + 70 + Math.random() * 90;
        if (Math.abs(x) > Math.abs(z)) x = (x < 0 ? -1 : 1) * out;
        else z = (z < 0 ? -1 : 1) * out;
      }
      return { x: Math.round(x), z: Math.round(z), outside: true };
    }
    let best = { x: streets[0] || 0, z: streets[0] || 0 };
    let bestD = -1;
    for (let i = 0; i < 24; i++) {
      const sx = streets[Math.floor(Math.random() * streets.length)] || 0;
      const sz = streets[Math.floor(Math.random() * streets.length)] || 0;
      const dd = Math.hypot(sx - p.x, sz - p.z);
      if (dd > bestD && dd < 220) { bestD = dd; best = { x: sx, z: sz }; }
    }
    return best;
  }

  _startPizzaJob(def) {
    if (!this.world) return false;
    const shops = this.world.pizzaShops || [];
    if (!shops.length) return false;
    const p = this.car.getPosition();
    let shop = shops[0];
    let best = Infinity;
    for (const s of shops) {
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      if (d < best) { best = d; shop = s; }
    }
    this.pizzaJob = {
      def, done: 0, orders: def.orders || 1,
      timeLeft: def.orderTime || PIZZA.orderTime || 40,
      tips: 0, phase: 'pickup', target: null, marker: null,
      active: true, finished: false, success: false
    };
    this._setPizzaTarget(shop.x, shop.z, 'pickup');
    this._toast('PIZZA JOB - PICK UP AT RESTAURANT', 2200);
    return true;
  }

  _pizzaText(pos = null) {
    const j = this.pizzaJob;
    if (!j || !j.active) return '';
    let dist = '';
    if (pos && j.target) {
      dist = ` • ${Math.round(Math.hypot(pos.x - j.target.x, pos.z - j.target.z))}m`;
    }
    return `${j.phase === 'pickup' ? 'PICKUP' : 'DELIVER'} ${j.done}/${j.orders}${dist} • ${Math.max(0, Math.ceil(j.timeLeft))}s • TIP $${j.tips}`;
  }

  _updatePizzaJob(dt, carPos) {
    const j = this.pizzaJob;
    if (!j || !j.active || j.finished) return;
    const safeDt = Math.min(dt, 0.05);
    j.timeLeft -= safeDt;
    if (j.timeLeft <= 0) { this._endPizzaJob(false); return; }
    if (j.marker) j.marker.rotation.y += safeDt * 1.5;

    const t = j.target;
    if (!t) return;
    const radius = j.phase === 'pickup' ? (PIZZA.pickupRadius || 12) : (PIZZA.deliverRadius || 12);
    if (!this._nearJobTarget(carPos, t, radius)) return;

    if (j.phase === 'pickup') {
      this._spawnJobProp({ x: t.x, y: 1.4, z: t.z }, { x: carPos.x, y: 1.6, z: carPos.z }, 0xf97316);
      j.phase = 'deliver';
      const drop = this._randomDeliveryPoint(carPos);
      this._setPizzaTarget(drop.x, drop.z, 'deliver');
      this._toast(drop.outside ? 'OUT-OF-TOWN ORDER - DELIVER HOT' : 'PIZZA PICKED UP - DELIVER HOT', 1800);
    } else {
      this._spawnJobProp({ x: carPos.x, y: 1.6, z: carPos.z }, { x: t.x, y: 1.4, z: t.z }, 0xfacc15);
      const tip = Math.max(PIZZA.minTip || 3, Math.floor(j.timeLeft * (PIZZA.tipPerSecond || 0.8)));
      j.tips += tip;
      j.done += 1;
      if (j.done >= j.orders) { this._endPizzaJob(true); return; }
      j.phase = 'pickup';
      j.timeLeft = j.def.orderTime || PIZZA.orderTime || 40;
      const shops = this.world.pizzaShops || [];
      let shop = shops[0];
      let best = Infinity;
      for (const s of shops) {
        const d = Math.hypot(s.x - carPos.x, s.z - carPos.z);
        if (d < best) { best = d; shop = s; }
      }
      if (shop) this._setPizzaTarget(shop.x, shop.z, 'pickup');
      this._toast(`ORDER DELIVERED +$${tip} TIP - NEXT PICKUP`, 1800);
    }
  }

  _endPizzaJob(success) {
    this._clearJobActors();
    const j = this.pizzaJob;
    if (!j || !j.active) return;
    j.active = false;
    j.finished = true;
    j.success = success;
    this._clearPizzaMarker();
    if (success) {
      const prof = CityStorage.get();
      CityStorage.save({
        deliveriesCompleted: (prof.deliveriesCompleted || 0) + j.done,
        bestPizzaRun: prof.bestPizzaRun ? Math.max(prof.bestPizzaRun, j.tips) : j.tips
      });
      CityStorage.addCoins(j.tips);
      if (this.activeMission) this.activeMission.progress = this.activeMission.target;
      this._toast(`ALL PIZZAS DELIVERED +$${j.tips} TIPS`, 2400);
    } else {
      if (this.activeMission) this.activeMission.failed = true;
      this._toast('PIZZA COLD - JOB FAILED', 2000);
    }
  }

  _tryRide() {
    if (this.rideMode) { this._exitRide(); return; }
    const w = this.world;
    if (!w) return;
    const p = this.onFoot && this.player
      ? { x: this.player.x, z: this.player.z }
      : this.car.getPosition();
    let best = null;
    let bestD = Infinity;
    let kind = null;
    for (const agent of (w.trafficPool || [])) {
      if (!agent || agent.typeKey !== 'bus' || !agent.group) continue;
      const q = agent.group.position;
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < 16 && d < bestD) { bestD = d; best = agent.group; kind = 'bus'; }
    }
    for (const tc of (w.trainCars || [])) {
      const q = tc.group.position;
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < 10 && d < bestD) { bestD = d; best = tc.group; kind = 'train'; }
    }
    for (const pl of (w.planes || [])) {
      const q = pl.group.position;
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < 12 && d < bestD) { bestD = d; best = pl.group; kind = 'plane'; }
    }
    if (!best) { this._toast('NO BUS, TRAIN OR PLANE NEARBY', 1800); return; }
    this.rideMode = kind;
    this.rideVehicle = best;
    this.car.group.visible = false;
    if (kind === 'plane') {
      this.planeRide = { speed: 0, heading: best.rotation.y || 0, alt: best.position.y };
    }
    this._toast(kind === 'train' ? 'RIDING TRAIN - RIDE AGAIN TO EXIT'
      : kind === 'bus' ? 'RIDING BUS - RIDE AGAIN TO EXIT'
        : 'RIDING PLANE - RIDE AGAIN TO EXIT', 2200);
  }

  _exitRide() {
    if (!this.rideMode) return;
    const pos = this.rideVehicle ? this.rideVehicle.position : this.car.getPosition();
    this.car.group.position.set(pos.x, 0, pos.z);
    this.car.group.visible = true;
    this.car.speed = 0;
    this.rideMode = null;
    this.rideVehicle = null;
    this.planeRide = null;
    this._toast('LEFT VEHICLE', 1600);
  }

  _updateRide(dt, input) {
    if (!this.rideMode || !this.rideVehicle) return;
    const v = this.rideVehicle;
    if (this.rideMode === 'bus') {
      this.car.group.position.set(v.position.x, 0, v.position.z);
      this.car.heading = v.rotation.y || 0;
      this.car.group.rotation.y = this.car.heading;
      return;
    }
    if (this.rideMode === 'train') {
      this.car.group.position.set(v.position.x, 0, v.position.z);
      this.car.heading = 0;
      return;
    }
    const r = this.planeRide;
    if (!r) return;
    const safe = Math.min(dt, 0.05);
    if (input.forward) r.speed = Math.min(48, r.speed + 18 * safe);
    else if (input.backward) r.speed = Math.max(0, r.speed - 20 * safe);
    else r.speed = Math.max(0, r.speed - 4 * safe);
    if (input.left) r.heading += 0.7 * safe;
    if (input.right) r.heading -= 0.7 * safe;
    const targetAlt = r.speed > 16 ? Math.min(90, 1.15 + (r.speed - 16) * 2.2) : 1.15;
    r.alt += (targetAlt - r.alt) * Math.min(1, safe * 0.8);
    v.position.x += -Math.sin(r.heading) * r.speed * safe;
    v.position.z += -Math.cos(r.heading) * r.speed * safe;
    v.position.y = r.alt;
    v.rotation.y = r.heading;
    v.rotation.x = Math.max(-0.25, Math.min(0.25, (targetAlt - r.alt) * 0.02));
    this.car.group.position.set(v.position.x, 0, v.position.z);
  }

_clearContinuousMarker() {
    if (this.deliveryMode && this.deliveryMode.marker && this.world && this.world.scene) {
      this.world.scene.remove(this.deliveryMode.marker);
      this.deliveryMode.marker = null;
    }
  }

  _startContinuousDelivery() {
    if (this.deliveryMode && this.deliveryMode.active) {
      this._stopContinuousDelivery();
    }
    const pPos = this.car && typeof this.car.getPosition === 'function'
      ? this.car.getPosition()
      : { x: 0, z: 0 };

    const shops = this.world && Array.isArray(this.world.pizzaShops) && this.world.pizzaShops.length > 0
      ? this.world.pizzaShops
      : [];

    let shopPt = { x: 0, z: 0 };
    if (shops.length > 0) {
      let best = shops[0];
      let bestD = Math.hypot((pPos.x || 0) - (best.x || 0), (pPos.z || 0) - (best.z || 0));
      for (let i = 1; i < shops.length; i++) {
        const s = shops[i];
        if (!s) continue;
        const d = Math.hypot((pPos.x || 0) - (s.x || 0), (pPos.z || 0) - (s.z || 0));
        if (d < bestD) {
          bestD = d;
          best = s;
        }
      }
      shopPt = { x: best.x || 0, z: best.z || 0 };
    } else if (typeof this._randomDeliveryPoint === 'function') {
      shopPt = this._randomDeliveryPoint(pPos, false);
    }

    const marker = typeof this._makePizzaMarker === 'function'
      ? this._makePizzaMarker(shopPt.x, shopPt.z, 0xfacc15)
      : null;

    this.deliveryMode = {
      active: true,
      delivered: 0,
      earned: 0,
      phase: 'pickup',
      target: shopPt,
      marker,
      timeLeft: 75
    };
  }

  _stopContinuousDelivery() {
    this._clearContinuousMarker();
    this.deliveryMode = {
      active: false,
      delivered: 0,
      earned: 0,
      phase: 'idle',
      target: null,
      marker: null,
      timeLeft: 0
    };
  }

  _updateContinuousDelivery(dt, carPos = { x: 0, z: 0 }) {
    const dm = this.deliveryMode;
    if (!dm || !dm.active || this.state !== 'play' || this.paused) return;

    const safeDt = Math.min(dt, 0.05);
    dm.timeLeft = Math.max(0, (typeof dm.timeLeft === 'number' ? dm.timeLeft : 75) - safeDt);
    if (dm.timeLeft <= 0) {
      dm.timeLeft = 75;
      if (typeof this._toast === 'function') {
        this._toast('DELIVERY TIMER RESET', 1400);
      }
    }

    if (dm.marker && dm.marker.rotation) {
      dm.marker.rotation.y += safeDt * 2.2;
    }

    const px = carPos.x || 0;
    const pz = carPos.z || 0;
    const tx = (dm.target && dm.target.x) || 0;
    const tz = (dm.target && dm.target.z) || 0;
    const dist = Math.hypot(px - tx, pz - tz);

    if (dm.phase === 'pickup' && dist <= 9) {
      this._clearContinuousMarker();
      const outside = Math.random() < 0.6;
      const dropPt = typeof this._randomDeliveryPoint === 'function'
        ? this._randomDeliveryPoint({ x: px, z: pz }, outside)
        : { x: tx + 45, z: tz + 45 };

      dm.phase = 'dropoff';
      dm.target = dropPt;
      dm.timeLeft = 80;
      dm.marker = typeof this._makePizzaMarker === 'function'
        ? this._makePizzaMarker(dropPt.x, dropPt.z, 0x4ade80)
        : null;

      if (typeof this._toast === 'function') {
        this._toast('PIZZA PICKED UP - DELIVER TO MARKER', 1700);
      }
    } else if (dm.phase === 'dropoff' && dist <= 10) {
      this._clearContinuousMarker();
      const tip = Math.max(25, Math.round(45 + dm.timeLeft * 1.2));
      dm.delivered = (dm.delivered || 0) + 1;
      dm.earned = (dm.earned || 0) + tip;

      if (typeof CityStorage !== 'undefined') {
        if (typeof CityStorage.addCoins === 'function') {
          CityStorage.addCoins(tip);
        }
        const prof = CityStorage.get ? CityStorage.get() : {};
        const nextCount = (prof.deliveriesCompleted || 0) + 1;
        if (typeof CityStorage.save === 'function') {
          CityStorage.save({ deliveriesCompleted: nextCount });
        }
        this.coins = typeof prof.coins === 'number' ? prof.coins : (this.coins || 0);
      } else {
        this.coins = (this.coins || 0) + tip;
      }

      const shops = this.world && Array.isArray(this.world.pizzaShops) && this.world.pizzaShops.length > 0
        ? this.world.pizzaShops
        : [];
      const nextShop = shops.length > 0
        ? shops[Math.floor(Math.random() * shops.length)]
        : (typeof this._randomDeliveryPoint === 'function' ? this._randomDeliveryPoint({ x: px, z: pz }, false) : { x: 0, z: 0 });

      dm.phase = 'pickup';
      dm.target = { x: nextShop.x || 0, z: nextShop.z || 0 };
      dm.timeLeft = 75;
      dm.marker = typeof this._makePizzaMarker === 'function'
        ? this._makePizzaMarker(dm.target.x, dm.target.z, 0xfacc15)
        : null;

      if (typeof this._toast === 'function') {
        this._toast(`PIZZA DELIVERED +${tip} TIP`, 1900);
      }
    }
  }

  _continuousText(pos = { x: 0, z: 0 }) {
    const dm = this.deliveryMode;
    if (!dm || !dm.active) {
      return typeof this._pizzaText === 'function' ? this._pizzaText(pos) : 'PIZZA: OFF';
    }
    const tx = (dm.target && dm.target.x) || 0;
    const tz = (dm.target && dm.target.z) || 0;
    const dist = Math.round(Math.hypot((pos.x || 0) - tx, (pos.z || 0) - tz));
    const sec = Math.max(0, Math.ceil(dm.timeLeft || 0));
    const stepLabel = dm.phase === 'dropoff' ? 'DROP' : 'SHOP';
    return `PIZZA ${stepLabel} ${dist}m • ${sec}s • ${dm.earned || 0}`;
  }

_clearFlightMissionMarker() {
    if (this.flightMission && this.flightMission.marker && this.world && this.world.scene) {
      this.world.scene.remove(this.flightMission.marker);
      this.flightMission.marker = null;
    }
  }

  _startFlightMission(def) {
    if (!def) return;
    this._clearFlightMissionMarker();
    if (!this.flightMode) {
      this.flightMode = true;
      this.flightAltitude = 8;
      if (this.car && this.car.chassis && this.car.chassis.position) {
        this.car.chassis.position.y = 8;
      }
    }
    const span = (typeof WORLD_CFG !== 'undefined' && WORLD_CFG.gridSpan) ? WORLD_CFG.gridSpan : 1100;
    const isDelivery = def.flightTask === 'delivery';
    const target = isDelivery
      ? { x: span * 0.25, y: 18, z: span * 0.25 }
      : { x: (Math.random() - 0.5) * span * 0.45, y: 24 + Math.random() * 22, z: (Math.random() - 0.5) * span * 0.45 };

    const marker = (this.world && this.world.scene && typeof THREE !== 'undefined')
      ? new THREE.Mesh(
          new THREE.TorusGeometry(6.5, 0.55, 10, 24),
          new THREE.MeshBasicMaterial({ color: isDelivery ? 0xfacc15 : 0x38bdf8 })
        )
      : null;
    if (marker) {
      marker.position.set(target.x, target.y, target.z);
      this.world.scene.add(marker);
    }

    this.flightMission = {
      def,
      task: def.flightTask || 'checkpoints',
      stage: isDelivery ? 'pickup' : 'ring',
      progress: 0,
      targetCount: isDelivery ? 1 : (def.checkpointCount || 4),
      timeLeft: def.timeLimit || 100,
      target,
      marker
    };
    if (typeof this._toast === 'function') {
      this._toast(isDelivery ? 'AIR DROP: HEAD TO AIRPORT PAD' : `FLIGHT MISSION: HIT ${this.flightMission.targetCount} RINGS`, 1800);
    }
  }

  _updateFlightMission(dt = 0) {
    const fm = this.flightMission;
    if (!fm || !fm.def || this.state !== 'play' || this.paused) return;
    const safeDt = Math.min(Math.max(dt, 0), 0.05);

    fm.timeLeft = Math.max(0, (typeof fm.timeLeft === 'number' ? fm.timeLeft : 90) - safeDt);
    if (fm.timeLeft <= 0) {
      this._endFlightMission(false);
      return;
    }

    if (fm.marker && fm.marker.rotation) {
      fm.marker.rotation.y += safeDt * 1.4;
    }

    const pos = this.car && this.car.chassis && this.car.chassis.position
      ? this.car.chassis.position
      : { x: 0, y: this.flightAltitude || 0, z: 0 };
    const t = fm.target || { x: 0, y: 20, z: 0 };
    const dist = Math.hypot((pos.x || 0) - t.x, (pos.y || 0) - (t.y || 20), (pos.z || 0) - t.z);

    if (dist <= 13) {
      const span = (typeof WORLD_CFG !== 'undefined' && WORLD_CFG.gridSpan) ? WORLD_CFG.gridSpan : 1100;
      if (fm.task === 'delivery' && fm.stage === 'pickup') {
        fm.stage = 'dropoff';
        fm.target = { x: (Math.random() - 0.5) * span * 0.45, y: 22, z: (Math.random() - 0.5) * span * 0.45 };
        if (fm.marker) fm.marker.position.set(fm.target.x, fm.target.y, fm.target.z);
        if (typeof this._toast === 'function') this._toast('CARGO PICKED UP - FLY TO DROP ZONE', 1600);
      } else {
        fm.progress += 1;
        if (fm.progress >= fm.targetCount) {
          this._endFlightMission(true);
        } else {
          fm.target = { x: (Math.random() - 0.5) * span * 0.45, y: 22 + Math.random() * 24, z: (Math.random() - 0.5) * span * 0.45 };
          if (fm.marker) fm.marker.position.set(fm.target.x, fm.target.y, fm.target.z);
          if (typeof this._toast === 'function') this._toast(`RING ${fm.progress}/${fm.targetCount} CLEAR`, 1400);
        }
      }
    }
  }

  _endFlightMission(success = false) {
    const fm = this.flightMission;
    this._clearFlightMissionMarker();
    this.flightMission = null;
    if (!fm || !fm.def) return;

    if (!success) {
      if (typeof this._toast === 'function') this._toast('FLIGHT MISSION FAILED', 1800);
      return;
    }

    const reward = fm.def.reward || 400;
    const xpGain = fm.def.xp || 180;
    if (typeof CityStorage !== 'undefined') {
      if (typeof CityStorage.addCoins === 'function') CityStorage.addCoins(reward);
      if (typeof CityStorage.addXp === 'function') {
        const up = CityStorage.addXp(xpGain);
        if (up && typeof up.level === 'number') this.level = up.level;
      }
      const prof = CityStorage.get ? CityStorage.get() : {};
      const done = Array.isArray(prof.missionsCompleted) ? prof.missionsCompleted.slice() : [];
      if (!done.includes(fm.def.id)) done.push(fm.def.id);
      if (typeof CityStorage.save === 'function') {
        CityStorage.save({ missionsCompleted: done, activeMission: null });
      }
    }
    this.activeMission = null;
    if (typeof this._toast === 'function') this._toast(`AIR MISSION COMPLETE +${reward} • +${xpGain}XP`, 2200);
  }

  _flightText() {
    if (!this.flightMode) return 'ALT 0m';
    return `ALT ${Math.round(this.flightAltitude || 0)}m`;
  }

  _updateVehicleButtons() {
    const curType = this.currentVehicle || (this.car && this.car.typeKey) || '';
    const isHeli = curType === 'helicopter' || curType === 'army_helicopter' || curType === 'mini_chopper';

    if (!isHeli && this.flightMode) {
      this.flightMode = false;
      this.flightAltitude = 0;
      if (this.car) {
        this.car.rotors = [];
        if (this.car.chassis && this.car.chassis.position) {
          this.car.chassis.position.y = 0;
        }
        if (this.car.group && this.car.group.position) this.car.group.position.y = 0;
      }
    }

    const heliIds = ['touch-fly', 'flight-hud'];
    for (let i = 0; i < heliIds.length; i++) {
      const el = document.getElementById(heliIds[i]);
      if (!el) continue;
      el.classList.toggle('hidden', !isHeli);
    }

    const steerGroup = document.getElementById('steer-buttons');
    if (steerGroup) {
      steerGroup.classList.toggle('hidden', Boolean(this.onFoot));
    }
  }

  _toggleFlight() {
    const v=this.currentVehicle || '';
    if (!v.includes('helicopter') && v !== 'mini_chopper') {
      this._toast('SELECT A HELICOPTER TO FLY', 1800);
      return;
    }
    this.flightMode = !this.flightMode;
    if (this.car && this.car.group) this.car.group.visible = true;
    const alt = (typeof FLIGHT !== 'undefined' && typeof FLIGHT.liftPerSec === 'number') ? FLIGHT.liftPerSec : 14;
    if (this.flightMode) {
      const roofStart = this.car && this.car.group ? this._buildingTopAt(this.car.group.position.x, this.car.group.position.z, this.car.group.position.y || 0) : 0;
      this.flightAltitude = roofStart > 0 ? roofStart + 1.2 : 8;
      this._flightVel = 0;
      this._flightYawRate = 0;
      if (this.car && this.car.group && this.car.group.position) {
        this.car.group.position.y = this.flightAltitude;
      }
      if (this.car && this.car.chassis && this.car.chassis.position) {
        this.car.chassis.position.y = 0;
      }
      if (typeof this._toast === 'function') this._toast('AIR MODE - TAXI & PIZZA JOBS WORK FROM SKY', 2200);
    } else {
      this.flightAltitude = 0;
      this._flightVel = 0;
      this._flightYawRate = 0;
      if (this.car && this.car.chassis && this.car.chassis.position) {
        this.car.chassis.position.y = 0;
        this.car.chassis.rotation.x = 0;
        this.car.chassis.rotation.z = 0;
      }
      if (this.car && this.car.group && this.car.group.position) this.car.group.position.y = 0;
      if (typeof this._toast === 'function') this._toast('LANDED', 1500);
    }
    this._updateHud();
  }


  _buildingTopAt(x, z, alt = 0) {
    if (!this.world) return 0;
    const cols = typeof this.world.getColliders === 'function'
      ? this.world.getColliders() : (this.world.colliders || []);
    let top = 0;
    for (const c of cols) {
      if (!c || typeof c.height !== 'number') continue;
      let minX, maxX, minZ, maxZ;
      if (typeof c.minX === 'number' && typeof c.maxX === 'number') {
        minX = c.minX; maxX = c.maxX; minZ = c.minZ; maxZ = c.maxZ;
      } else if (typeof c.x === 'number' && typeof c.halfW === 'number') {
        minX = c.x - c.halfW; maxX = c.x + c.halfW;
        minZ = c.z - c.halfD; maxZ = c.z + c.halfD;
      } else continue;
      // Raised spans (tunnel roofs, skybridges) only count as a landing surface
      // when the aircraft is already at or above their base - otherwise flying
      // under one would yank it up through the roof.
      if (typeof c.minY === 'number' && alt < c.minY - 0.5) continue;
      if (x >= minX && x <= maxX && z >= minZ && z <= maxZ && c.height > top) top = c.height;
    }
    return top;
  }

  _flightBlocked(x, z, alt) {
    if (!this.world) return false;
    const cols = typeof this.world.getColliders === 'function'
      ? this.world.getColliders() : (this.world.colliders || []);
    for (const c of cols) {
      if (!c) continue;
      let minX, maxX, minZ, maxZ;
      if (typeof c.minX === 'number' && typeof c.maxX === 'number') {
        minX = c.minX; maxX = c.maxX; minZ = c.minZ; maxZ = c.maxZ;
      } else if (typeof c.x === 'number' && typeof c.halfW === 'number') {
        minX = c.x - c.halfW; maxX = c.x + c.halfW;
        minZ = c.z - c.halfD; maxZ = c.z + c.halfD;
      } else continue;
      const topY = typeof c.maxY === 'number' ? c.maxY
        : (typeof c.height === 'number' ? c.height : 26);
      const baseY = typeof c.minY === 'number' ? c.minY : 0;
      // Skip when wholly below a raised structure (tunnel bore, skybridge span)
      // or well above it - otherwise a roof reads as an invisible wall.
      if (alt < baseY - 0.5) continue;
      if (alt >= topY + 2) continue;
      if (x > minX - 2 && x < maxX + 2 && z > minZ - 2 && z < maxZ + 2) return true;
    }
    const surfaces = this.world.elevatedSurfaces || [];
    for (const s of surfaces) {
      if (!s) continue;
      const top = Math.max(s.y0 || 0, s.y1 || 0);
      if (alt >= top + 2.5) continue;
      const dx = s.bx - s.ax;
      const dz = s.bz - s.az;
      const len2 = dx * dx + dz * dz;
      if (len2 < 0.001) continue;
      const t = clamp(((x - s.ax) * dx + (z - s.az) * dz) / len2, 0, 1);
      if (Math.hypot(x - (s.ax + dx * t), z - (s.az + dz * t)) < (s.width || 14) * 0.5 + 3) return true;
    }
    return false;
  }

_updateFlight(dt = 0, input = {}) {
    if (!this.flightMode || !this.car || this.state !== 'play' || this.paused) return;
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    const cfg = typeof FLIGHT !== 'undefined' ? FLIGHT : { liftPerSec: 14, maxAltitude: 120, rotorSpeed: 12, forwardSpeed: 34 };
    const chassis = this.car.chassis;
    if (!chassis || !chassis.position) return;

    const yawRaw = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const steerAxis = Math.abs(yawRaw) > 0
      ? yawRaw
      : (typeof input.steer === 'number' && Math.abs(input.steer) > 0.02 ? -input.steer : 0);
    this._flightYawRate = lerp(this._flightYawRate || 0, steerAxis * 1.9, Math.min(1, safeDt * 10));
    // One authoritative heading (like the car). The chassis stays unrotated relative
    // to the group so the nose never doubles its turn when steering left/right.
    this.car.heading = (typeof this.car.heading === 'number' ? this.car.heading : 0) + this._flightYawRate * safeDt;
    chassis.rotation.y = 0;
    const hasSteerInput = Math.abs(yawRaw) > 0 || (typeof input.steer === 'number' && Math.abs(input.steer) > 0.02);
    if (!hasSteerInput) {
      const yawDamp = (typeof FLIGHT !== 'undefined' && typeof FLIGHT.yawDamp === 'number') ? FLIGHT.yawDamp : 8.5;
      this._flightYawRate = lerp(this._flightYawRate || 0, 0, Math.min(1, safeDt * yawDamp));
    }
    const bankAngle = clamp(-(this._flightYawRate || 0) * 0.16, -0.26, 0.26);
    chassis.rotation.z = lerp(chassis.rotation.z || 0, this.flightMode ? bankAngle : 0, Math.min(1, safeDt * 8));
    if (!this.flightMode) {
      chassis.rotation.x = lerp(chassis.rotation.x || 0, 0, Math.min(1, safeDt * 10));
    }
    const throttle = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
    const boostMul = input.nos ? 1.55 : 1.0;
    const targetSpeed = throttle * (cfg.forwardSpeed || 34) * boostMul;
    this._flightVel = lerp(this._flightVel || 0, targetSpeed, Math.min(1, safeDt * 5.2));

    const heading = this.car.heading || 0;
    const groupPos = this.car.group && this.car.group.position ? this.car.group.position : null;
    const stepX = -Math.sin(heading) * this._flightVel * safeDt;
    const stepZ = -Math.cos(heading) * this._flightVel * safeDt;
    const alt = this.flightAltitude || 0;
    if (groupPos) {
      if (!this._flightBlocked(groupPos.x + stepX, groupPos.z + stepZ, alt)) {
        groupPos.x += stepX;
        groupPos.z += stepZ;
      } else {
        this._flightVel *= 0.4;
      }
      this.car.group.rotation.y = heading;
    } else {
      if (!this._flightBlocked(chassis.position.x + stepX, chassis.position.z + stepZ, alt)) {
        chassis.position.x += stepX;
        chassis.position.z += stepZ;
      } else {
        this._flightVel *= 0.4;
      }
    }

        const rates = Array.isArray(cfg.throttleRates) ? cfg.throttleRates : [0, 0.35, 0.7, 1];
        const lvlIdx = clamp(Math.round(typeof this.throttleLevel === 'number' ? this.throttleLevel : 0), 0, rates.length - 1);
        const targetClimb = rates[lvlIdx] || 0;
        const descendFactor = input && input.backward ? (typeof cfg.descendRate === 'number' ? cfg.descendRate : 1.3) : 0;
        const manualLift = (input.flyUp ? 1 : 0) - (input.flyDown ? 1 : 0);
        const desiredLift = manualLift !== 0 ? manualLift : targetClimb - descendFactor;
        const smoothRate = typeof cfg.throttleSmooth === 'number' ? cfg.throttleSmooth : 6.5;

        this._liftRate = lerp(typeof this._liftRate === 'number' ? this._liftRate : 0, desiredLift, Math.min(1, safeDt * smoothRate));
        const liftPerSec = typeof cfg.liftPerSec === 'number' ? cfg.liftPerSec : 14;
        const maxAlt = typeof cfg.maxAltitude === 'number' ? cfg.maxAltitude : 120;

        let nextAlt = (this.flightAltitude || 0) + this._liftRate * liftPerSec * safeDt;
        if (nextAlt <= 0) {
          nextAlt = 0;
          this._liftRate = 0;
          if (lvlIdx === 0) {
            this.throttleLevel = 0;
          }
        } else if (nextAlt >= maxAlt) {
          nextAlt = maxAlt;
          if (this._liftRate > 0) this._liftRate = 0;
        }

        this.flightAltitude = clamp(nextAlt, 0, maxAlt);
        // Rooftop landing: settling onto a building stops descent at its roof height.
        const roof = this._buildingTopAt(this.car.group.position.x, this.car.group.position.z, this.flightAltitude || 0);
        if (roof > 0 && this.flightAltitude < roof + 1.2) {
          // Never render the chopper inside a building while climbing or descending.
          this.flightAltitude = roof + 1.2;
          if (this._liftRate < 0) {
            this._liftRate = 0;
            this._flightVel = 0;
          }
        }
        // Group carries the altitude so the chase camera can follow; chassis stays at 0
        // relative to the group (otherwise the model renders at 2x altitude and vanishes).
        chassis.position.y = 0;
        if (this.car.group && this.car.group.position) this.car.group.position.y = this.flightAltitude;

    const liftDir = this._liftRate > 0 ? 1 : (this._liftRate < 0 ? -1 : 0);
    this.car.speed = Math.abs(this._flightVel);

    const targetPitch = clamp(-this._flightVel * 0.0075, -0.2, 0.2);
    const targetRoll = clamp(this._flightYawRate * 0.13, -0.22, 0.22);
    chassis.rotation.x = lerp(chassis.rotation.x || 0, targetPitch, Math.min(1, safeDt * 8));

    if (Array.isArray(this.car.rotors)) {
      const speedRatio = Math.min(1.5, Math.abs(this._flightVel) / Math.max(1, cfg.forwardSpeed || 34));
      const spinRate = (cfg.rotorSpeed || 12) * (0.85 + speedRatio + (liftDir !== 0 ? 0.35 : 0)) * (input.nos ? 1.45 : 1.0);
      for (let i = 0; i < this.car.rotors.length; i++) {
        const rotor = this.car.rotors[i];
        if (!rotor || !rotor.rotation) continue;
        if (i === 1) {
          rotor.rotation.x += spinRate * safeDt;
        } else {
          rotor.rotation.y += spinRate * safeDt;
        }
      }
    }

    if (this.camera && this.camera.position) {
          const wx = groupPos ? groupPos.x : chassis.position.x;
          const wz = groupPos ? groupPos.z : chassis.position.z;
          // Altitude lives on the GROUP, not the chassis. Reading chassis.y here
          // pinned the camera to the street while the chopper climbed away.
          const wy = Math.max(0, groupPos ? groupPos.y : (chassis.position.y || 0));
          const maxAlt = (typeof FLIGHT !== 'undefined' && typeof FLIGHT.maxAltitude === 'number') ? FLIGHT.maxAltitude : 120;
          const level = clamp(wy / Math.max(1, maxAlt), 0, 1);
          const yawLead = clamp((this._flightYawRate || 0) * 0.2, -0.32, 0.32);
          const camYaw = heading + yawLead;

          const dist = 13.5 + level * 2.5;
          const heightOffset = 4.8 - level * 3.6;

          let desiredX = wx + Math.sin(camYaw) * dist;
          let desiredZ = wz + Math.cos(camYaw) * dist;
          let desiredY = Math.max(1.5, wy + heightOffset);

          if (this.world && Array.isArray(this.world.colliders)) {
            for (let i = 0; i < this.world.colliders.length; i++) {
              const col = this.world.colliders[i];
              if (!col) continue;
              const cx = ((col.minX || 0) + (col.maxX || 0)) * 0.5;
              const cz = ((col.minZ || 0) + (col.maxZ || 0)) * 0.5;
              const hw = Math.abs((col.maxX || 0) - (col.minX || 0)) * 0.5;
              const hd = Math.abs((col.maxZ || 0) - (col.minZ || 0)) * 0.5;
              if (Math.abs(desiredX - cx) <= hw + 2.5 && Math.abs(desiredZ - cz) <= hd + 2.5) {
                // Only dodge when the camera would actually sit inside the
                // collider's Y span - not when it is already above a low roof
                // or below a raised span (tunnel bore) it is flying under.
                const topY = typeof col.maxY === 'number' ? col.maxY
                  : (typeof col.height === 'number' ? col.height : 26);
                const baseY = typeof col.minY === 'number' ? col.minY : 0;
                if (desiredY >= topY || desiredY < baseY) continue;
                desiredY = Math.max(desiredY, wy + 11);
              }
            }
          }

          this.camera.up.set(0, 1, 0);
          this.camera.position.lerp(new THREE.Vector3(desiredX, desiredY, desiredZ), Math.min(1, safeDt * 12));

          const lookAhead = 10 + level * 6;
          const lookX = wx - Math.sin(heading) * lookAhead;
          const lookY = wy + 1.5 + level * 3;
          const lookZ = wz - Math.cos(heading) * lookAhead;
          this.camera.lookAt(lookX, lookY, lookZ);
        }
    if (this.camera && typeof this.camera.fov === 'number') {
      const spdRatio = Math.min(1, Math.abs(this._flightVel || 0) / Math.max(1, cfg.forwardSpeed || 34));
      const targetFov = input && input.nos ? 68 : (62 + spdRatio * 4);
      const nextFov = lerp(this.camera.fov, targetFov, Math.min(1, safeDt * 6));
      if (Math.abs(nextFov - this.camera.fov) > 0.02) {
        this.camera.fov = nextFov;
        if (typeof this.camera.updateProjectionMatrix === 'function') {
          this.camera.updateProjectionMatrix();
        }
      }
    }
    if (input && input.nos && this.effects && typeof this.effects.shake === 'function') {
      this.effects.shake(0.06);
    }
  }

  _ensurePlayerMesh() {
  if (this.player && this.player.mesh) return this.player.mesh;
  if (!this.scene || typeof THREE === 'undefined') return null;

  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.7 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.65 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.85 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.72, 0.3), shirtMat);
  torso.position.y = 1.05;
  torso.castShadow = true;
  group.add(torso);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.08, 0.32), pantsMat);
  belt.position.y = 0.72;
  group.add(belt);

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.18), packMat);
  pack.position.set(0, 1.04, -0.24);
  pack.castShadow = true;
  group.add(pack);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), skinMat);
  head.position.y = 1.62;
  head.castShadow = true;
  group.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.235, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.set(0, 1.66, -0.02);
  hair.rotation.x = -0.15;
  group.add(hair);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.08), skinMat);
  nose.position.set(0, 1.59, 0.21);
  group.add(nose);

  const armGeo = new THREE.BoxGeometry(0.15, 0.56, 0.15);
  const handGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  const legGeo = new THREE.BoxGeometry(0.18, 0.66, 0.18);
  const shoeGeo = new THREE.BoxGeometry(0.2, 0.12, 0.3);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.35, 1.28, 0);
  const lArm = new THREE.Mesh(armGeo, shirtMat);
  lArm.position.y = -0.26;
  lArm.castShadow = true;
  const lHand = new THREE.Mesh(handGeo, skinMat);
  lHand.position.y = -0.56;
  leftArm.add(lArm, lHand);
  group.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.35, 1.28, 0);
  const rArm = new THREE.Mesh(armGeo, shirtMat);
  rArm.position.y = -0.26;
  rArm.castShadow = true;
  const rHand = new THREE.Mesh(handGeo, skinMat);
  rHand.position.y = -0.56;
  rightArm.add(rArm, rHand);
  group.add(rightArm);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.14, 0.68, 0);
  const lLeg = new THREE.Mesh(legGeo, pantsMat);
  lLeg.position.y = -0.33;
  lLeg.castShadow = true;
  const lShoe = new THREE.Mesh(shoeGeo, shoeMat);
  lShoe.position.set(0, -0.62, 0.05);
  leftLeg.add(lLeg, lShoe);
  group.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.14, 0.68, 0);
  const rLeg = new THREE.Mesh(legGeo, pantsMat);
  rLeg.position.y = -0.33;
  rLeg.castShadow = true;
  const rShoe = new THREE.Mesh(shoeGeo, shoeMat);
  rShoe.position.set(0, -0.62, 0.05);
  rightLeg.add(rLeg, rShoe);
  group.add(rightLeg);

  this.scene.add(group);
  this.player.mesh = group;
  this.player.leftArm = leftArm;
  this.player.rightArm = rightArm;
  this.player.leftLeg = leftLeg;
  this.player.rightLeg = rightLeg;
  this.player.phase = 0;
  return group;
}

_enterFoot() {
  if (this.onFoot || !this.car || !this.car.chassis) return;
    if (this._enteredVehicle && this._enteredVehicle.obj) {
      const prev = this._enteredVehicle;
      if (prev.kind === 'traffic' && this.world && typeof this.world._respawnTrafficAgent === 'function') {
        const refPos = this.car && typeof this.car.getPosition === 'function'
          ? this.car.getPosition()
          : { x: this.player?.x || 0, z: this.player?.z || 0 };
        prev.obj.visible = true;
        this.world._respawnTrafficAgent(prev.agent, refPos, false);
      } else {
        prev.obj.visible = true;
      }
      this._enteredVehicle = null;
    }
  const pos = (typeof this.car.getPosition === 'function') ? this.car.getPosition() : { x: 0, z: 0 };
  const heading = typeof this.car.heading === 'number' ? this.car.heading : (this.car.chassis.rotation ? this.car.chassis.rotation.y : 0);

  this.player.x = (pos.x || 0) + Math.cos(heading) * 2.2;
  // Exit onto whatever the car is standing on (flyover deck, parking ramp),
  // not y=0 - otherwise stepping out on an elevated road drops you to the street.
  const exitX = this.player.x;
  const exitZ = (pos.z || 0) - Math.sin(heading) * 2.2;
  this.player.y = (this.car && typeof this.car._surfaceHeightAt === 'function')
    ? this.car._surfaceHeightAt(exitX, exitZ, pos.y || 0)
    : (pos.y || 0);
  this.player.z = exitZ;
  this.player.heading = heading;
  this.player.health = typeof this.health === 'number' ? this.health : 100;

  const mesh = this._ensurePlayerMesh();
  if (mesh) {
    mesh.position.set(this.player.x, this.player.y || 0, this.player.z);
    mesh.rotation.y = this.player.heading;
    mesh.visible = true;
  }

  this.flightMode = false;
  this.throttleLevel = 0;
  this.onFoot = true;
  this.enemies = [];
  this.touchInput.gas = false;
  this.touchInput.brake = false;
  this.touchInput.nos = false;
  if (typeof this._toast === 'function') this._toast('ON FOOT — USE GAS/REV/STEER & FIRE', 1500);
  if (typeof this._updateHud === 'function') this._updateHud();
}

  _exitFoot() {
    if (!this.onFoot) return;
    this.aiming = false;
    const px = this.player && typeof this.player.x === 'number' ? this.player.x : 0;
    const pz = this.player && typeof this.player.z === 'number' ? this.player.z : 0;
    const pHeading = this.player && typeof this.player.heading === 'number' ? this.player.heading : 0;
    const maxDist = 11;

    let best = null;
    if (this.world && typeof this.world.findNearestEnterableVehicle === 'function') {
      best = this.world.findNearestEnterableVehicle(px, pz, maxDist);
    }

    this._enteredVehicle = null;

    if (best && best.obj && best.obj.position && this.car) {
      const targetPos = best.obj.position;
      const targetYaw = typeof best.agent?.heading === 'number'
        ? best.agent.heading
        : (best.obj.rotation ? best.obj.rotation.y : pHeading);
      const nextType = best.typeKey || this.currentVehicle || 'coupe';

      if (nextType && typeof VEHICLE_TYPES !== 'undefined' && VEHICLE_TYPES[nextType] && typeof this.car.setVehicleType === 'function') {
        this.currentVehicle = nextType;
        this.car.typeKey = nextType;
        this.car.vehicleType = nextType;
        this.car.setVehicleType(nextType);
      }

      if (this.car.group && this.car.group.position) {
        this.car.group.position.set(targetPos.x || 0, 0, targetPos.z || 0);
        this.car.group.rotation.y = targetYaw;
      } else if (this.car.chassis && this.car.chassis.position) {
        this.car.chassis.position.set(targetPos.x || 0, 0, targetPos.z || 0);
        this.car.chassis.rotation.y = targetYaw;
      }
      this.car.heading = targetYaw;
      this.car.speed = 0;

      best.obj.visible = false;
      this._enteredVehicle = { kind: best.kind, agent: best.agent, obj: best.obj };

      if (typeof this._toast === 'function') {
        this._toast(`ENTERED ${String(this.currentVehicle || nextType).toUpperCase()}`, 1400);
      }
    } else if (this.car) {
      const spawnX = px + Math.sin(pHeading) * 2.5;
      const spawnZ = pz + Math.cos(pHeading) * 2.5;
      if (this.car.group && this.car.group.position) {
        this.car.group.position.set(spawnX, 0, spawnZ);
        this.car.group.rotation.y = pHeading;
      } else if (this.car.chassis && this.car.chassis.position) {
        this.car.chassis.position.set(spawnX, 0, spawnZ);
        this.car.chassis.rotation.y = pHeading;
      }
      this.car.heading = pHeading;
      this.car.speed = 0;
      if (typeof this._toast === 'function') this._toast('ENTERED VEHICLE', 1300);
    }

    if (this.player && this.player.mesh) {
      this.player.mesh.visible = false;
    }
    this.onFoot = false;
    if (typeof this._updateHud === 'function') this._updateHud();
  }

  _tryJump() {
    if (!this.onFoot || this.state !== 'play' || this.paused) return false;
    if ((this._jumpCooldown || 0) > 0) return false;
    this._jumpTimer = 0.45;
    this._jumpCooldown = 0.8;
    return true;
  }

  _tryDodge(dirKey) {
    if (!this.onFoot || this.state !== 'play' || this.paused) return false;
    if ((this._dodgeCooldown || 0) > 0 || (this._dodgeTimer || 0) > 0) return false;
    const h = this.player.heading || 0;
    const fwd = { x: Math.sin(h), z: Math.cos(h) };
    const right = { x: Math.cos(h), z: -Math.sin(h) };
    let key = dirKey;
    if (!key) {
      const dial = (this.touchInput && typeof this.touchInput.footMove === 'number') ? this.touchInput.footMove : 0;
      const steer = (this.touchInput && typeof this.touchInput.footSteer === 'number') ? this.touchInput.footSteer : 0;
      key = dial < -0.2 ? 'backward' : Math.abs(steer) > 0.2 ? (steer > 0 ? 'left' : 'right') : 'forward';
    }
    this._dodgeVec = key === 'backward' ? { x: -fwd.x, z: -fwd.z }
      : key === 'left' ? { x: -right.x, z: -right.z }
        : key === 'right' ? right : fwd;
    this._dodgeTimer = 0.25;
    this._dodgeCooldown = 1.5;
    if (typeof this._toast === 'function') this._toast('EVASIVE MOVE', 700);
    return true;
  }

_updateFoot(dt = 0, input = {}) {
  if (!this.onFoot || this.state !== 'play' || this.paused) return;
  const safeDt = Math.min(Math.max(dt, 0), 0.05);
  this._fireCooldown = Math.max(0, (this._fireCooldown || 0) - safeDt);
  this._jumpCooldown = Math.max(0, (this._jumpCooldown || 0) - safeDt);
  if ((this._jumpTimer || 0) > 0) this._jumpTimer = Math.max(0, this._jumpTimer - safeDt);

  const touchSteer = (typeof this.touchInput.footSteer === 'number') ? this.touchInput.footSteer : 0;
  const steerRaw = (input.left ? 1 : 0) - (input.right ? 1 : 0) + touchSteer;
  const steerVal = Math.abs(steerRaw) > 0
    ? steerRaw
    : (typeof input.steer === 'number' && Math.abs(input.steer) > 0.02 ? -input.steer : 0);
  this.player.heading += clamp(steerVal, -1, 1) * 2.8 * safeDt;

  const dialMove = (this.touchInput && typeof this.touchInput.footMove === 'number') ? this.touchInput.footMove : 0;
  const moveDir = clamp(((input.forward ? 1 : 0) - (input.backward ? 1 : 0)) + dialMove, -1, 1);
  this._dodgeCooldown = Math.max(0, (this._dodgeCooldown || 0) - safeDt);
  const dirNow = input.left ? 'left' : input.right ? 'right' : input.forward ? 'forward' : input.backward ? 'backward' : '';
  if (!this._dirTap) this._dirTap = { key: '', taps: {} };
  if (dirNow && dirNow !== this._dirTap.key) {
    const nowT = this.elapsedTime || 0;
    const lastT = this._dirTap.taps[dirNow];
    if (typeof lastT === 'number' && nowT - lastT < 0.35) this._tryDodge(dirNow);
    this._dirTap.taps[dirNow] = nowT;
  }
  this._dirTap.key = dirNow;
  let dodgeDX = 0, dodgeDZ = 0;
  if ((this._dodgeTimer || 0) > 0) {
    this._dodgeTimer = Math.max(0, this._dodgeTimer - safeDt);
    const dv = this._dodgeVec || { x: 0, z: 0 };
    dodgeDX = dv.x * 16 * safeDt;
    dodgeDZ = dv.z * 16 * safeDt;
  }
  const walkSpeed = input.nos ? 11.5 : 6.2;
  this._footMoving = Math.abs(moveDir) > 0.01;
  this._footRunning = Boolean(input.nos);
  const nextX = this.player.x + Math.sin(this.player.heading) * moveDir * walkSpeed * safeDt + dodgeDX;
  const nextZ = this.player.z + Math.cos(this.player.heading) * moveDir * walkSpeed * safeDt + dodgeDZ;

  let blocked = false;
  if (this.world && Array.isArray(this.world.colliders)) {
        const feetY = this.player.y || 0;
        for (let i = 0; i < this.world.colliders.length; i++) {
          const cc = this.world.colliders[i];
          if (!cc) continue;
          // Height-bounded spans (tunnel roofs) only block when the walker's
          // body actually overlaps their Y span - passing underneath is fine.
          if (typeof cc.minY === 'number' && feetY + 1.8 <= cc.minY) continue;
          if (typeof cc.maxY === 'number' && feetY >= cc.maxY) continue;
          if ((this._jumpTimer || 0) > 0 && (cc.height || 0) <= 1.1) continue;
          const wdt = Math.abs((cc.maxX || 0) - (cc.minX || 0));
          const dep = Math.abs((cc.maxZ || 0) - (cc.minZ || 0));
          if (wdt < 3 && dep < 3) continue;
          if (nextX > (cc.minX || 0) - 0.45 && nextX < (cc.maxX || 0) + 0.45 &&
              nextZ > (cc.minZ || 0) - 0.45 && nextZ < (cc.maxZ || 0) + 0.45) {
            blocked = true;
            break;
          }
        }
      }

  if (!blocked) {
    this.player.x = nextX;
    this.player.z = nextZ;
  }

  const mesh = this._ensurePlayerMesh();
  if (mesh) {
    const jumpT = this._jumpTimer || 0;
    const hop = jumpT > 0 ? Math.sin((1 - jumpT / 0.45) * Math.PI) * 0.9 : 0;
    mesh.position.set(this.player.x, (this.player.y || 0) + hop, this.player.z);
    mesh.rotation.y = this.player.heading;
    mesh.visible = true;
  }

  const isMoving = (typeof moveDir !== 'undefined' ? Math.abs(moveDir) : 1) > 0.01;
  if (this.player.leftArm && this.player.rightArm && this.player.leftLeg && this.player.rightLeg) {
    this.player.phase = (this.player.phase || 0) + (walkSpeed ? safeDt * 7.5 : safeDt * 1.2);
    const swing = Math.sin(this.player.phase) * 0.6;
    this.player.leftArm.rotation.x = -swing * 0.9;
    this.player.rightArm.rotation.x = swing * 0.9;
    this.player.leftLeg.rotation.x = swing;
    this.player.rightLeg.rotation.x = -swing;
  }

}

  _reload() {
    const wKey = this.weapon || 'fists';
    if (wKey === 'fists' || this._reloadTimer > 0) return;
    const cap = (typeof WEAPONS !== 'undefined' && WEAPONS[wKey] && WEAPONS[wKey].ammo) || 12;
    const cur = typeof this.ammo[wKey] === 'number' ? this.ammo[wKey] : 0;
    const reserve = typeof this.reserveAmmo[wKey] === 'number' ? this.reserveAmmo[wKey] : 0;
    const take = Math.min(cap - cur, reserve);
    if (take <= 0) {
      if (typeof this._toast === 'function') this._toast('NO RESERVE AMMO', 1300);
      return;
    }
    this.ammo[wKey] = cur + take;
    this.reserveAmmo[wKey] = reserve - take;
    this._reloadTimer = 1.2;
    if (typeof CityStorage.save === 'function') CityStorage.save({ reserveAmmo: this.reserveAmmo });
    if (typeof this._toast === 'function') this._toast('RELOADING...', 1200);
    this._updateHud();
  }

_shoot() {
  const inVehicle = !this.onFoot && this.car && !this.flightMode && !this.rideMode;
  if ((!this.onFoot && !inVehicle) || this.state !== 'play' || this.paused) return;
  if (this._reloadTimer > 0) return;
  if (this.activeMission && this.activeMission.def && this.activeMission.def.type === 'photo') {
    this._takePhoto();
    return;
  }
  if (typeof SURVIVAL !== 'undefined') {
    this.wanted = Math.min(SURVIVAL.wantedMax || 5, (this.wanted || 0) + 0.04);
  }
  if ((this._fireCooldown || 0) > 0) return;

  const wKey = this.weapon || 'fists';
  const cfg = (typeof WEAPONS !== 'undefined' && WEAPONS[wKey]) ? WEAPONS[wKey] : { damage: 8, range: 3, cooldown: 0.4, ammo: Infinity };
  const dual = Boolean(this.dualWield && wKey !== 'fists');
  const inRangeMission = Boolean(this.activeMission && this.activeMission.def && this.activeMission.def.type === 'range_challenge');
  const curAmmo = (wKey === 'fists' || inRangeMission) ? Infinity : (this.ammo && typeof this.ammo[wKey] === 'number' ? this.ammo[wKey] : 0);

  if (wKey !== 'fists' && curAmmo <= 0) {
    this.weapon = 'fists';
    if (typeof this._toast === 'function') this._toast('OUT OF AMMO — SWITCHED TO FISTS', 1400);
    if (typeof this._updateHud === 'function') this._updateHud();
    return;
  }

  this._fireCooldown = (cfg.cooldown || 0.3) * (dual ? 0.6 : 1);
  // Part B+: recoil kick + accuracy penalty (decays in _loop; no physics change)
  const recoilKick = (wKey === 'fists') ? 0.04 : (wKey === 'rifle' ? 0.16 : wKey === 'smg' ? 0.08 : 0.12);
  this._recoil = Math.min(1, (this._recoil || 0) + recoilKick);
  const cone = (this._dodgeTimer || 0) > 0 ? 0.4 : (this.onFoot ? (0.65 + (this._recoil || 0) * 0.15) : 0.5);
  this.audio.gunshot();
  if (wKey !== 'fists' && this.ammo && !inRangeMission) {
    const spend = dual && curAmmo >= 2 ? 2 : 1;
    this.ammo[wKey] = Math.max(0, curAmmo - spend);
  }

  const origin = this.onFoot && this.player ? this.player : this.car.getPosition();
  const heading = this.onFoot && this.player ? (this.player.heading || 0) : (this.car.heading || 0);
  const fx = this.onFoot ? Math.sin(heading) : -Math.sin(heading);
  const fz = this.onFoot ? Math.cos(heading) : -Math.cos(heading);
  // Step 102: additive vertical aim (default 0; horizontal cone checks unchanged)
  const pitch = clamp((this._aimPitch || 0), -1.2, 1.2);
  const range = cfg.range || 10;

  if (Array.isArray(this.enemies)) {
    for (let i = 0; i < this.enemies.length; i++) {
      const en = this.enemies[i];
      if (!en || !en.alive) continue;
      const dx = en.x - origin.x;
      const dz = en.z - origin.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= range && dist > 0.001) {
        const dot = (dx / dist) * fx + (dz / dist) * fz;
        if (dot > cone || wKey === 'fists') {
          let headshot = pitch < -0.2;
          // actual head-mesh hit-volume: named `head`, aiming down + in range + head-height
          if (this.onFoot) {
            try {
              const headMesh = en.mesh && typeof en.mesh.getObjectByName === 'function' ? en.mesh.getObjectByName('head') : null;
              if (headMesh) {
                const hp = new THREE.Vector3(); headMesh.getWorldPosition(hp);
                const headAbove = (hp.y - (this.player.y || 0)) > 1.2;
                const hdist = Math.hypot(hp.x - this.player.x, hp.z - this.player.z);
                if (pitch < -0.15 && headAbove && hdist <= range) headshot = true;
              }
            } catch (_e) {}
          }
          this._damageEnemy(i, (cfg.damage || 10) * (dual ? 1.6 : 1), { headshot });
          if (typeof this._hitMarker === 'function') this._hitMarker();
          break;
        }
      }
    }
  }
  // Step 95: shoot-to-destroy a vehicle (shoot_vehicle mission); marked target only
  const shootVehicles = Boolean(this.activeMission && this.activeMission.def && this.activeMission.def.type === 'shoot_vehicle');
  if (shootVehicles && wKey !== 'fists' && this.world && Array.isArray(this.world.trafficPool)) {
    const vehicleTarget = this.activeMission.vehicleTarget || null;
    for (const agent of this.world.trafficPool) {
      if (!agent || !agent.group || agent._destroyed) continue;
      if (vehicleTarget && agent !== vehicleTarget) continue;
      const dx = agent.group.position.x - origin.x;
      const dz = agent.group.position.z - origin.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= range && dist > 0.001) {
        const dot = (dx / dist) * fx + (dz / dist) * fz;
        if (dot > cone) { this._destroyVehicle(agent); if (typeof this._hitMarker === 'function') this._hitMarker(); break; }
      }
    }
  }
  let hitTarget = false;
  if (inRangeMission && Array.isArray(this._miniTargets)) {
    for (const t of this._miniTargets) {
      if (!t || !t.mesh) continue;
      const dx = t.mesh.position.x - origin.x;
      const dz = t.mesh.position.z - origin.z;
      const dist = Math.hypot(dx, dz);
      if (dist > range || dist < 0.001) continue;
      const dot = (dx / dist) * fx + (dz / dist) * fz;
      if (dot <= 0.82) continue;
      hitTarget = true;
      const mState = this.activeMission;
      mState.combo = Math.min(4, (mState.combo || 0) + 1);
      const points = (dot > 0.96 ? 100 : 40) * mState.combo;
      mState.score = (mState.score || 0) + points;
      if (this.effects && typeof this.effects.impact === 'function') {
        this.effects.impact({ x: t.mesh.position.x, y: 1.4, z: t.mesh.position.z });
      }
      if (typeof this._toast === 'function') this._toast(`+${points} PTS • ${mState.combo}X`, 900);
      break;
    }
  }
  if (inRangeMission && !hitTarget && this.activeMission) this.activeMission.combo = 0;
  if (typeof this._updateHud === 'function') this._updateHud();
}

  _takePhoto() {
    const m = this.activeMission;
    if (!m || !Array.isArray(m.photoTargets)) return;
    if ((this._fireCooldown || 0) > 0) return;
    this._fireCooldown = 0.5;
    if (this.audio && typeof this.audio.shutter === 'function') this.audio.shutter();
    const p = this.onFoot && this.player ? this.player : this.car.getPosition();
    const h = this.onFoot && this.player ? (this.player.heading || 0) : (this.car.heading || 0);
    const fx = this.onFoot ? Math.sin(h) : -Math.sin(h);
    const fz = this.onFoot ? Math.cos(h) : -Math.cos(h);
    let best = null;
    let bestDot = 0.7;
    for (const t of m.photoTargets) {
      if (!t || t.taken) continue;
      const dx = t.x - p.x;
      const dz = t.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > 45 || d < 2) continue;
      const dot = (dx / d) * fx + (dz / d) * fz;
      if (dot > bestDot) { bestDot = dot; best = t; }
    }
    if (!best) {
      if (typeof this._toast === 'function') this._toast('NO SUBJECT IN FRAME', 1200);
      return;
    }
    best.taken = true;
    if (best.mesh) best.mesh.visible = false;
    m.progress = (m.progress || 0) + 1;
    if (typeof this._toast === 'function') this._toast(`PHOTO ${m.progress}/${m.target}`, 1200);
    if (m.progress >= m.target && typeof this._completeMission === 'function') this._completeMission();
    else if (typeof this._updateHud === 'function') this._updateHud();
  }

  _spawnWave(count = 4) {
    this.enemies = [];
    if (typeof this._spawnEnemies === 'function') this._spawnEnemies(count);
  }

  _spawnEnemies(count = 5) {
    if (!this.scene || typeof THREE === 'undefined') return;
    const baseCfg = typeof ENEMIES !== 'undefined' ? ENEMIES : { health: 60, damage: 8, speed: 3.2, attackRange: 10, spawnCount: 5, respawnSec: 20 };
    const spawnCount = Math.max(1, Math.min(6, count || baseCfg.spawnCount || 5));
    const p = this.onFoot && this.player ? this.player : (this.car && typeof this.car.getPosition === 'function' ? this.car.getPosition() : { x: 0, z: 0 });
    const col = this.world && Array.isArray(this.world.colliders) ? this.world.colliders : [];

    for (let i = 0; i < spawnCount; i++) {
      let x = (p.x || 0) + 24;
      let z = (p.z || 0) + 12;
      for (let t = 0; t < 16; t++) {
        const a = Math.random() * Math.PI * 2;
        const r = 18 + Math.random() * 30;
        const cx = (p.x || 0) + Math.cos(a) * r;
        const cz = (p.z || 0) + Math.sin(a) * r;
        let blocked = false;
        for (let cIdx = 0; cIdx < col.length; cIdx++) {
          const cc = col[cIdx];
          if (!cc) continue;
          // Ground spawns are fine beneath raised spans (tunnel bore, skybridge).
          if (typeof cc.minY === 'number' && cc.minY > 2.5) continue;
          const wdt = Math.abs((cc.maxX || 0) - (cc.minX || 0));
          const dep = Math.abs((cc.maxZ || 0) - (cc.minZ || 0));
          if (wdt < 3 && dep < 3) continue;
          if (cx > (cc.minX || 0) - 0.6 && cx < (cc.maxX || 0) + 0.6 &&
              cz > (cc.minZ || 0) - 0.6 && cz < (cc.maxZ || 0) + 0.6) {
            blocked = true;
            break;
          }
        }
        if (!blocked) { x = cx; z = cz; break; }
      }

      const group = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.75, 0.32),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65 })
      );
      body.position.y = 1.05;
      body.castShadow = true;
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0xe0ac69, roughness: 0.7 })
      );
      head.position.y = 1.62;
      head.castShadow = true;
      head.name = 'head';   // Step 102: named head hit-volume
      group.add(body, head);
      group.position.set(x, 0, z);
      if (this.scene) this.scene.add(group);

      this.enemies.push({ x, z, hp: baseCfg.health || 60, alive: true, attackCooldown: 0, mesh: group });
    }
  }


_damageEnemy(index, dmg = 10, meta = {}) {
  const en = Array.isArray(this.enemies) ? this.enemies[index] : null;
  if (!en || !en.alive) return;
  en.hp -= dmg;
  if (en.hp <= 0) {
    this._killEnemy(index, meta);
  }
}

  // Part B: transient hit-marker on crosshair when a shot lands
  _hitMarker() {
    const ch = document.getElementById('crosshair');
    if (!ch) return;
    ch.classList.add('hit');
    if (this._hitMarkerTimer) clearTimeout(this._hitMarkerTimer);
    this._hitMarkerTimer = setTimeout(() => { ch.classList.remove('hit'); }, 150);
  }

  // Step 95: destroy a traffic vehicle (shooting missions); stays removed.
  _destroyVehicle(agent) {
    if (!agent || agent._destroyed) return;
    agent._destroyed = true;
    if (agent.group) agent.group.visible = false;
  }

_killEnemy(index, meta = {}) {
  const en = Array.isArray(this.enemies) ? this.enemies[index] : null;
  if (!en || !en.alive) return;
  en.alive = false;
  // hit metadata (optional; NOT used to rebalance anything)
  this._lastKillMeta = (meta && typeof meta === 'object') ? meta : {};
  en.hp = 0;
  if (en.mesh) en.mesh.visible = false;
  this.combatKills = (this.combatKills || 0) + 1;
  if (typeof SURVIVAL !== 'undefined') this.wanted = Math.min(SURVIVAL.wantedMax || 5, (this.wanted || 0) + 0.05);
  if (this.activeMission && this.activeMission.def && this.activeMission.def.type === 'combat') {
    this.activeMission.progress = (this.combatKills || 0) - (this.activeMission.baseKills || 0);
    if (this.activeMission.progress >= (this.activeMission.target || 5)) {
      this._completeMission();
    }
  }
  if (this.activeMission && this.activeMission.def && this.activeMission.def.type === 'stealth') {
    this.activeMission.progress = (this.activeMission.progress || 0) + 1;
    if (this.activeMission.progress >= (this.activeMission.target || 4)) {
      this._completeMission();
    }
  }
  if (typeof CityStorage !== 'undefined' && typeof CityStorage.addCoins === 'function') {
    CityStorage.addCoins(35);
  }
  if (typeof this._toast === 'function') this._toast('TARGET DOWN +$35', 1100);
}

_updateEnemies(dt = 0) {
  const safeDt = Math.min(Math.max(dt, 0), 0.05);
  const cfg = typeof ENEMIES !== 'undefined' ? ENEMIES : { health: 60, damage: 8, speed: 3.2, attackRange: 10, respawnSec: 20 };

  if (!Array.isArray(this.enemies) || this.enemies.length === 0) {
    if (this.activeMission && this.activeMission.def && this.activeMission.def.type === 'combat') {
      this._spawnEnemies(cfg.spawnCount || 2);
    }
    return;
  }

  let anyAlive = false;
  this._playerHitCooldown = Math.max(0, (this._playerHitCooldown || 0) - safeDt);
  for (let i = 0; i < this.enemies.length; i++) {
    const en = this.enemies[i];
    if (!en || !en.alive) continue;
    anyAlive = true;
    en.attackCooldown = Math.max(0, (en.attackCooldown || 0) - safeDt);

    const dx = (this.player ? this.player.x : 0) - en.x;
    const dz = (this.player ? this.player.z : 0) - en.z;
    const dist = Math.hypot(dx, dz);

    if (en.stealthGuard && !en.alerted) {
      en.patrolAngle = (en.patrolAngle || 0) + safeDt * 0.5;
      if (en.mesh && en.mesh.rotation) en.mesh.rotation.y = en.patrolAngle;
      const fxg = Math.sin(en.patrolAngle);
      const fzg = Math.cos(en.patrolAngle);
      const dot = dist > 0.01 ? (dx / dist) * fxg + (dz / dist) * fzg : 1;
      const seen = dist < 16 && dot > 0.45;
      if (seen) en.seeTimer = (en.seeTimer || 0) + safeDt;
      else en.seeTimer = Math.max(0, (en.seeTimer || 0) - safeDt);
      if (en.seeTimer > 0.8) {
        en.alerted = true;
        if (en.coneMesh && en.coneMesh.material) en.coneMesh.material.color.setHex(0xef4444);
        if (typeof this._toast === 'function') this._toast('DETECTED - GUARDS ALERTED', 1600);
      }
      continue;
    }

    if (dist > 0.01) {
      const yaw = Math.atan2(dx, dz);
      if (en.mesh && en.mesh.rotation) en.mesh.rotation.y = yaw;
      if (dist > 2.2) {
        const moveStep = (cfg.speed || 3.2) * safeDt;
        en.x += (dx / dist) * moveStep;
        en.z += (dz / dist) * moveStep;
      }
      if (en.mesh && en.mesh.position) {
        en.mesh.position.set(en.x, 0, en.z);
      }
    }

    if (dist <= (cfg.attackRange || 10) && en.attackCooldown <= 0 && (this._playerHitCooldown || 0) <= 0 && (this._dodgeTimer || 0) <= 0) {
      en.attackCooldown = 2.2;
      this._playerHitCooldown = 1.5;
      let incoming = cfg.damage || 8;
      if (this.armor > 0) {
        const absorbed = Math.min(this.armor, incoming);
        this.armor -= absorbed;
        incoming -= absorbed;
      }
      this.health = Math.max(0, (typeof this.health === 'number' ? this.health : 100) - incoming);
      if (this.player) this.player.health = this.health;
      if (typeof SURVIVAL !== 'undefined') this.wanted = Math.min(SURVIVAL.wantedMax || 5, (this.wanted || 0) + 0.03);
      if (typeof this._updateHud === 'function') this._updateHud();
    }
  }

  if (!anyAlive) {
    this._enemyRespawnTimer = (this._enemyRespawnTimer || 0) + safeDt;
    if (this._enemyRespawnTimer >= (cfg.respawnSec || 20)) {
      this._enemyRespawnTimer = 0;
      for (let i = 0; i < this.enemies.length; i++) {
        const en = this.enemies[i];
        if (!en) continue;
        en.hp = cfg.health || 60;
        en.alive = true;
        en.attackCooldown = 0;
        if (en.mesh) en.mesh.visible = true;
      }
    }
  }
}

  // Step 78: mission-list structure validation (non-throwing; returns issues).
  // Checks id uniqueness, required fields, and sane numeric ranges so a malformed
  // entry can't silently break the mission panel or reward pipeline.
  _validateMissionList(missions = null) {
    const list = Array.isArray(missions) ? missions : (typeof MISSION_LIST !== 'undefined' ? MISSION_LIST : []);
    const issues = [];
    const ids = new Set();
    for (const m of list) {
      if (!m || typeof m !== 'object') { issues.push({ id: null, msg: 'non-object mission entry' }); continue; }
      const id = typeof m.id === 'string' ? m.id : null;
      if (!id) { issues.push({ id: m.id || null, msg: 'missing or invalid id' }); continue; }
      if (ids.has(id)) issues.push({ id, msg: 'duplicate id' });
      ids.add(id);
      if (typeof m.name !== 'string' || !m.name) issues.push({ id, msg: 'missing name' });
      if (typeof m.type !== 'string' || !m.type) issues.push({ id, msg: 'missing type' });
      if (typeof m.description !== 'string' || !m.description) issues.push({ id, msg: 'missing description' });
      if (m.minLevel !== undefined && (typeof m.minLevel !== 'number' || m.minLevel < 1)) issues.push({ id, msg: 'minLevel < 1' });
      if (m.reward !== undefined && (typeof m.reward !== 'number' || m.reward < 0)) issues.push({ id, msg: 'negative reward' });
      if (m.xp !== undefined && (typeof m.xp !== 'number' || m.xp < 0)) issues.push({ id, msg: 'negative xp' });
      if (m.timeLimit !== undefined && m.timeLimit !== null && (typeof m.timeLimit !== 'number' || m.timeLimit <= 0)) issues.push({ id, msg: 'invalid timeLimit' });
    }
    return issues;
  }

  // Step 78: cancel the active mission cleanly (teardown + state clear + HUD).
  _cancelMission(toastMsg = 'MISSION CANCELLED') {
    if (!this.activeMission) return false;
    this._clearMissionMarker();
    this.activeMission = null;
    if (typeof CityStorage !== 'undefined' && typeof CityStorage.save === 'function') {
      CityStorage.save({ activeMission: null });
    }
    if (toastMsg && typeof this._toast === 'function') this._toast(toastMsg, 1500);
    if (typeof this._updateHud === 'function') this._updateHud();
    return true;
  }

  // Story-based missions: story-typed acts reuse ACTS; act N+1 needs act N done
  _isStoryMission(mission) {
    const id = mission && mission.id ? mission.id : mission;
    const acts = typeof ACTS !== 'undefined' ? ACTS : [];
    return acts.some((a) => a.mission === id);
  }

  _isStoryUnlocked(mission) {
    if (!this._isStoryMission(mission)) return true;
    const id = mission && mission.id ? mission.id : mission;
    const acts = typeof ACTS !== 'undefined' ? ACTS : [];
    const act = acts.find((a) => a.mission === id);
    if (!act || act.id <= 1) return true;
    const prof = (typeof CityStorage !== 'undefined' && CityStorage.get) ? CityStorage.get() : (this.profile || {});
    const done = Array.isArray(prof.missionsCompleted) ? prof.missionsCompleted : [];
    const prev = acts.find((a) => a.id === act.id - 1);
    return !prev || done.includes(prev.mission);
  }

  _makeStealthGuard(en) {
    if (!en || typeof THREE === 'undefined') return;
    en.stealthGuard = true;
    en.alerted = false;
    en.patrolAngle = Math.random() * Math.PI * 2;
    en.seeTimer = 0;
    en.hp = Math.max(en.hp || 60, 60);
    if (en.mesh) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(5, 14, 8, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
      );
      cone.rotation.x = Math.PI / 2;
      cone.position.set(0, 1.2, 7);
      en.mesh.add(cone);
      en.coneMesh = cone;
    }
  }

  _createPhotoTarget(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.7, 1.6, 8),
      new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.7 })
    );
    body.position.y = 0.9;
    g.add(body);
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.6 })
    );
    head.position.y = 2.0;
    g.add(head);
    return g;
  }

  _startMission(id) {
    this._clearMissionMarker();
    const missions = typeof MISSION_LIST !== 'undefined' ? MISSION_LIST : [];
    const def = missions.find((m) => m.id === id);
    if (!def) return;
    if (!this._isStoryUnlocked(def)) return;   // story act order gate

    const prof = typeof CityStorage !== 'undefined' && CityStorage.get ? CityStorage.get() : (this.profile || {});
    const isReplay = Array.isArray(prof.missionsCompleted) && prof.missionsCompleted.includes(def.id);
    const minLv = def.minLevel || 1;
    const curLv = prof.level || this.level || 1;
    if (curLv < minLv) {
      if (typeof this._toast === 'function') this._toast('NEED LEVEL ' + minLv, 1600);
      return;
    }
    if (typeof ACTS !== 'undefined') {
      const act = ACTS.find((a) => a.mission === def.id);
      const done = Array.isArray(prof.missionsCompleted) ? prof.missionsCompleted : [];
      if (act && !done.includes(def.id) && typeof this._toast === 'function') {
        this._toast(`ACT ${act.id}: ${act.name}`, 2600);
      }
    }
    const pPos = this.car && typeof this.car.getPosition === 'function' ? this.car.getPosition() : { x: 0, z: 0 };

    if (def.type === 'photo') {
      const n = Math.max(2, def.target || 3);
      const targets = [];
      const group = new THREE.Group();
      for (let i = 0; i < n; i++) {
        const pt = this._pickMissionStreetPoint(pPos, 40 + i * 25);
        const fig = this._createPhotoTarget(pt.x, pt.z);
        group.add(fig);
        targets.push({ x: pt.x, z: pt.z, mesh: fig, taken: false });
      }
      const worldScene = (this.world && this.world.scene) ? this.world.scene : this.scene;
      if (worldScene) worldScene.add(group);
      this._missionScene = group;
      this.activeMission = {
        id: def.id, def, isReplay, progress: 0, target: n,
        timeLeft: def.timeLimit || null, photoTargets: targets, photo: true
      };
      if (typeof this._toast === 'function') this._toast('PHOTO SHOOT - PRESS FIRE TO SNAP', 2200);
      this._updateHud();
      return;
    }

    if (def.type === 'stealth') {
      if (!this.onFoot && typeof this._enterFoot === 'function') this._enterFoot();
      const n = Math.max(3, def.target || 4);
      const before = Array.isArray(this.enemies) ? this.enemies.length : 0;
      if (typeof this._spawnEnemies === 'function') this._spawnEnemies(n);
      for (let i = before; i < this.enemies.length; i++) this._makeStealthGuard(this.enemies[i]);
      this.activeMission = { id: def.id, def, isReplay, progress: 0, target: n, timeLeft: def.timeLimit || null, stealth: true };
      if (typeof this._toast === 'function') this._toast('INFILTRATION - STAY OUT OF THE CONES', 2200);
      this._updateHud();
      return;
    }
    if (def.type === 'combat') {
      if (!this.onFoot && typeof this._enterFoot === 'function') this._enterFoot();
      if (typeof this._spawnEnemies === 'function') this._spawnEnemies(Math.max(5, def.target || 5));
      this.activeMission = {
        id: def.id, def, isReplay, progress: 0,
        target: def.target || 5, combat: true,
        baseKills: this.combatKills || 0
      };
      this._updateHud();
      return;
    }
    if (def.type === 'flight') {
      this._startFlightMission(def);
      this.activeMission = {
        id: def.id, def, isReplay, progress: 0,
        target: def.checkpointCount || 1, flight: true
      };
      this._updateHud();
      return;
    }
    if (def.type === 'pizza') {
      if (!this._startPizzaJob(def)) return;
      this.activeMission = { id: def.id, def, isReplay, progress: 0, target: def.orders || 1, pizza: true };
      this._updateHud();
      return;
    }
    if (def.type === 'flyover') {
      const entry = { x: -560, z: 0 };
      const marker = this._createMissionRing(entry.x, entry.z, 0x22d3ee);
      this.activeMission = {
        id: def.id, def, isReplay, progress: 0, target: 3,
        timeLeft: def.timeLimit || null,
        checkpointTarget: entry, marker, flyover: true
      };
      if (typeof this._toast === 'function') this._toast('FLYOVER: ENTER THE WEST RAMP', 2000);
      this._updateHud();
      return;
    }
    if (def.type === 'turf') {
      if (!this.onFoot) this._enterFoot();
      if (typeof this._spawnEnemies === 'function') this._spawnEnemies(def.target || 4);
      this.activeMission = {
        id: def.id, def, isReplay, progress: 0,
        target: def.target || 4,
        timeLeft: def.timeLimit || null,
        combat: true, turf: true,
        territory: def.territory || 'downtown',
        baseKills: this.combatKills || 0
      };
      if (typeof this._toast === 'function') this._toast(`TURF WAR: ${def.name.toUpperCase()}`, 2000);
      this._updateHud();
      return;
    }
    if (def.type === 'range_challenge') {
      const gp = this.world && this.world.gunStorePos ? this.world.gunStorePos : { x: 116, z: 116 };
      const marker = this._createMissionRing(gp.x, gp.z, 0x22c55e);
      this._spawnRangeTargets(gp.x, gp.z);
      this.activeMission = {
        id: def.id, def, isReplay, progress: 0, target: 3,
        timeLeft: def.timeLimit || 60,
        checkpointTarget: { x: gp.x, z: gp.z }, marker,
        rangeChallenge: true, score: 0, combo: 0, misses: 0
      };
      if (typeof this._toast === 'function') this._toast('RANGE: BRONZE 800 / SILVER 1500 / GOLD 2400', 2300);
      this._updateHud();
      return;
    }
    if (def.type === 'turf_waves') {
      const tId = def.territory || 'downtown';
      const zone = (typeof TERRITORIES !== 'undefined' ? TERRITORIES : []).find((t) => t.id === tId) || { x: 0, z: 0, radius: 45 };
      const marker = this._createMissionRing(zone.x, zone.z, 0x22c55e);
      this.activeMission = {
        id: def.id, def, isReplay, progress: 0, target: def.waves || 3,
        timeLeft: def.timeLimit || 135,
        checkpointTarget: { x: zone.x, z: zone.z }, marker,
        turfWaves: true, territoryId: tId,
        wave: 0, waveKills: 0, waveTarget: 4, waveTime: 45,
        outsideTime: 0, baseKills: this.combatKills || 0
      };
      this._spawnWave(4);
      if (typeof this._toast === 'function') this._toast(`TURF DEFENSE: HOLD ${zone.name || tId.toUpperCase()}`, 2200);
      this._updateHud();
      return;
    }
    if (def.type === 'heist_chain') {
      const n = Math.max(3, def.stages || 4);
      const points = [];
      let from = pPos;
      for (let i = 0; i < n; i++) {
        const pt = this._pickMissionStreetPoint(from, 70 + i * 30);
        points.push(pt);
        from = pt;
      }
      const marker = this._createMissionRing(points[0].x, points[0].z, 0xfacc15);
      this.activeMission = {
        id: def.id, def, isReplay, progress: 0, target: n,
        timeLeft: def.timeLimit || null,
        checkpoints: points, checkpointTarget: points[0], marker, heistChain: true
      };
      if (typeof this._toast === 'function') this._toast('HEIST: STAGE 1 - REACH THE PLANNING SPOT', 2100);
      this._updateHud();
      return;
    }
    if (def.type === 'breakdown') {
      const bx = -300 + Math.random() * 600;
      const marker = this._createMissionRing(bx, 0, 0xf97316);
      if (this._missionScene && this.world && this.world.scene) this.world.scene.remove(this._missionScene);
      this._missionScene = null;
      if (this.world && this.world.scene && typeof THREE !== 'undefined') {
        const stalled = new THREE.Mesh(
          new THREE.BoxGeometry(4, 1.6, 2),
          new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 })
        );
        stalled.position.set(bx, 9.8, 0);
        this.world.scene.add(stalled);
        this._missionScene = stalled;
      }
      this.activeMission = {
        id: def.id, def, isReplay, progress: 0, target: 1,
        timeLeft: def.timeLimit || null,
        checkpointTarget: { x: bx, z: 0 }, marker,
        breakdown: true, work: 0, workTarget: def.work || 5
      };
      if (typeof this._toast === 'function') this._toast('BREAKDOWN: CLEAR THE STALLED CAR', 1900);
      this._updateHud();
      return;
    }
    if (def.type === 'drone') {
      const marker = this._createMissionRing(0, 0, 0xa855f7);
      this.activeMission = {
        id: def.id, def, isReplay, progress: 0, target: 2,
        timeLeft: def.timeLimit || null,
        checkpointTarget: { x: 0, z: 0 }, marker, drone: true
      };
      if (typeof this._toast === 'function') this._toast('DRONE: GO TO SKY METRO PLATFORM', 1900);
      this._updateHud();
      return;
    }
    if (def.type === 'flyover_taxi') {
      const pickup = { x: -560, z: 0 };
      const marker = this._createMissionRing(pickup.x, pickup.z, 0xfacc15);
      this.activeMission = {
        id: def.id, def, isReplay, progress: 0, target: 2,
        timeLeft: def.timeLimit || null,
        checkpointTarget: pickup, marker, flyoverTaxi: true
      };
      if (typeof this._toast === 'function') this._toast('FLYOVER TAXI: PICK UP AT WEST RAMP', 2000);
      this._updateHud();
      return;
    }
    if (def.type === 'rooftop') {
      const n = Math.max(2, def.checkpointCount || 3);
      const points = [];
      for (let i = 0; i < n; i++) points.push({ x: -400 + i * (800 / (n - 1)), z: 0 });
      const marker = this._createMissionRing(points[0].x, points[0].z, 0xf97316);
      this.activeMission = {
        id: def.id, def, isReplay, progress: 0, target: n,
        timeLeft: def.timeLimit || null,
        checkpoints: points, checkpointTarget: points[0], marker, rooftop: true
      };
      if (typeof this._toast === 'function') this._toast('ROOFTOP RACE - CLIMB THE FLYOVER', 2000);
      this._updateHud();
      return;
    }
    if (def.type === 'ambulance' || def.type === 'fire') {
      const need = def.type === 'ambulance' ? 'ambulance' : 'fire_truck';
      if (typeof VEHICLE_TYPES !== 'undefined' && VEHICLE_TYPES[need] && this.car && typeof this.car.setVehicleType === 'function') {
        this._snapshotMissionVehicle();
        this.currentVehicle = need;
        this.car.setVehicleType(need);
      }
      const pt = this._pickMissionStreetPoint(pPos, 90);
      const marker = this._createMissionRing(pt.x, pt.z, def.type === 'ambulance' ? 0xef4444 : 0xf97316);
      if (this._missionScene && this.world && this.world.scene) this.world.scene.remove(this._missionScene);
      this._missionScene = this._createIncident(pt.x, pt.z, def.type);
      this.activeMission = {
        id: def.id, def, isReplay, progress: 0, target: 1,
        timeLeft: def.timeLimit || null,
        checkpointTarget: pt, marker,
        emergency: def.type,
        work: 0,
        workTarget: def.work || 4
      };
      if (typeof this._toast === 'function') {
        this._toast(def.type === 'ambulance' ? 'AMBULANCE: REACH THE PATIENT' : 'FIRE TRUCK: REACH THE BLAZE', 2100);
      }
      this._updateHud();
      return;
    }
    if (def.type === 'bounty') {
      const pool = (this.world && Array.isArray(this.world.trafficPool))
        ? this.world.trafficPool.filter((a) => a && a.group && a.typeKey !== 'bus') : [];
      const target = pool[Math.floor(Math.random() * pool.length)];
      if (!target) return;
      this.bountyTarget = target;
      this.wanted = Math.min(SURVIVAL.wantedMax || 5, (this.wanted || 0) + (def.wanted || 3));
      const tp = target.group.position;
      const marker = this._createMissionRing(tp.x, tp.z, 0xef4444);
      this.activeMission = {
        id: def.id, def, isReplay, progress: 0,
        target: def.hits || 4,
        timeLeft: def.timeLimit || null,
        marker, bounty: true
      };
      if (typeof this._toast === 'function') this._toast('BOUNTY: RAM THE RED TARGET - POLICE INBOUND', 2000);
      this._updateHud();
      return;
    }
    if (def.type === 'heist') {
      const pt = this._pickMissionStreetPoint(pPos, 55);
      const marker = this._createMissionRing(pt.x, pt.z, 0xfacc15);
      this.activeMission = {
        id: def.id, def, isReplay, progress: 0, target: 2,
        timeLeft: def.timeLimit || null,
        checkpointTarget: pt, marker, heist: true
      };
      if (typeof this._toast === 'function') this._toast('HEIST: COLLECT THE PACKAGE', 1900);
      this._updateHud();
      return;
    }
    if (def.type === 'shoot_vehicle') {
      const pool = (this.world && Array.isArray(this.world.trafficPool)) ? this.world.trafficPool.filter((a) => a && a.group) : [];
      const vehicleTarget = pool[Math.floor(Math.random() * pool.length)] || null;
      let marker = null;
      if (vehicleTarget) { const tp = vehicleTarget.group.position; marker = this._createMissionRing(tp.x, tp.z, 0xef4444); }
      this.activeMission = { id: def.id, def, isReplay, progress: 0, target: 1, vehicleTarget, marker, timeLeft: def.timeLimit || null };
      if (typeof this._toast === 'function') this._toast('SHOOT THE MARKED VEHICLE', 2000);
      this._updateHud();
      return;
    }
    if (def.type === 'race') {
      const pt = this._pickMissionStreetPoint(pPos, 80);
      const marker = this._createMissionRing(pt.x, pt.z, 0xf97316);
      this.raceRivals = [];
      const rivalCount = Math.max(1, Math.min(5, def.rivals || 2));
      const colors = [0xef4444, 0xfacc15, 0x22d3ee, 0xa855f7, 0xf8fafc];
      for (let i = 0; i < rivalCount; i++) {
        const built = this.world && typeof this.world._createVehicleMesh === 'function'
          ? this.world._createVehicleMesh(i % 2 ? 'muscle' : 'sports', colors[i % colors.length])
          : null;
        if (!built) continue;
        const g = built.group || built;
        const angle = (i / rivalCount) * Math.PI * 2;
        g.position.set((pPos.x || 0) + Math.cos(angle) * 10, 0, (pPos.z || 0) + Math.sin(angle) * 10);
        g.rotation.y = angle;
        if (this.scene) this.scene.add(g);
        this.raceRivals.push({ group: g, heading: angle, speed: 17 + i * 1.6, progress: 0 });
      }
      this.activeMission = {
        id: def.id, def, isReplay, progress: 0,
        target: def.checkpointCount || 3,
        timeLeft: def.timeLimit || null,
        checkpointTarget: pt,
        marker,
        race: true
      };
      if (typeof this._toast === 'function') {
        this._toast(`RACE START: ${def.name.toUpperCase()} - ${rivalCount} RIVALS`, 1900);
      }
      this._updateHud();
      return;
    }

    // Step 77 missions -----------------------------------------------------
    if (def.type === 'stunt') {
      const pt = this._pickStuntLocation(pPos);
      this._buildStuntScene(pt.x, pt.z);
      const marker = this._createMissionRing(pt.x, pt.z + 12, 0xa855f7);
      this.activeMission = {
        id: def.id, def, isReplay, progress: 0, target: def.target || 3,
        timeLeft: def.timeLimit || 120, marker,
        stunt: true, stuntPadX: pt.x, stuntPadZ: pt.z, stuntPadDepth: 24, _wasOnPad: false
      };
      if (typeof this._toast === 'function') this._toast('STUNT JUMPS: LAUNCH OFF THE RAMP - LAND THE PAD', 2100);
      this._updateHud();
      return;
    }
    if (def.type === 'vigilante') {
      if (!this.onFoot && typeof this._enterFoot === 'function') this._enterFoot();
      if (typeof this._spawnEnemies === 'function') this._spawnEnemies(Math.max(4, def.target || 6));
      this.activeMission = {
        id: def.id, def, isReplay, progress: 0, target: def.target || 6,
        vigilante: true, baseKills: this.combatKills || 0, timeLeft: def.timeLimit || null
      };
      if (typeof this._toast === 'function') this._toast('VIGILANTE: CLEAR THE STREETS', 2000);
      this._updateHud();
      return;
    }
    if (def.type === 'bus') {
      if (typeof VEHICLE_TYPES !== 'undefined' && VEHICLE_TYPES.bus && this.car && typeof this.car.setVehicleType === 'function') {
        this._snapshotMissionVehicle();
        this.currentVehicle = 'bus';
        this.car.setVehicleType('bus');
      }
      const n = Math.max(2, def.target || 4);
      const stops = [];
      let from = pPos;
      for (let i = 0; i < n; i++) { const s = this._pickMissionStreetPoint(from, 55 + i * 15); stops.push(s); from = s; }
      const marker = this._createMissionRing(stops[0].x, stops[0].z, 0xfacc15);
      this.activeMission = {
        id: def.id, def, isReplay, progress: 0, target: n,
        timeLeft: def.timeLimit || 150, stops, checkpointTarget: stops[0], marker, bus: true
      };
      if (typeof this._toast === 'function') this._toast('BUS ROUTE: STOP 1 - HOLD THE BUS', 2000);
      this._updateHud();
      return;
    }
    if (def.type === 'cat_rescue') {
      const n = Math.max(1, def.target || 3);
      const scene = new THREE.Group();
      const cats = [];
      let from = pPos;
      const furMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 });
      const pinkMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.7 });
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
      for (let i = 0; i < n; i++) {
        const cpt = this._pickMissionStreetPoint(from, 45 + i * 25);
        from = cpt;
        const cat = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.8), furMat); body.position.y = 0.3; cat.add(body);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.28, 0.3), furMat); head.position.set(0, 0.52, 0.42); cat.add(head);
        const nose = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.06), pinkMat); nose.position.set(0, 0.5, 0.59); cat.add(nose);
        const earGeo = new THREE.ConeGeometry(0.09, 0.18, 4);
        for (const s of [-1, 1]) { const ear = new THREE.Mesh(earGeo, furMat); ear.position.set(s * 0.1, 0.72, 0.42); cat.add(ear); }
        const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.03, 0.7, 6), furMat); tail.position.set(0, 0.45, -0.5); tail.rotation.x = -0.6; cat.add(tail);
        // "meow" rescue ring under the cat
        const ring = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.5, 18), ringMat);
        ring.rotation.x = -Math.PI * 0.5; ring.position.y = 0.05; cat.add(ring);
        cat.position.set(cpt.x, 0, cpt.z);
        scene.add(cat);
        cats.push({ x: cpt.x, z: cpt.z, done: false, mesh: cat });
      }
      const worldScene = (this.world && this.world.scene) ? this.world.scene : this.scene;
      worldScene.add(scene);
      if (this._missionScene && worldScene) worldScene.remove(this._missionScene);
      this._missionScene = scene;
      this.activeMission = {
        id: def.id, def, isReplay, progress: 0, target: n,
        timeLeft: def.timeLimit || 120, catRescue: true, cats
      };
      if (typeof this._toast === 'function') this._toast('CAT RESCUE: FIND THE STRAY CATS', 2000);
      this._updateHud();
      return;
    }

    const totalCheckpoints = def.type === 'sprint' ? (def.checkpointCount || 3) : 1;
    const pt = this._pickMissionStreetPoint(pPos, 65);
    const marker = (def.type === 'delivery' || def.type === 'sprint')
      ? this._createMissionRing(pt.x, pt.z, def.type === 'sprint' ? 0x00f5d4 : 0xfacc15)
      : null;

    this.activeMission = {
      id: def.id,
      def,
      isReplay,
      progress: 0,
      target: def.type === 'cruise'
        ? (def.target || 300)
        : def.type === 'taxi'
          ? (def.fareCount || 1)
          : (def.type === 'survive' || def.type === 'pursuit')
            ? (def.timeLimit || 45)
            : totalCheckpoints,
      timeLeft: def.timeLimit || null,
      lastPos: { x: pPos.x || 0, z: pPos.z || 0 },
      lastFares: this.taxiEarnings || 0,
      lastFareCount: typeof this.faresCompleted === 'number' ? this.faresCompleted : (prof.faresCompleted || 0),
      checkpointIdx: 0,
      checkpointTarget: pt,
      marker
    };

    if (def.type === 'pursuit') {
      this.wanted = Math.min(SURVIVAL.wantedMax || 5, (this.wanted || 0) + (def.wanted || 3));
      if (typeof this._toast === 'function') this._toast('PURSUIT: SURVIVE THE CHASE', 1900);
    }

    if (typeof CityStorage !== 'undefined' && CityStorage.save) {
      CityStorage.save({ activeMission: def.id });
    }
    if (typeof this._toast === 'function') {
      this._toast(`MISSION STARTED: ${def.name.toUpperCase()}`, 1800);
    }
  }

  _updateMissions(dt, carPos = { x: 0, z: 0 }) {
    const mState = this.activeMission;
    if (!mState || !mState.def) return;
    if (this.state !== 'play' || this.paused) return;

    const safeDt = Math.min(dt, 0.05);
    const def = mState.def;
    const px = carPos.x || 0;
    const pz = carPos.z || 0;

    if (this.flightMission && typeof this._updateFlightMission === 'function') {
      this._updateFlightMission(dt);
      return;
    }
    if (def.type === 'pizza') {
      if (mState.failed) {
        this.activeMission = null;
      } else if (this.pizzaJob && this.pizzaJob.finished && this.pizzaJob.success) {
        mState.progress = mState.target;
        this._completeMission();
      }
      return;
    }

    if (mState.failed) {
      this._clearMissionMarker();
      this.activeMission = null;
      if (typeof this._toast === 'function') this._toast('MISSION FAILED', 1800);
      return;
    }

    if (typeof mState.timeLeft === 'number') {
      mState.timeLeft = Math.max(0, mState.timeLeft - safeDt);
      if (mState.timeLeft <= 0) {
        this._clearMissionMarker();
        this.activeMission = null;
        if (typeof this._toast === 'function') {
          this._toast('MISSION FAILED - TIME UP', 1800);
        }
        return;
      }
    }

    if (def.type === 'cruise') {
      const last = mState.lastPos || { x: px, z: pz };
      mState.progress += Math.hypot(px - last.x, pz - last.z);
      mState.lastPos = { x: px, z: pz };
    } else if (def.type === 'taxi') {
      const curFares = typeof this.faresCompleted === 'number'
        ? this.faresCompleted
        : ((this.taxiEarnings || 0) > (mState.lastFares || 0) ? (mState.lastFareCount || 0) + 1 : (mState.lastFareCount || 0));
      if (curFares > (mState.lastFareCount || 0)) {
        mState.progress += curFares - (mState.lastFareCount || 0);
        mState.lastFareCount = curFares;
        mState.lastFares = this.taxiEarnings || 0;
      }
    } else if (def.type === 'range_challenge') {
      if (mState.marker) mState.marker.rotation.y += safeDt * 2.2;
      this._updateRangeTargets(safeDt);
      const gp = mState.checkpointTarget;
      if (gp && Math.hypot(px - gp.x, pz - gp.z) > 14) {
        mState.failed = true;
      }
      const tiers = [800, 1500, 2400];
      while (mState.progress < 3 && mState.score >= tiers[mState.progress]) {
        mState.progress += 1;
        if (typeof this._toast === 'function') {
          this._toast(`${['BRONZE', 'SILVER', 'GOLD'][mState.progress - 1]} - ${mState.score} PTS`, 1800);
        }
      }
    } else if (def.type === 'turf_waves') {
      if (mState.marker) mState.marker.rotation.y += safeDt * 2.2;
      const zone = (typeof TERRITORIES !== 'undefined' ? TERRITORIES : []).find((t) => t.id === mState.territoryId) || mState.checkpointTarget;
      const inside = Math.hypot(px - zone.x, pz - zone.z) <= (zone.radius || 45) + 5;
      mState.outsideTime = inside ? 0 : mState.outsideTime + safeDt;
      if (mState.outsideTime > 6) mState.failed = true;
      mState.waveTime -= safeDt;
      mState.waveKills = Math.min(mState.waveTarget, (this.combatKills || 0) - mState.baseKills);
      if (mState.waveKills >= mState.waveTarget) {
        mState.wave += 1;
        mState.progress = mState.wave;
        mState.baseKills = this.combatKills || 0;
        mState.waveKills = 0;
        mState.waveTime = 45;
        mState.waveTarget = 4 + mState.wave * 2;
        if (mState.wave < mState.target) {
          this._spawnWave(mState.waveTarget);
          if (typeof this._toast === 'function') this._toast(`WAVE ${mState.wave + 1} - ${mState.waveTarget} RIVALS`, 1900);
          if (!this._wavePickup && this.world && this.world.scene && typeof THREE !== 'undefined') {
            const pickup = new THREE.Mesh(
              new THREE.BoxGeometry(1, 1, 1),
              new THREE.MeshBasicMaterial({ color: 0x22c55e })
            );
            pickup.position.set(zone.x, 1.2, zone.z + 8);
            this.world.scene.add(pickup);
            this._wavePickup = pickup;
          }
        }
      }
      if (mState.waveTime <= 0) mState.failed = true;
      if (this._wavePickup && Math.hypot(px - this._wavePickup.position.x, pz - this._wavePickup.position.z) < 4) {
        this.health = Math.min((typeof SURVIVAL !== 'undefined' && SURVIVAL.maxHealth) || 100, (this.health || 0) + 50);
        this.armor = Math.min(100, (this.armor || 0) + 50);
        if (this.world && this.world.scene) this.world.scene.remove(this._wavePickup);
        this._wavePickup = null;
        if (typeof this._toast === 'function') this._toast('+50 HEALTH / +50 ARMOUR', 1500);
      }
    } else if (def.type === 'heist_chain') {
      if (mState.marker) mState.marker.rotation.y += safeDt * 2.4;
      const target = mState.checkpointTarget;
      if (this._nearJobTarget(carPos, target, 13)) {
        mState.progress += 1;
        if (mState.marker && this.world && this.world.scene) this.world.scene.remove(mState.marker);
        mState.marker = null;
        if (mState.progress === 1) this.wanted = Math.min(SURVIVAL.wantedMax || 5, (this.wanted || 0) + 0.8);
        if (mState.progress === 2) this.wanted = Math.min(SURVIVAL.wantedMax || 5, (this.wanted || 0) + 1.0);
        if (mState.progress < mState.target && Array.isArray(mState.checkpoints)) {
          const nextPt = mState.checkpoints[mState.progress];
          mState.checkpointTarget = nextPt;
          mState.marker = this._createMissionRing(nextPt.x, nextPt.z, 0xfacc15);
          const labels = ['BREAK IN', 'ESCAPE', 'LAUNDER THE SCORE'];
          if (typeof this._toast === 'function') this._toast(`HEIST STAGE ${mState.progress + 1}: ${labels[Math.min(2, mState.progress - 1)] || 'CONTINUE'}`, 2000);
        } else if (mState.progress >= mState.target) {
          this.wanted = Math.max(0, (this.wanted || 0) - 2);
          if (typeof this._toast === 'function') this._toast('HEIST COMPLETE - SCORE LAUNDERED', 2200);
        }
      }
    } else if (def.type === 'breakdown') {
      if (mState.marker) mState.marker.rotation.y += safeDt * 2.2;
      const target = mState.checkpointTarget;
      const carY = this.car && this.car.group ? this.car.group.position.y : 0;
      if (this._nearJobTarget(carPos, target, 20, 12) && carY > 6) {
        mState.work = (mState.work || 0) + safeDt * 4;
        if (mState.work >= (mState.workTarget || 5)) {
          mState.progress = 1;
          if (this._missionScene && this.world && this.world.scene) {
            this.world.scene.remove(this._missionScene);
            this._missionScene = null;
          }
          if (typeof this._toast === 'function') this._toast('DECK CLEARED', 1800);
        }
      }
    } else if (def.type === 'drone') {
      if (mState.marker) mState.marker.rotation.y += safeDt * 2.4;
      const carY = this.car && this.car.group ? this.car.group.position.y : 0;
      if (mState.progress === 0 && this._nearJobTarget(carPos, { x: 0, z: 0 }, 14, 12) && carY > 6) {
        mState.progress = 1;
        if (mState.marker && this.world && this.world.scene) this.world.scene.remove(mState.marker);
        mState.marker = null;
        const pt = this._pickMissionStreetPoint({ x: px, z: pz }, 70);
        mState.checkpointTarget = pt;
        mState.marker = this._createMissionRing(pt.x, pt.z, 0xa855f7);
        if (this.world && this.world.scene && typeof THREE !== 'undefined') {
          const drone = new THREE.Mesh(
            new THREE.BoxGeometry(1.2, 0.4, 1.2),
            new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0e7490, emissiveIntensity: 0.8 })
          );
          drone.position.set(0, 12, 0);
          this.world.scene.add(drone);
          this._drone = drone;
        }
        if (typeof this._toast === 'function') this._toast('DRONE LAUNCHED - TRACKING DROP POINT', 1900);
      } else if (mState.progress === 1 && this._drone && mState.checkpointTarget) {
        const d = this._drone.position;
        const t = mState.checkpointTarget;
        const dx = t.x - d.x;
        const dz = t.z - d.z;
        const dist = Math.hypot(dx, dz) || 1;
        const step = 26 * safeDt;
        d.x += (dx / dist) * step;
        d.z += (dz / dist) * step;
        d.y = 14 + Math.sin((this.elapsedTime || 0) * 3) * 0.4;
        if (dist < 4) {
          mState.progress = 2;
          if (typeof this._toast === 'function') this._toast('DRONE DELIVERY COMPLETE', 1900);
        }
      }
    } else if (def.type === 'flyover_taxi') {
      if (mState.marker) mState.marker.rotation.y += safeDt * 2.2;
      const target = mState.checkpointTarget;
      const carY = this.car && this.car.group ? this.car.group.position.y : 0;
      if (carY < 2 && this._nearJobTarget(carPos, target, 14, 3)) {
        mState.progress += 1;
        if (mState.marker && this.world && this.world.scene) this.world.scene.remove(mState.marker);
        mState.marker = null;
        if (mState.progress === 1) {
          const drop = { x: 560, z: 0 };
          mState.checkpointTarget = drop;
          mState.marker = this._createMissionRing(drop.x, drop.z, 0x22c55e);
          this.taxiEarnings = (this.taxiEarnings || 0) + 80;
          if (typeof this._toast === 'function') this._toast('FARE PICKED UP +$80 - DROP AT EAST RAMP', 1900);
        } else {
          this.taxiEarnings = (this.taxiEarnings || 0) + 160;
          if (typeof this._toast === 'function') this._toast('FARE DELIVERED +$160', 1900);
        }
      }
    } else if (def.type === 'rooftop') {
      if (mState.marker) mState.marker.rotation.y += safeDt * 2.6;
      const target = mState.checkpointTarget;
      const carY = this.car && this.car.group ? this.car.group.position.y : 0;
      if (carY > 6 && this._nearJobTarget(carPos, target, 14, 12)) {
        mState.progress += 1;
        if (mState.marker && this.world && this.world.scene) this.world.scene.remove(mState.marker);
        mState.marker = null;
        if (mState.progress < mState.target && Array.isArray(mState.checkpoints)) {
          const nextPt = mState.checkpoints[mState.progress];
          mState.checkpointTarget = nextPt;
          mState.marker = this._createMissionRing(nextPt.x, nextPt.z, 0xf97316);
        }
      }
    } else if (def.type === 'flyover') {
      if (mState.marker) mState.marker.rotation.y += safeDt * 2.4;
      const target = mState.checkpointTarget;
      const d = target ? Math.hypot(px - target.x, pz - target.z) : Infinity;
      const carY = this.car && this.car.group ? this.car.group.position.y : 0;
      const moveMarker = (pt, color) => {
        if (mState.marker && this.world && this.world.scene) this.world.scene.remove(mState.marker);
        mState.marker = this._createMissionRing(pt.x, pt.z, color);
        mState.checkpointTarget = pt;
      };
      if (mState.progress === 0 && d < 14 && carY < 2 && this._nearJobTarget(carPos, target, 14, 3)) {
        mState.progress = 1;
        moveMarker({ x: 0, z: 0 }, 0xfacc15);
        if (typeof this._toast === 'function') this._toast('CLIMB THE RAMP TO THE UPPER DECK', 1800);
      } else if (mState.progress === 1 && d < 18 && carY > 6 && this._nearJobTarget(carPos, target, 18, 12)) {
        mState.progress = 2;
        moveMarker({ x: 560, z: 0 }, 0x22c55e);
        if (typeof this._toast === 'function') this._toast('DESCEND THE EAST RAMP', 1800);
      } else if (mState.progress === 2 && d < 14 && carY < 2 && this._nearJobTarget(carPos, target, 14, 3)) {
        mState.progress = 3;
        if (typeof this._toast === 'function') this._toast('FLYOVER COMPLETE', 1800);
      }
    } else if (def.type === 'turf') {
      mState.progress = Math.min(mState.target, (this.combatKills || 0) - (mState.baseKills || 0));
      if (mState.progress >= mState.target) {
        this.territories[mState.territory] = 'player';
        if (typeof CityStorage.save === 'function') CityStorage.save({ territories: this.territories });
        if (this.world && typeof this.world.setTerritories === 'function') this.world.setTerritories(this.territories);
        if (typeof this._toast === 'function') this._toast('TERRITORY CLAIMED!', 2000);
      }
    } else if (def.type === 'survive' || def.type === 'pursuit') {
      if (typeof this._lastCrashTime === 'number' && (this.elapsedTime || 0) - this._lastCrashTime < 0.25) {
        mState.progress = 0;
      } else {
        mState.progress += safeDt;
      }
    } else if (def.type === 'ambulance' || def.type === 'fire') {
      if (mState.marker) mState.marker.rotation.y += safeDt * 2.2;
      const target = mState.checkpointTarget;
      const carY = this.car && this.car.group ? this.car.group.position.y : 0;
      const onGround = carY < 3;
      const d = target ? Math.hypot(px - target.x, pz - target.z) : Infinity;
      if ((mState.work || 0) > 0) {
        this.car.speed = 0;
        if (onGround && d <= 28) {
          mState.work += safeDt * 2.2;
          if (def.type === 'fire' && this.effects && typeof this.effects._spawnParticle === 'function' && Math.random() < safeDt * 14) {
            this.effects._spawnParticle({ x: target.x, y: 2.4, z: target.z }, {
              color: 0x7dd3fc, maxAge: 0.45, startScale: 0.5, endScale: 1.4,
              startOpacity: 0.8, vx: (Math.random() - 0.5) * 3, vy: 3.5, vz: (Math.random() - 0.5) * 3
            });
          } else if (def.type === 'ambulance' && this.effects && typeof this.effects.impact === 'function' && Math.random() < safeDt * 3) {
            this.effects.impact({ x: target.x, y: 2, z: target.z });
          }
        } else {
          mState.work = Math.max(0, mState.work - safeDt * 2);
        }
        if (mState.work >= (mState.workTarget || 4)) {
          mState.progress = 1;
          if (typeof this._toast === 'function') {
            this._toast(def.type === 'ambulance' ? 'PATIENT STABILISED' : 'FIRE EXTINGUISHED', 1900);
          }
        }
      } else if (onGround && d <= 13) {
        mState.work = 0.01;
        if (def.type === 'ambulance' && !this._jobPassenger) {
          this._startJobBoarding(carPos, 'ambulance');
          if (typeof this._toast === 'function') this._toast('PATIENT BOARDING - HOLD POSITION', 1600);
        } else if (typeof this._toast === 'function') {
          this._toast('ON SCENE - HOLD POSITION', 1600);
        }
      }
    } else if (def.type === 'bounty') {
      if (this.bountyTarget && this.bountyTarget.group && mState.marker) {
        const tp = this.bountyTarget.group.position;
        mState.marker.position.set(tp.x, 1.1, tp.z);
        mState.marker.rotation.y += safeDt * 2.4;
      }
      if (!this.bountyTarget || !this.bountyTarget.group) {
        this.activeMission = null;
        this._clearMissionMarker();
      }
    } else if (def.type === 'shoot_vehicle') {
      if (mState.marker) mState.marker.rotation.y += safeDt * 2.4;
      // complete when the marked target vehicle is destroyed
      if (mState.vehicleTarget && mState.vehicleTarget._destroyed) mState.progress = mState.target;
      else if (!mState.vehicleTarget) mState.progress = mState.target;   // no target -> don't softlock
    } else if (def.type === 'heist') {
      if (mState.marker) mState.marker.rotation.y += safeDt * 2.5;
      const target = mState.checkpointTarget;
      if (this._nearJobTarget(carPos, target, 12)) {
        mState.progress += 1;
        if (mState.marker && this.world && this.world.scene) {
          this.world.scene.remove(mState.marker);
          mState.marker = null;
        }
        if (mState.progress === 1) {
          this.wanted = Math.min(SURVIVAL.wantedMax || 5, (this.wanted || 0) + (def.wanted || 1));
          const escape = this._pickMissionStreetPoint({ x: px, z: pz }, 120);
          mState.checkpointTarget = escape;
          mState.marker = this._createMissionRing(escape.x, escape.z, 0x22c55e);
          if (typeof this._toast === 'function') this._toast('PACKAGE SECURED - ESCAPE THE HEAT', 1900);
        } else {
          this.wanted = Math.max(0, (this.wanted || 0) - 1.5);
        }
      }
    } else if (def.type === 'stunt') {
      if (mState.marker) mState.marker.rotation.y += safeDt * 2.4;
      // Launch off the ramp and land on the elevated pad to score one stunt.
      const carY = this.car && this.car.group ? this.car.group.position.y : 0;
      const padCenter = { x: mState.stuntPadX, z: mState.stuntPadZ + (mState.stuntPadDepth || 24) * 0.5 - 1 };
      const onPad = carY > 3.8 && this._nearJobTarget(carPos, padCenter, 6, 12);
      if (onPad && !mState._wasOnPad) {
        mState.progress += 1;
        if (typeof this._toast === 'function') this._toast(`STUNT ${mState.progress}/${mState.target}`, 1500);
      }
      mState._wasOnPad = onPad;
    } else if (def.type === 'vigilante') {
      // progress = kills since mission start
      mState.progress = Math.min(mState.target, (this.combatKills || 0) - (mState.baseKills || 0));
    } else if (def.type === 'bus') {
      if (mState.marker) mState.marker.rotation.y += safeDt * 1.8;
      const stops = mState.stops || [];
      const target = mState.checkpointTarget;
      if (target && this._nearJobTarget(carPos, target, 11)) {
        mState.progress += 1;
        if (mState.marker && this.world && this.world.scene) { this.world.scene.remove(mState.marker); mState.marker = null; }
        if (mState.progress < mState.target && Array.isArray(stops)) {
          const next = stops[mState.progress];
          mState.checkpointTarget = next;
          mState.marker = this._createMissionRing(next.x, next.z, 0xfacc15);
          if (typeof this._toast === 'function') this._toast(`BUS STOP ${mState.progress + 1}/${mState.target}`, 1500);
        }
      }
    } else if (def.type === 'cat_rescue') {
      // rescue a stray cat by driving near it (or walking up on foot)
      const cats = mState.cats || [];
      for (let i = 0; i < cats.length; i++) {
        const c = cats[i];
        if (c.done) continue;
        const nearCar = this._nearJobTarget(carPos, c, 5, 3);
        const nearFoot = this.onFoot && this.player && this._nearJobTarget(this.player, c, 5, 3);
        if (nearCar || nearFoot) {
          c.done = true;
          if (c.mesh) c.mesh.visible = false;
          mState.progress += 1;
          if (typeof this._toast === 'function') this._toast(`CAT RESCUED ${mState.progress}/${mState.target}`, 1500);
        }
      }
    } else if (def.type === 'delivery' || def.type === 'sprint' || def.type === 'race') {
      if (mState.marker) {
        mState.marker.rotation.y += safeDt * 2.2;
      }
      const target = mState.checkpointTarget;
      const radius = def.type === 'race' ? 13 : 12;
      if (def.type === 'race') this._updateRaceRivals(safeDt, target);
      if (def.type === 'race' && Array.isArray(this.raceRivals)) {
        for (const rival of this.raceRivals) {
          if ((rival.progress || 0) >= mState.target && mState.progress < mState.target) {
            this._clearMissionMarker();
            this.activeMission = null;
            if (typeof this._toast === 'function') this._toast('RACE LOST - RIVAL FINISHED FIRST', 1900);
            this._updateHud();
            return;
          }
        }
      }
      if (this._nearJobTarget(carPos, target, radius)) {
        mState.progress += 1;
        if (mState.marker && this.world && this.world.scene) {
          this.world.scene.remove(mState.marker);
          mState.marker = null;
        }
        if (mState.progress < mState.target) {
          const nextPt = this._pickMissionStreetPoint({ x: px, z: pz }, def.type === 'race' ? 85 : 70);
          mState.checkpointTarget = nextPt;
          mState.marker = this._createMissionRing(nextPt.x, nextPt.z, def.type === 'race' ? 0xf97316 : 0x00f5d4);
        }
      }
    }

    if (mState.progress >= mState.target) {
      this._completeMission();
    }
  }

  _talkNearestNpc() {
    const w = this.world;
    if (!w || !Array.isArray(w.storyNpcs)) return;
    const p = this.onFoot && this.player ? this.player : this.car.getPosition();
    let near = null;
    let best = 8;
    for (const npc of w.storyNpcs) {
      if (!npc || npc.done) continue;
      const d = Math.hypot(npc.x - p.x, npc.z - p.z);
      if (d < best) { best = d; near = npc; }
    }
    if (!near) {
      const booths = (w && Array.isArray(w.phoneBooths)) ? w.phoneBooths : [];
      for (const booth of booths) {
        if (booth && Math.hypot(booth.x - p.x, booth.z - p.z) < 8) {
          if (typeof this._openContacts === 'function') this._openContacts();
          return;
        }
      }
      if (typeof this._toast === 'function') this._toast('NO ONE TO TALK TO NEARBY', 1500);
      return;
    }
    this._dialogueNpc = near;
    near.index = 0;
    const panel = document.getElementById('dialogue-panel');
    const nameEl = document.getElementById('dialogue-name');
    const textEl = document.getElementById('dialogue-text');
    if (panel && nameEl && textEl) {
      nameEl.textContent = near.name;
      textEl.textContent = near.lines[0] || '';
      panel.classList.remove('hidden');
    }
  }

  _advanceDialogue() {
    const npc = this._dialogueNpc;
    if (!npc) return;
    npc.index += 1;
    const textEl = document.getElementById('dialogue-text');
    if (npc.index < npc.lines.length) {
      if (textEl) textEl.textContent = npc.lines[npc.index];
      return;
    }
    npc.done = true;
    if (npc.marker) npc.marker.visible = false;
    const panel = document.getElementById('dialogue-panel');
    if (panel) panel.classList.add('hidden');
    this._dialogueNpc = null;
    if (typeof CityStorage.addCoins === 'function') {
      const prof = CityStorage.addCoins(npc.reward || 100);
      if (prof && typeof prof.coins === 'number') this.coins = prof.coins;
    } else {
      this.coins = (this.coins || 0) + (npc.reward || 100);
    }
    if (typeof this._toast === 'function') this._toast(`STORY COMPLETE: ${npc.name} +$${npc.reward || 100}`, 2200);
    this._updateHud();
  }

  _useMonorail() {
    const stations = this.world && this.world.monorailStations;
    if (!Array.isArray(stations) || !stations.length) return;
    const p = this.onFoot && this.player ? this.player : this.car.getPosition();
    let idx = -1;
    let best = 12;
    for (let i = 0; i < stations.length; i++) {
      const d = Math.hypot(stations[i].x - p.x, stations[i].z - p.z);
      if (d < best && Math.abs((p.y || 0) - stations[i].y) < 6) { best = d; idx = i; }
    }
    if (idx < 0) {
      if (typeof this._toast === 'function') this._toast('NO MONORAIL PLATFORM NEARBY', 1500);
      return;
    }
    const next = stations[(idx + 1) % stations.length];
    if (this.onFoot && this.player) {
      this.player.x = next.x;
      this.player.z = next.z;
      this.player.y = next.y;
      if (this.player.mesh) this.player.mesh.position.set(next.x, next.y, next.z);
    } else {
      this.car.group.position.set(next.x, next.y, next.z);
      this.car.speed = 0;
    }
    if (typeof this._toast === 'function') this._toast(`MONORAIL -> ${next.name}`, 1800);
  }

  _useMetro() {
    const stations = this.world && this.world.metroStations;
    if (!Array.isArray(stations) || !stations.length) return;
    const p = this.onFoot && this.player ? this.player : this.car.getPosition();
    let idx = -1;
    let best = 12;
    for (let i = 0; i < stations.length; i++) {
      const d = Math.hypot(stations[i].x - p.x, stations[i].z - p.z);
      if (d < best) { best = d; idx = i; }
    }
    if (idx < 0) {
      if (typeof this._toast === 'function') this._toast('NO METRO STATION NEARBY', 1500);
      return;
    }
    if ((this.coins || 0) < 10) {
      if (typeof this._toast === 'function') this._toast('NEED $10 FOR METRO', 1500);
      return;
    }
    this.coins -= 10;
    const next = stations[(idx + 1) % stations.length];
    if (this.onFoot && this.player) {
      this.player.x = next.x;
      this.player.z = next.z;
      this.player.y = next.y || 0;
      if (this.player.mesh) this.player.mesh.position.set(next.x, this.player.y, next.z);
    } else {
      this.car.group.position.set(next.x, next.y || 0, next.z);
      this.car.speed = 0;
    }
    if (typeof this._toast === 'function') this._toast(`METRO -> ${next.name} -$10`, 1800);
    this._updateHud();
  }

  _enterShop() {
    const w = this.world;
    if (!w || !Array.isArray(w.shopInteriors)) return;
    const p = this.onFoot && this.player ? this.player : this.car.getPosition();
    let shop = null;
    let best = 8;
    for (const s of w.shopInteriors) {
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      if (d < best) { best = d; shop = s; }
    }
    if (!shop) {
      if (typeof this._toast === 'function') this._toast('NO SHOP DOOR NEARBY', 1500);
      return;
    }
    if (!this.onFoot) this._enterFoot();
    this._shopReturn = { x: p.x, z: p.z, y: this.player.y || 0 };
    this._inShop = shop;
    this.player.x = shop.roomX;
    this.player.z = shop.roomZ;
    this.player.y = -40;
    if (this.player.mesh) this.player.mesh.position.set(shop.roomX, -40, shop.roomZ);
    if (typeof this._toast === 'function') this._toast(`${shop.name} - USE ENTER AGAIN TO LEAVE`, 1900);
  }

  _exitShop() {
    if (!this._inShop || !this.player) return;
    const back = this._shopReturn || { x: 0, z: 0, y: 0 };
    const backY = typeof back.y === 'number' ? back.y : 0;
    this.player.x = back.x;
    this.player.z = back.z;
    this.player.y = backY;
    if (this.player.mesh) this.player.mesh.position.set(back.x, backY, back.z);
    this._inShop = null;
    if (typeof this._toast === 'function') this._toast('LEFT SHOP', 1300);
  }

  _updateDistrictEvents(dt) {
    if (this.state !== 'play') return;
    const p = this.onFoot && this.player ? this.player : this.car.getPosition();
    if (this._districtTarget) {
      if (Math.hypot(p.x - this._districtTarget.x, p.z - this._districtTarget.z) < 12) {
        if (this._districtMarker && this.world && this.world.scene) this.world.scene.remove(this._districtMarker);
        this._districtMarker = null;
        this._districtTarget = null;
        if (typeof CityStorage.addCoins === 'function') {
          const prof = CityStorage.addCoins(150);
          if (prof && typeof prof.coins === 'number') this.coins = prof.coins;
        }
        if (typeof this._toast === 'function') this._toast('DISTRICT EVENT COMPLETE - $150', 2000);
      }
      return;
    }
    const calendar = [
      { name: 'MARKET FESTIVAL', district: 'DOWNTOWN' },
      { name: 'POLICE CONVOY', district: 'CENTRAL' },
      { name: 'PACKAGE DROP', district: 'HARBOUR' },
      { name: 'STREET RACE', district: 'FLYOVER' },
      { name: 'SCHOOL RUN', district: 'UNIVERSITY' },
      { name: 'RIVAL ATTACK', district: 'YOUR TURF' }
    ];
    const next = calendar[(this._eventIndex || 0) % calendar.length];
    const hudEvent = document.getElementById('hud-event-value');
    if (hudEvent) hudEvent.textContent = `${next.name} ${Math.max(0, 150 - Math.floor(this._districtTimer || 0))}s`;
    this._districtTimer = (this._districtTimer || 0) + dt;
    if (this._districtTimer < 150) return;
    this._districtTimer = 0;
    this._eventIndex = (this._eventIndex || 0) + 1;
    if (next.name === 'POLICE CONVOY') {
      this.wanted = Math.min(SURVIVAL.wantedMax || 5, (this.wanted || 0) + 0.6);
      if (typeof this._toast === 'function') this._toast(`DISTRICT EVENT: ${next.name} (${next.district})`, 2000);
    } else if (next.name === 'PACKAGE DROP') {
      const pt = this._pickMissionStreetPoint(p, 60);
      this._districtTarget = pt;
      this._districtMarker = this._createMissionRing(pt.x, pt.z, 0xa855f7);
      if (typeof this._toast === 'function') this._toast(`DISTRICT EVENT: ${next.name} (${next.district})`, 2000);
    } else if (next.name === 'RIVAL ATTACK' && typeof this._spawnEnemies === 'function') {
      this._spawnEnemies(4);
      if (typeof this._toast === 'function') this._toast('DISTRICT EVENT: RIVAL CREW ATTACK!', 2200);
    } else {
      if (this.world && typeof this.world.scatterPeds === 'function') this.world.scatterPeds(p.x, p.z, 40, 1.4);
      if (typeof this._toast === 'function') this._toast(`DISTRICT EVENT: ${next.name} (${next.district})`, 2000);
    }
  }

  _refreshGarageUI() {
    const panel = document.getElementById('garage-panel');
    if (!panel || panel.classList.contains('hidden')) return;
    const label = document.getElementById('garage-vehicle');
    if (label) {
      const vk = this.currentVehicle || (this.car && (this.car.vehicleType || this.car.typeKey)) || 'sedan';
      const spec = (typeof VEHICLE_TYPES !== 'undefined' && VEHICLE_TYPES[vk]) || {};
      label.textContent = `${(spec.label || vk).toUpperCase()} • LV${this.speedLevel || 1}`;
    }
    const names = { spoiler: 'SPOILER', bullbar: 'BULL BAR', neon: 'UNDERGLOW', rims: 'ALLOY RIMS' };
    for (const btn of panel.querySelectorAll('[data-part]')) {
      const part = btn.getAttribute('data-part');
      const on = Boolean((this.partFlags || {})[part]);
      btn.textContent = `${names[part] || part.toUpperCase()}: ${on ? 'ON' : 'OFF'}`;
      btn.classList.toggle('active', on);
    }
    const finishBtn = panel.querySelector('[data-finish]');
    if (finishBtn) finishBtn.textContent = `FINISH: ${String(this.car && this.car.finish ? this.car.finish : this.profile.finish || 'gloss').toUpperCase()}`;
  }

  _useSafehouse() {
    if (!this.safehouseOwned) {
      if (typeof this._toast === 'function') this._toast('BUY A SAFE HOUSE IN THE SHOP', 1600);
      return;
    }
    const p = this.onFoot && this.player ? this.player : (this.car && typeof this.car.getPosition === 'function' ? this.car.getPosition() : { x: 0, z: 0 });
    if (Math.hypot(p.x - SAFEHOUSE.x, p.z - SAFEHOUSE.z) > 12) {
      if (typeof this._toast === 'function') this._toast('GO TO YOUR SAFE HOUSE', 1500);
      return;
    }
    const maxHp = (typeof SURVIVAL !== 'undefined' && SURVIVAL.maxHealth) || 100;
    this.health = maxHp;
    this.armor = 100;
    if (this.player) this.player.health = maxHp;
    if (typeof FUEL !== 'undefined' && FUEL.max) this.fuel = FUEL.max;
    if (this.car && typeof this.car.repairVehicle === 'function') this.car.repairVehicle();
    this.wanted = 0;
    this.spawnPoint = { x: SAFEHOUSE.x, z: SAFEHOUSE.z, heading: -Math.PI * 0.5 };
    if (typeof CityStorage.save === 'function') CityStorage.save({ lastPlayed: Date.now() });
    if (typeof this._toast === 'function') this._toast('SAFE HOUSE - HEALTH, ARMOUR, FUEL RESTORED', 2200);
    this._updateHud();
  }

  _checkToll(dt) {
    if (this._tollCooldown > 0) this._tollCooldown = Math.max(0, this._tollCooldown - dt);
    if (this.onFoot || !this.world || !Array.isArray(this.world.tollBooths)) return;
    if (this._tollCooldown > 0 || Math.abs(this.car.speed || 0) < 2) return;
    const p = this.car.getPosition();
    if (p.y > 3) return;
    for (const booth of this.world.tollBooths) {
      if (Math.hypot(p.x - booth.x, p.z - booth.z) > 9) continue;
      this._tollCooldown = 8;
      this._payFee(15, 'FLYOVER TOLL - $15');
      break;
    }
    for (const entry of (this.world.parkingEntries || [])) {
      if (Math.hypot(p.x - entry.x, p.z - entry.z) > 7) continue;
      this._tollCooldown = 8;
      this._payFee(5, 'PARKING - $5');
      break;
    }
  }

  _payFee(amount, message) {
    if (typeof CityStorage.save === 'function') {
      const prof = CityStorage.save({ coins: Math.max(0, (this.coins || 0) - amount) });
      if (prof && typeof prof.coins === 'number') this.coins = prof.coins;
    } else {
      this.coins = Math.max(0, (this.coins || 0) - amount);
    }
    if (typeof this._toast === 'function') this._toast(message, 1500);
  }

  _createCatMesh() {
    if (!this.scene || typeof THREE === 'undefined') return null;
    const g = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
    const pinkMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), furMat);
    body.scale.set(1, 0.8, 1.5);
    body.position.y = 0.38;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), furMat);
    head.position.set(0, 0.72, 0.42);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 4), furMat);
      ear.position.set(s * 0.16, 0.98, 0.42);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), darkMat);
      eye.position.set(s * 0.1, 0.74, 0.63);
      g.add(ear, eye);
    }
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), pinkMat);
    nose.position.set(0, 0.67, 0.67);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.8, 6), furMat);
    tail.position.set(0, 0.62, -0.55);
    tail.rotation.x = -0.7;
    g.add(body, head, nose, tail);
    g.position.set(0, 0.1, 0);
    this.scene.add(g);
    this.catMesh = g;
    this.catTail = tail;
    return g;
  }

  // Step 91: on-foot gun (replaces pet) ------------------------------------
  _createGunMesh() {
    if (!this.scene || typeof THREE === 'undefined') return null;
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.6 });
    const barrelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.8 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.34), bodyMat); body.position.set(0, 0, -0.05); g.add(body);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.12), bodyMat); grip.position.set(0, -0.14, 0.06); grip.rotation.x = 0.3; g.add(grip);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 8), barrelMat); barrel.rotation.x = Math.PI * 0.5; barrel.position.set(0, 0.02, -0.28); g.add(barrel);
    g.name = 'onFootGun';
    this._gunMesh = g;
    return g;
  }

  _updateGun(dt) {
    const armed = this.onFoot && this.weapon && this.weapon !== 'fists';
    // hide + skip when not on foot / unarmed
    if (!this.onFoot) { if (this._gunMesh) this._gunMesh.visible = false; return; }
    if (!this._gunMesh) this._createGunMesh();
    if (!this._gunMesh) return;
    const pm = this.player && this.player.mesh;
    if (pm && this._gunMesh.parent !== pm) { pm.add(this._gunMesh); }
    if (!this._gunMesh.parent) { (this.scene || (this.world && this.world.scene)).add(this._gunMesh); }
    // local position in player-mesh space (hand-ish, forward offset)
    this._gunMesh.position.set(0.34, 1.05, -0.18);
    this._gunMesh.rotation.set(0, 0, 0);
    this._gunMesh.visible = Boolean(armed);
    // Step 94: show touch AIM on foot + armed (mobile)
    const ab = document.getElementById('touch-aim');
    if (ab) { ab.classList.toggle('hidden', !armed); ab.classList.toggle('aiming', Boolean(this.aiming)); }
    // mobile pitch controls feed _aimPitch (default 0 keeps old behavior)
    const pu = document.getElementById('touch-pitch-up'); const pd = document.getElementById('touch-pitch-down');
    if (pu) pu.classList.toggle('hidden', !armed); if (pd) pd.classList.toggle('hidden', !armed);
    // crosshair handled by _updateHud (aiming && onFoot); do not fight it
  }

  _updateCat(dt) {
    // Step 91: pet (cat) replaced on foot by a gun - always hide the cat
    if (this.catMesh) this.catMesh.visible = false;
    return;
  }

  _petCat() {
    // Step 91: pet replaced; no cat to pet
    if (typeof this._toast === 'function') this._toast('NO PET - CARRY A GUN', 1400);
    return;
  }

  _collectPackage(index) {
    if (!this.collectedPackages) this.collectedPackages = new Set();
    if (this.collectedPackages.has(index)) return;
    this.collectedPackages.add(index);
    const total = this.world && Array.isArray(this.world.collectibles) ? this.world.collectibles.length : 24;
    if (typeof CityStorage.save === 'function') {
      CityStorage.save({ packages: Array.from(this.collectedPackages) });
      const p = CityStorage.addCoins(75);
      if (p && typeof p.coins === 'number') this.coins = p.coins;
    } else {
      this.coins = (this.coins || 0) + 75;
    }
    const count = this.collectedPackages.size;
    if (typeof this._toast === 'function') {
      this._toast(`HIDDEN PACKAGE ${count}/${total} - $75`, 1900);
      if ([5, 10, 20].includes(count)) this._toast(`PACKAGE BONUS ${count}/${total} - $300`, 2400);
    }
    if ([5, 10, 20].includes(count) && typeof CityStorage.addCoins === 'function') {
      const p = CityStorage.addCoins(300);
      if (p && typeof p.coins === 'number') this.coins = p.coins;
    }
    this._updateHud();
  }

  _checkLevelUp(previous) {
    const prev = typeof previous === 'number' ? previous : this.level;
    if (!(this.level > prev)) return;
    const titles = typeof LEVEL_TITLES !== 'undefined' ? LEVEL_TITLES : [];
    const title = titles[Math.min(titles.length - 1, Math.max(0, this.level - 1))] || 'CITY DRIVER';
    const overlay = document.getElementById('level-overlay');
    if (overlay) {
      const num = document.getElementById('level-number');
      const ttl = document.getElementById('level-title');
      if (num) num.textContent = `LEVEL ${this.level}`;
      if (ttl) ttl.textContent = title;
      overlay.classList.remove('hidden');
      this.paused = true;
    } else if (typeof this._toast === 'function') {
      this._toast(`LEVEL UP! LV ${this.level} - ${title}`, 2600);
    }
  }

  _completeMission() {
    const mState = this.activeMission;
    if (!mState || !mState.def) return;

    const def = mState.def;
    const dailyMul = def.daily ? 1.5 : 1;
    const reward = Math.round((mState.isReplay ? Math.max(40, Math.round((def.reward || 100) * 0.45)) : (def.reward || 100)) * dailyMul);
    const xpGain = Math.round((mState.isReplay ? Math.max(15, Math.round((def.xp || 50) * 0.5)) : (def.xp || 50)) * dailyMul);
    let rank = 3;
    if (typeof def.timeLimit === 'number' && typeof mState.timeLeft === 'number') {
      const frac = mState.timeLeft / def.timeLimit;
      rank = frac > 0.45 ? 3 : frac > 0.2 ? 2 : 1;
    } else if (this.car && typeof this.car.damage === 'number') {
      rank = this.car.damage < 20 ? 3 : this.car.damage < 50 ? 2 : 1;
    }
    if (typeof CityStorage.save === 'function') {
      const profNow = CityStorage.get ? CityStorage.get() : {};
      const ranks = { ...(profNow.missionRanks || {}) };
      ranks[def.id] = Math.max(rank, Number(ranks[def.id]) || 0);
      CityStorage.save({ missionRanks: ranks });
    }

    this._clearMissionMarker();

    if (typeof CityStorage !== 'undefined') {
      if (typeof CityStorage.addCoins === 'function') {
        CityStorage.addCoins(reward);
      }
      if (typeof CityStorage.addXp === 'function') {
        const updated = CityStorage.addXp(xpGain);
        if (updated && typeof updated.level === 'number') {
          this._checkLevelUp(this.level);
          this.level = updated.level;
        }
      }
      const prof = CityStorage.get ? CityStorage.get() : {};
      const doneList = Array.isArray(prof.missionsCompleted) ? prof.missionsCompleted.slice() : [];
      if (!doneList.includes(def.id)) {
        doneList.push(def.id);
      }
      if (typeof CityStorage.save === 'function') {
        CityStorage.save({ missionsCompleted: doneList, activeMission: null });
      }
      this.coins = typeof prof.coins === 'number' ? prof.coins : (this.coins || 0);
    } else {
      this.coins = (this.coins || 0) + reward;
    }

    if (def.type === 'pursuit') this.wanted = 0;
    this.activeMission = null;
    if (typeof this._toast === 'function') {
      const stars = '★'.repeat(rank) + '☆'.repeat(3 - rank);
      this._toast(`MISSION COMPLETE ${stars} +${reward} • +${xpGain}XP`, 2200);
    }
  }

  _missionText() {
    const mState = this.activeMission;
    if (!mState || !mState.def) return '';
    const def = mState.def;
    const cur = Math.min(mState.target, Math.floor(mState.progress || 0));
    const tgt = Math.floor(mState.target || 1);
    const timerPart = typeof mState.timeLeft === 'number' ? ` • ${Math.ceil(mState.timeLeft)}s` : '';
    const dailyTag = def.daily ? 'DAILY ' : '';

    if (def.type === 'range_challenge') {
      return `RANGE ${mState.score || 0} PTS • ${mState.combo || 0}X${timerPart}`;
    }
    // Step 78: per-type HUD for the Step-77 missions
    if (def.type === 'stunt') return `STUNT JUMPS ${cur}/${tgt}${timerPart}`;
    if (def.type === 'vigilante') return `VIGILANTE ${cur}/${tgt}${timerPart}`;
    if (def.type === 'bus') return `BUS ROUTE ${cur}/${tgt}${timerPart}`;
    if (def.type === 'cat_rescue') return `CAT RESCUE ${cur}/${tgt}${timerPart}`;
    if (def.type === 'turf_waves') {
      return `TURF WAVE ${Math.floor(mState.wave || 0) + 1}/${mState.target} • ${Math.ceil(mState.waveTime || 0)}s${timerPart}`;
    }
    if (def.type === 'heist_chain') {
      const labels = ['PLAN', 'BREAK IN', 'ESCAPE', 'LAUNDER'];
      return `HEIST ${Math.floor(mState.progress || 0)}/${mState.target}: ${labels[Math.min(3, Math.floor(mState.progress || 0))]}${timerPart}`;
    }
    if (def.type === 'breakdown') {
      return `BREAKDOWN: ${Math.floor(mState.work || 0)}/${mState.workTarget}s${timerPart}`;
    }
    if (def.type === 'drone') {
      return mState.progress === 0 ? `DRONE: REACH SKY METRO${timerPart}` : `DRONE: EN ROUTE${timerPart}`;
    }
    if (def.type === 'flyover_taxi') {
      return mState.progress === 0 ? `FLYOVER TAXI: PICK UP${timerPart}` : `FLYOVER TAXI: DROP OFF${timerPart}`;
    }
    if (def.type === 'rooftop') {
      return `ROOFTOP ${Math.floor(mState.progress || 0)}/${mState.target} - STAY ABOVE${timerPart}`;
    }
    if (def.type === 'flyover') {
      const labels = ['ENTER WEST RAMP', 'REACH UPPER DECK', 'DESCEND EAST RAMP', 'COMPLETE'];
      return `FLYOVER ${Math.floor(mState.progress || 0)}/3: ${labels[Math.min(3, Math.floor(mState.progress || 0))]}${timerPart}`;
    }
    if (def.type === 'ambulance' || def.type === 'fire') {
      const pp = this.car && typeof this.car.getPosition === 'function' ? this.car.getPosition() : null;
      const target = mState.checkpointTarget;
      if ((mState.work || 0) > 0) {
        return `${def.type === 'ambulance' ? 'TREATING' : 'FIGHTING FIRE'}: ${Math.floor(mState.work)}/${mState.workTarget}s`;
      }
      const dist = target && pp ? Math.round(Math.hypot(pp.x - target.x, pp.z - target.z)) : 0;
      return `${def.type === 'ambulance' ? 'REACH PATIENT' : 'REACH BLAZE'} (${dist}m)${timerPart}`;
    }
    if (def.type === 'pizza') {
      const pp = this.car && typeof this.car.getPosition === 'function' ? this.car.getPosition() : null;
      return `PIZZA: ${this._pizzaText(pp) || 'GET READY'}`;
    }
    if (def.type === 'photo') {
      return `PHOTOS ${cur}/${tgt}${timerPart}`;
    }
    if (def.type === 'stealth') {
      return `STEALTH ${cur}/${tgt}${timerPart}`;
    }
    if (def.type === 'cruise') {
      return `JOB: ${dailyTag}${def.name.toUpperCase()} (${cur}/${tgt}m)${timerPart}`;
    }
    if (def.type === 'survive') {
      return `JOB: ${dailyTag}${def.name.toUpperCase()} (${cur}/${tgt}s)${timerPart}`;
    }
    return `JOB: ${dailyTag}${def.name.toUpperCase()} (${cur}/${tgt})${timerPart}`;
  }

  _updateHud() {
    const coinsEl = document.getElementById('hud-coins');
    if (coinsEl) {
      coinsEl.textContent = String(Math.floor(this.coins ?? 0));
    }

    const levelEl = document.getElementById('hud-level');
    if (levelEl) levelEl.textContent = `LV ${Math.max(1, Math.floor(this.level || 1))}`;
    const lv = Math.max(1, Math.floor(this.level || 1));
    const area = (typeof LEVEL_AREAS !== 'undefined' && LEVEL_AREAS[lv - 1]) ? LEVEL_AREAS[lv - 1] : null;
    const areaEl = document.getElementById('hud-area');
    if (areaEl) {
      areaEl.textContent = area ? (area.area + ' - ' + area.name) : 'CITY';
      areaEl.title = area ? area.desc : 'Free roam';
      areaEl.setAttribute('aria-label', area ? area.desc : 'Free roam');
    }

    const speedBtn = document.getElementById('touch-speed');
    if (speedBtn) {
      const idx = Math.min(SPEED_LEVELS.length - 1, Math.max(0, this.speedLevel || 0));
      speedBtn.textContent = `SPD ${idx + 1}`;
      speedBtn.setAttribute('aria-label', `Speed level ${idx + 1}: ${SPEED_LEVELS[idx].label}`);
    }

    const footDial = document.getElementById('foot-dial');
    if (footDial) {
      footDial.classList.toggle('hidden', !this.onFoot);
    }
    const rideBtn = document.getElementById('touch-ride');
    if (rideBtn) {
      let showRide = Boolean(this.rideMode);
      if (!showRide && this.world) {
        const rp = this.onFoot && this.player
          ? { x: this.player.x, z: this.player.z }
          : (this.car && typeof this.car.getPosition === 'function' ? this.car.getPosition() : { x: 0, z: 0 });
        for (const agent of (this.world.trafficPool || [])) {
          if (agent && agent.typeKey === 'bus' && agent.group) {
            if (Math.hypot(agent.group.position.x - rp.x, agent.group.position.z - rp.z) < 16) { showRide = true; break; }
          }
        }
        if (!showRide) {
          for (const tc of (this.world.trainCars || [])) {
            if (tc && tc.group && Math.hypot(tc.group.position.x - rp.x, tc.group.position.z - rp.z) < 10) { showRide = true; break; }
          }
        }
        if (!showRide) {
          for (const pl of (this.world.planes || [])) {
            if (pl && pl.group && Math.hypot(pl.group.position.x - rp.x, pl.group.position.z - rp.z) < 12) { showRide = true; break; }
          }
        }
      }
      rideBtn.classList.toggle('hidden', !showRide);
    }
    const hp = this.onFoot && this.player ? this.player : (this.car && typeof this.car.getPosition === 'function' ? this.car.getPosition() : { x: 0, z: 0 });
    const metroBtn2 = document.getElementById('touch-metro');
    if (metroBtn2 && this.world && Array.isArray(this.world.metroStations)) {
      let near = false;
      for (const s of this.world.metroStations) {
        if (Math.hypot(s.x - hp.x, s.z - hp.z) < 12) { near = true; break; }
      }
      metroBtn2.classList.toggle('hidden', !near);
    }
    const enterBtn2 = document.getElementById('touch-enter');
    if (enterBtn2) {
      let showEnter = Boolean(this._inShop);
      if (!showEnter && this.world && Array.isArray(this.world.shopInteriors)) {
        for (const s of this.world.shopInteriors) {
          if (Math.hypot(s.x - hp.x, s.z - hp.z) < 8) { showEnter = true; break; }
        }
      }
      enterBtn2.classList.toggle('hidden', !showEnter);
      enterBtn2.textContent = this._inShop ? 'EXIT' : 'ENTER';
    }
    const talkBtn2 = document.getElementById('touch-talk');
    if (talkBtn2 && this.world && Array.isArray(this.world.storyNpcs)) {
      let showTalk = false;
      for (const npc of this.world.storyNpcs) {
        if (!npc || npc.done) continue;
        if (Math.hypot(npc.x - hp.x, npc.z - hp.z) < 8) { showTalk = true; break; }
      }
      if (!showTalk && Array.isArray(this.world.phoneBooths)) {
        for (const booth of this.world.phoneBooths) {
          if (booth && Math.hypot(booth.x - hp.x, booth.z - hp.z) < 8) { showTalk = true; break; }
        }
      }
      talkBtn2.classList.toggle('hidden', !showTalk);
    }
    const monoBtn2 = document.getElementById('touch-monorail');
    if (monoBtn2 && this.world && Array.isArray(this.world.monorailStations)) {
      let showMono = false;
      for (const st of this.world.monorailStations) {
        if (Math.hypot(st.x - hp.x, st.z - hp.z) < 12 && Math.abs((hp.y || 0) - st.y) < 8) { showMono = true; break; }
      }
      monoBtn2.classList.toggle('hidden', !showMono);
    }
    if (document.body) document.body.classList.toggle('on-foot', Boolean(this.onFoot));
    const crossEl = document.getElementById('crosshair');
    if (crossEl) crossEl.classList.toggle('hidden', !(this.aiming && this.onFoot));

    const safeBtn2 = document.getElementById('touch-safe');
    if (safeBtn2) {
      const p2 = this.onFoot && this.player ? this.player : (this.car && typeof this.car.getPosition === 'function' ? this.car.getPosition() : { x: 0, z: 0 });
      safeBtn2.classList.toggle('hidden', !(this.safehouseOwned && Math.hypot(p2.x - SAFEHOUSE.x, p2.z - SAFEHOUSE.z) < 12));
    }

    const petBtn2 = document.getElementById('touch-weapon');
    if (petBtn2) {
      // weapon button (replaces pet + gun symbol); on foot always
      petBtn2.classList.toggle('hidden', !this.onFoot);
    }
    const dodgeHudBtn = document.getElementById('touch-dodge');
    if (dodgeHudBtn) dodgeHudBtn.classList.toggle('hidden', !this.onFoot);
    const jumpHudBtn = document.getElementById('touch-jump');
    if (jumpHudBtn) jumpHudBtn.classList.toggle('hidden', !this.onFoot);
    if (typeof this._updateVehicleButtons === 'function') this._updateVehicleButtons();
    const nitroEl = document.getElementById('hud-nitro');
    if (nitroEl) {
      const nVal = Math.ceil((this.car && typeof this.car.nitro === 'number') ? this.car.nitro : 100);
      const isBoosting = Boolean(this.car && this.car.boosting);
      nitroEl.textContent = `NOS ${nVal}%`;
      nitroEl.classList.toggle('active', isBoosting || nVal < 25);
    }

    const flightEl = document.getElementById('flight-hud');
    if (flightEl) {
      const labels = (typeof FLIGHT !== 'undefined' && Array.isArray(FLIGHT.throttleLabels))
        ? FLIGHT.throttleLabels
        : ['IDLE', 'LOW', 'MED', 'HIGH'];
      const lvlIdx = clamp(Math.round(typeof this.throttleLevel === 'number' ? this.throttleLevel : 0), 0, labels.length - 1);
      const altRounded = Math.round(this.flightAltitude || 0);
      const lr = typeof this._liftRate === 'number' ? this._liftRate : 0;
      const vState = lr > 0.08 ? 'CLIMB' : (lr < -0.08 ? 'DESC' : 'HOVER');
      flightEl.textContent = `ALT ${altRounded}M • ${labels[lvlIdx]} • ${vState}`;
      flightEl.classList.toggle('active', Boolean(this.flightMode));
    }
    const busHud = document.getElementById('bus-hud');
    if (busHud) {
      if (this.rideMode === 'bus' && this.rideVehicle) {
        const bp = this.rideVehicle.position;
        let next = null;
        let best = Infinity;
        for (const stop of (this.world && this.world.busStops) || []) {
          const d = Math.hypot(stop.x - bp.x, stop.z - bp.z);
          if (d < best) { best = d; next = stop; }
        }
        const eta = next ? Math.max(1, Math.round(best / 9)) : 0;
        busHud.textContent = next ? `BUS: NEXT STOP ${eta}s` : 'BUS: IN SERVICE';
        busHud.classList.remove('hidden');
      } else {
        busHud.classList.add('hidden');
      }
    }

    const weaponEl = document.getElementById('hud-weapon');
    if (weaponEl) {
      const wk = this.weapon || 'fists';
      const am = wk === 'fists' ? '∞' : (typeof this.ammo?.[wk] === 'number' ? this.ammo[wk] : 0);
      const res = wk === 'fists' ? '' : `+${typeof this.reserveAmmo?.[wk] === 'number' ? this.reserveAmmo[wk] : 0}`;
      weaponEl.textContent = `WEAPON: ${wk.toUpperCase()}${this.dualWield && wk !== 'fists' ? ' DUAL' : ''} • ${am}${res} • ARM ${Math.floor(this.armor || 0)}`;
    }

    const pizzaHud = document.getElementById('pizza-hud');
    if (pizzaHud) {
      const pizzaPos = this.car && typeof this.car.getPosition === 'function' ? this.car.getPosition() : { x: 0, z: 0 };
      if (this.deliveryMode && this.deliveryMode.active && typeof this._continuousText === 'function') {
        pizzaHud.textContent = this._continuousText(pizzaPos);
        pizzaHud.classList.remove('hidden');
      } else if (typeof this._pizzaText === 'function' && this._pizzaText(pizzaPos)) {
        pizzaHud.textContent = this._pizzaText(pizzaPos);
        pizzaHud.classList.remove('hidden');
      } else {
        pizzaHud.classList.add('hidden');
      }
    }

    const timeEl = document.getElementById('hud-time');
    if (timeEl) {
      const totalSec = Math.max(0, Math.floor(this.elapsedTime ?? this.time ?? 0));
      const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
      const secs = String(totalSec % 60).padStart(2, '0');
      timeEl.textContent = `${mins}:${secs}`;
    }

    const speedEl = document.getElementById('hud-speed-big');
    if (speedEl && this.car) {
      const kmh = Math.round(Math.abs(this.car.speed ?? 0) * 3.6);
      speedEl.textContent = String(kmh);
    }

    const comboEl = document.getElementById('hud-combo');
    if (comboEl) {
      const combo = this.combo ?? 0;
      comboEl.textContent = combo > 1 ? `${combo}X` : '';
    }

    const hpFill = document.getElementById('hud-health-fill');
    if (hpFill) {
      const maxHp = (typeof SURVIVAL !== 'undefined' && SURVIVAL.maxHealth) || 100;
      const curHp = typeof this.health === 'number' ? this.health : maxHp;
      hpFill.style.width = `${clamp((curHp / maxHp) * 100, 0, 100)}%`;
    }

    const wantedEl = document.getElementById('hud-wanted');
    if (wantedEl) {
      const maxStars = (typeof SURVIVAL !== 'undefined' && SURVIVAL.wantedMax) || 5;
      const stars = clamp(Math.round(this.wanted ?? 0), 0, maxStars);
      wantedEl.textContent = '★'.repeat(stars) + '☆'.repeat(maxStars - stars);
    }

    const bribeBtn = document.getElementById('touch-bribe');
    if (bribeBtn) {
      const hasWanted = Boolean(this.wanted && this.wanted > 0);
      bribeBtn.classList.toggle('hidden', !hasWanted);
      bribeBtn.textContent = 'BRIBE $' + (500 * Math.max(1, Math.ceil(this.wanted || 0)));
    }

    const radioHudBtn = document.getElementById('touch-radio');
    if (radioHudBtn) {
      radioHudBtn.classList.toggle('hidden', this.onFoot);
      const rs = (typeof RADIO_STATIONS !== 'undefined' && RADIO_STATIONS[this.radioStation || 0]) || null;
      radioHudBtn.textContent = rs ? `RADIO ${(this.radioStation || 0) + 1}` : 'RADIO';
      if (rs && rs.color) radioHudBtn.style.borderColor = rs.color;
    }

    const fuelEl = document.getElementById('hud-fuel');
    if (fuelEl) {
      const maxFuel = (typeof FUEL !== 'undefined' && FUEL.max) || 100;
      const curFuel = typeof this.fuel === 'number' ? this.fuel : maxFuel;
      fuelEl.textContent = `${Math.ceil((curFuel / maxFuel) * 100)}%`;
    }

    const dmgEl = document.getElementById('hud-damage');
    const dmgVal = document.getElementById('hud-damage-value');
    if (dmgEl && dmgVal) {
      const dmg = Math.round(this.car && typeof this.car.damage === 'number' ? this.car.damage : 0);
      dmgEl.classList.add('hidden');
      dmgVal.textContent = `${dmg}%`;
    }

    const propVal = document.getElementById('hud-property-value');
    if (propVal) {
      const pr = this.properties || {};
      const rate = (pr.apartment || 0) * 12 + (pr.store || 0) * 20 + (pr.carpark || 0) * 15;
      propVal.textContent = `$${rate}/wk`;
    }

    const turfVal = document.getElementById('hud-territory-value');
    if (turfVal) {
      const owned = Object.values(this.territories || {}).filter((v) => v === 'player').length;
      turfVal.textContent = `${owned}/${(typeof TERRITORIES !== 'undefined' ? TERRITORIES.length : 5)}`;
    }

    const pkgVal = document.getElementById('hud-package-value');
    if (pkgVal) {
      const total = this.world && Array.isArray(this.world.collectibles) ? this.world.collectibles.length : 24;
      pkgVal.textContent = `${this.collectedPackages ? this.collectedPackages.size : 0}/${total}`;
    }

    const taxiEl = document.getElementById('hud-taxi');
    if (taxiEl) {
      const earned = Math.floor(this.taxiEarnings ?? 0);
      if (!this.taxiMode) {
        const co = ` G${this.taxiGarage || 0}/D${this.taxiDrivers || 0}`;
        taxiEl.textContent = (earned > 0 ? `TAXI: OFF ($${earned})` : 'TAXI: OFF') + co;
        taxiEl.classList.remove('active');
      } else {
        const co = ` G${this.taxiGarage || 0}/D${this.taxiDrivers || 0}`;
        taxiEl.textContent = this.taxiPassenger
          ? `TAXI: FARE • $${earned} • LV${this.taxiLevel || 0}${co}`
          : `TAXI: ON • $${earned} • LV${this.taxiLevel || 0}${co}`;
        taxiEl.classList.add('active');
      }
    }

    const missionEl = document.getElementById('hud-mission');
    if (missionEl) {
      const pPos = this.car && typeof this.car.getPosition === 'function'
        ? this.car.getPosition()
        : { x: 0, z: 0 };
      let text = '';
      if (this.taxiMode) {
        if (this.taxiPassenger && this.taxiTarget) {
          const dist = Math.round(Math.hypot(pPos.x - this.taxiTarget.x, pPos.z - this.taxiTarget.z));
          const origin = this.taxiPickupPos || pPos;
          const tripDist = Math.hypot(this.taxiTarget.x - origin.x, this.taxiTarget.z - origin.z);
          const base = (typeof TAXI !== 'undefined' && TAXI.fareBase) || 35;
          const perM = (typeof TAXI !== 'undefined' && TAXI.farePerMeter) || 0.5;
          const estFare = Math.round(base + tripDist * perM);
          const etaSec = Math.max(1, Math.round(dist / 16));
          text = `DRIVE TO MARKER (${dist}m • ~${etaSec}s) - FARE $${estFare}`;
        } else if (typeof this._pickupHint === 'function') {
          text = this._pickupHint(pPos);
        } else {
          text = 'DRIVE NEAR A PEDESTRIAN TO PICK UP';
        }
      } else if (this.activeMission && typeof this._missionText === 'function') {
        text = this._missionText();
      }
      missionEl.textContent = text;
      missionEl.classList.toggle('hidden', !text);
    }
    this._refreshGarageUI();
  }

  // Part C+: full-map view (scaled copy of the minimap render; no refactor)
  _cycleRadio() {
    if (typeof RADIO_STATIONS === 'undefined' || !Array.isArray(RADIO_STATIONS) || !RADIO_STATIONS.length) return;
    this.radioStation = ((this.radioStation || 0) + 1) % RADIO_STATIONS.length;
    const st = RADIO_STATIONS[this.radioStation];
    if (this.audio && typeof this.audio.radioJingle === 'function') this.audio.radioJingle(st.tone || 330);
    if (typeof this._toast === 'function') this._toast(`${st.name} ${st.freq} FM`, 1600);
    const btn = document.getElementById('touch-radio');
    if (btn && st.color) btn.style.borderColor = st.color;
    if (typeof this._updateHud === 'function') this._updateHud();
  }

  _candyPrice() {
    return Math.max(60, Math.round(100 + 40 * Math.sin((this.elapsedTime || 0) / 20)));
  }

  _openTrade() {
    let ov = document.getElementById('trade-overlay');
    if (!ov) { ov = document.createElement('div'); ov.id = 'trade-overlay'; ov.className = 'overlay'; document.body.appendChild(ov); }
    const price = this._candyPrice();
    const movieIncome = 25 * (1 + (this.moviePromo || 0));
    ov.innerHTML = '<div class="overlay-card" style="max-width:min(92vw,460px);text-align:center">' +
      '<h2 class="pause-title">GOODIES & MOVIES</h2>' +
      `<div style="color:#cbd5e1;font-size:13px;margin:6px 0">CANDY MARKET $${price} | YOU HAVE ${this.candyQty} @ $${Math.round(this.candyAvg)}</div>` +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin:8px 0">' +
      '<button class="secondary-button" type="button" id="trade-buy-candy">BUY CANDY $100</button>' +
      `<button class="secondary-button" type="button" id="trade-sell-candy">SELL ALL ($${price * (this.candyQty || 0)})</button>` +
      '</div>' +
      `<div style="color:#cbd5e1;font-size:13px;margin:6px 0">MOVIE: ${this.movieOwned ? 'OWNED' : 'NOT OWNED'} | PROMO ${this.moviePromo || 0} | INCOME $${movieIncome}/30s</div>` +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin:8px 0">' +
      `<button class="secondary-button" type="button" id="trade-buy-movie"${this.movieOwned ? ' disabled' : ''}>${this.movieOwned ? 'MOVIE OWNED' : 'BUY MOVIE $500'}</button>` +
      '<button class="secondary-button" type="button" id="trade-promote">PROMOTE $200</button>' +
      '</div>' +
      '<div class="overlay-actions"><button class="secondary-button" id="trade-close" type="button">CLOSE</button></div></div>';
    ov.classList.remove('hidden');
    const saveGoods = () => {
      if (typeof CityStorage.save === 'function') CityStorage.save({ coins: this.coins, candyQty: this.candyQty, candyAvg: this.candyAvg, movieOwned: this.movieOwned, moviePromo: this.moviePromo });
      if (typeof this._updateHud === 'function') this._updateHud();
    };
    const close = document.getElementById('trade-close');
    if (close) close.addEventListener('click', () => ov.classList.add('hidden'));
    const buyC = document.getElementById('trade-buy-candy');
    if (buyC) buyC.addEventListener('click', () => {
      if ((this.coins || 0) < 100) { if (typeof this._toast === 'function') this._toast('NEED $100', 1300); return; }
      this.coins -= 100;
      const q = this.candyQty || 0;
      this.candyAvg = ((this.candyAvg || 0) * q + 100) / (q + 1);
      this.candyQty = q + 1;
      saveGoods();
      this._openTrade();
    });
    const sellC = document.getElementById('trade-sell-candy');
    if (sellC) sellC.addEventListener('click', () => {
      if (!(this.candyQty > 0)) { if (typeof this._toast === 'function') this._toast('NO CANDY TO SELL', 1300); return; }
      const proceeds = this.candyQty * price;
      const profit = Math.round(proceeds - this.candyQty * (this.candyAvg || 0));
      this.coins += proceeds;
      this.candyQty = 0;
      this.candyAvg = 0;
      if (typeof this._toast === 'function') this._toast(`SOLD CANDY +$${proceeds} (${profit >= 0 ? '+' : ''}$${profit})`, 1800);
      saveGoods();
      this._openTrade();
    });
    const buyM = document.getElementById('trade-buy-movie');
    if (buyM) buyM.addEventListener('click', () => {
      if (this.movieOwned) return;
      if ((this.coins || 0) < 500) { if (typeof this._toast === 'function') this._toast('NEED $500', 1300); return; }
      this.coins -= 500;
      this.movieOwned = true;
      if (typeof this._toast === 'function') this._toast('MOVIE BOUGHT - PROMOTE IT', 1600);
      saveGoods();
      this._openTrade();
    });
    const promo = document.getElementById('trade-promote');
    if (promo) promo.addEventListener('click', () => {
      if (!this.movieOwned) { if (typeof this._toast === 'function') this._toast('BUY THE MOVIE FIRST', 1300); return; }
      if ((this.coins || 0) < 200) { if (typeof this._toast === 'function') this._toast('NEED $200', 1300); return; }
      this.coins -= 200;
      this.moviePromo = (this.moviePromo || 0) + 1;
      if (typeof this._toast === 'function') this._toast(`PROMO UP - INCOME $${25 * (1 + this.moviePromo)}/30s`, 1600);
      saveGoods();
      this._openTrade();
    });
  }

  _openContacts() {
    let ov = document.getElementById('contacts-overlay');
    if (!ov) {
      ov = document.createElement('div'); ov.id = 'contacts-overlay'; ov.className = 'overlay';
      ov.innerHTML = '<div class="overlay-card" style="max-width:min(92vw,420px);text-align:center">' +
        '<h2 class="pause-title">CONTACTS</h2>' +
        '<div style="color:#cbd5e1;font-size:13px;margin:6px 0">CALL L.C. - WHO DO YOU NEED?</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin:8px 0">' +
        '<button class="secondary-button" type="button" data-contact="taxi">TAXI</button>' +
        '<button class="secondary-button" type="button" data-contact="missions">JOBS</button>' +
        '<button class="secondary-button" type="button" data-contact="weapon">WEAPONS</button>' +
        '<button class="secondary-button" type="button" data-contact="shop">CAR RENTAL</button>' +
        '<button class="secondary-button" type="button" data-contact="bribe">BRIBE</button>' +
        '<button class="secondary-button" type="button" data-contact="trade">TRADE</button>' +
        '</div>' +
        '<div class="overlay-actions"><button class="secondary-button" id="contacts-close" type="button">HANG UP</button></div></div>';
      document.body.appendChild(ov);
      const close = ov.querySelector('#contacts-close');
      if (close) close.addEventListener('click', () => ov.classList.add('hidden'));
      const contactMap = { taxi: 'touch-taxi', missions: 'touch-missions', weapon: 'touch-weapon', shop: 'touch-shop', bribe: 'touch-bribe' };
      for (const btn of ov.querySelectorAll('[data-contact]')) {
        btn.addEventListener('click', () => {
          const key = btn.getAttribute('data-contact');
          if (key === 'trade') {
            ov.classList.add('hidden');
            if (typeof this._openTrade === 'function') this._openTrade();
            return;
          }
          const target = document.getElementById(contactMap[key] || '');
          if (target) target.click();
          ov.classList.add('hidden');
        });
      }
    }
    ov.classList.remove('hidden');
  }

  _openFullMap() {
    let ov = document.getElementById('fullmap-overlay');
    if (!ov) {
      ov = document.createElement('div'); ov.id = 'fullmap-overlay'; ov.className = 'overlay';
      ov.innerHTML = '<div class="overlay-card" style="max-width:min(92vw,640px)"><h2 class="pause-title">CITY MAP</h2>' +
        '<canvas id="fullmap" width="560" height="560" style="width:100%;height:auto;border-radius:8px"></canvas>' +
        '<div id="fullmap-objective" style="color:#cbd5e1;font-size:13px;margin:8px 0"></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin:8px 0">' +
        '<button class="secondary-button" type="button" data-service="taxi">TAXI</button>' +
        '<button class="secondary-button" type="button" data-service="shop">CAR RENTAL</button>' +
        '<button class="secondary-button" type="button" data-service="weapon">WEAPONS</button>' +
        '<button class="secondary-button" type="button" data-service="missions">JOBS</button>' +
        '<button class="secondary-button" type="button" data-service="bribe">BRIBE</button>' +
        '</div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin:6px 0">' +
        '<button class="secondary-button" type="button" data-mapfilter="all">ALL FILTERS</button>' +
        '<button class="secondary-button" type="button" data-mapfilter="services">SERVICES</button>' +
        '<button class="secondary-button" type="button" data-mapfilter="travel">TRAVEL</button>' +
        '<button class="secondary-button" type="button" data-mapfilter="places">PLACES</button>' +
        '</div>' +
        '<div style="color:#cbd5e1;font-size:11px;line-height:1.6;text-align:center;margin:4px 0 8px">' +
        '<span>G AMMU</span> · ' +
        '<span>F FUEL</span> · ' +
        '<span>B BUS/BEACH</span> · ' +
        '<span>P PIZZA/PARK</span> · ' +
        '<span>H HOSPITAL/HARBOR</span> · ' +
        '<span>M METRO</span> · ' +
        '<span>K PARK</span> · ' +
        '<span>C CIVIC</span> · ' +
        '<span>X SITE</span> · ' +
        '<span>N MARKET</span> · ' +
        '<span>U SUBWAY</span> · ' +
        '<span>L LIGHTHOUSE</span>' +
        '</div>' +
        '<div class="overlay-actions"><button class="secondary-button" id="fullmap-close" type="button">CLOSE</button></div></div>';
      document.body.appendChild(ov);
      const close = ov.querySelector('#fullmap-close'); if (close) close.addEventListener('click', () => ov.classList.add('hidden'));
      const serviceMap = {
        taxi: 'touch-taxi',
        shop: 'touch-shop',
        weapon: 'touch-weapon',
        missions: 'touch-missions',
        bribe: 'touch-bribe'
      };
      const svcBtns = ov.querySelectorAll('[data-service]');
      for (const btn of svcBtns) {
        btn.addEventListener('click', () => {
          const key = btn.getAttribute('data-service');
          const targetId = key ? serviceMap[key] : '';
          const target = targetId ? document.getElementById(targetId) : null;
          if (target) target.click();
          ov.classList.add('hidden');
        });
      }
      const filterBtns = ov.querySelectorAll('[data-mapfilter]');
      const syncFilterOutlines = () => {
        const active = this._mapFilter || 'all';
        for (const fBtn of filterBtns) {
          fBtn.style.outline = fBtn.getAttribute('data-mapfilter') === active ? '2px solid #facc15' : '';
        }
      };
      syncFilterOutlines();
      for (const fBtn of filterBtns) {
        fBtn.addEventListener('click', () => {
          this._mapFilter = fBtn.getAttribute('data-mapfilter') || 'all';
          syncFilterOutlines();
          this._openFullMap();
        });
      }
    }
    ov.classList.remove('hidden');
    if (typeof this._updateMinimap === 'function') this._updateMinimap();
    const fm = document.getElementById('fullmap');
    if (fm && this.minimapCanvas) {
      const fc = fm.getContext('2d');
      fc.clearRect(0, 0, fm.width, fm.height);
      fc.drawImage(this.minimapCanvas, 0, 0, fm.width, fm.height);
      const span = (typeof WORLD_CFG !== 'undefined' && WORLD_CFG.gridSpan) ? WORLD_CFG.gridSpan : 1100;
      const px = (wx) => ((wx / span) + 0.5) * fm.width;
      const pz = (wz) => ((wz / span) + 0.5) * fm.height;
      const labels = [
        { text: 'DOWNTOWN', x: 0, z: 0 },
        { text: 'SUBURBS', x: -430, z: -330 },
        { text: 'BEVERLY HILLS', x: 430, z: -330 },
        { text: 'HIGHWAY', x: 0, z: -460 },
        { text: 'COAST', x: 0, z: 737 },
        { text: 'HARBOR', x: 0, z: 830 }
      ];
      fc.font = 'bold 13px sans-serif';
      fc.textAlign = 'center';
      fc.textBaseline = 'middle';
      for (const item of labels) {
        const cx = Math.max(70, Math.min(fm.width - 70, px(item.x)));
        const cz = Math.max(16, Math.min(fm.height - 16, pz(item.z)));
        const tw = fc.measureText(item.text).width + 12;
        const th = 20;
        fc.fillStyle = 'rgba(15,23,42,0.72)';
        fc.fillRect(cx - tw * 0.5, cz - th * 0.5, tw, th);
        fc.fillStyle = '#ffffff';
        fc.fillText(item.text, cx, cz);
      }
      const w = this.world;
      const filter = this._mapFilter || 'all';
      const showServices = filter === 'all' || filter === 'services';
      const showTravel = filter === 'all' || filter === 'travel';
      const showPlaces = filter === 'all' || filter === 'places';
      if (w) {
        const drawPin = (wx, wz, label, color) => {
          if (typeof wx !== 'number' || typeof wz !== 'number') return;
          const cx = Math.max(12, Math.min(fm.width - 12, px(wx)));
          const cz = Math.max(12, Math.min(fm.height - 12, pz(wz)));
          fc.beginPath();
          fc.arc(cx, cz, 9, 0, Math.PI * 2);
          fc.fillStyle = color;
          fc.fill();
          fc.font = 'bold 10px sans-serif';
          fc.textAlign = 'center';
          fc.textBaseline = 'middle';
          fc.fillStyle = '#0f172a';
          fc.fillText(String(label || ''), cx, cz);
        };
        if (showServices && w.gunStorePos) drawPin(w.gunStorePos.x, w.gunStorePos.z, 'G', '#f472b6');
        if (showServices && Array.isArray(w.fuelStations)) {
          for (let i = 0; i < w.fuelStations.length && i < 8; i++) {
            const st = w.fuelStations[i];
            if (st) drawPin(st.x, st.z, 'F', '#facc15');
          }
        }
        if (showTravel && Array.isArray(w.busStops)) {
          for (let i = 0; i < w.busStops.length && i < 14; i++) {
            const bs = w.busStops[i];
            if (bs) drawPin(bs.x, bs.z, 'B', '#38bdf8');
          }
        }
        if (showServices && Array.isArray(w.pizzaShops)) {
          for (let i = 0; i < w.pizzaShops.length && i < 8; i++) {
            const pzShop = w.pizzaShops[i];
            if (pzShop) drawPin(pzShop.x, pzShop.z, 'P', '#fb923c');
          }
        }
        if (showServices && w.hospitalPos) drawPin(w.hospitalPos.x, w.hospitalPos.z, 'H', '#f87171');
        if (showTravel && Array.isArray(w.metroStations)) {
          for (let i = 0; i < w.metroStations.length && i < 6; i++) {
            const ms = w.metroStations[i];
            if (ms) drawPin(ms.x, ms.z, 'M', '#a78bfa');
          }
        }
        if (showPlaces && Array.isArray(w.extraPois)) {
          for (const ep of w.extraPois) {
            if (ep) drawPin(ep.x, ep.z, ep.letter, ep.color || '#e2e8f0');
          }
        }
      }
    }
    const objEl = document.getElementById('fullmap-objective');
    if (objEl) {
      objEl.textContent = this.activeMission && this.activeMission.def
        ? (this.activeMission.def.name + ' - ' + (this.activeMission.def.description || ''))
        : 'FREE ROAM';
    }
  }

_updateMinimap() {
    const canvas = document.getElementById('minimap') || this.minimapCanvas;
    if (!canvas || typeof canvas.getContext !== 'function') return;
    const realCtx = canvas.getContext('2d');
    if (!realCtx) return;
    let ctx = realCtx;

    const w = canvas.width || 152;
    const h = canvas.height || 152;
    const span = (typeof WORLD_CFG !== 'undefined' && WORLD_CFG.gridSpan) ? WORLD_CFG.gridSpan : 1100;
    const halfSpan = span * 0.5;

    const carPos = this.onFoot && this.player
      ? { x: this.player.x, z: this.player.z }
      : (this.car && typeof this.car.getPosition === 'function' ? this.car.getPosition() : { x: 0, z: 0 });
    const outsideCity = Math.abs(carPos.x || 0) > halfSpan || Math.abs(carPos.z || 0) > halfSpan;
    const viewSpan = outsideCity ? 420 : span;
    const viewX = outsideCity ? (carPos.x || 0) : 0;
    const viewZ = outsideCity ? (carPos.z || 0) : 0;
    const toX = (wx) => ((wx - viewX) / viewSpan + 0.5) * w;
    const toY = (wz) => ((wz - viewZ) / viewSpan + 0.5) * h;
    // Static POI letters only draw near the player so the 152px map stays
    // readable (13+ letter types overlaid city-wide was unreadable clutter).
    // Objectives, territory rings and the player arrow are never filtered.
    const poiNear = (wx, wz, range = 200) => {
      const dx = (wx || 0) - (carPos.x || 0);
      const dz = (wz || 0) - (carPos.z || 0);
      return dx * dx + dz * dz <= range * range;
    };

    // Static map background is cached while inside the city (400 blocks + 21 streets).
    let skipStatic = false;
    let cache = null;
    if (!outsideCity) {
      if (!this._mapCache || this._mapCache.width !== w || this._mapCache.height !== h) {
        this._mapCache = document.createElement('canvas');
        this._mapCache.width = w;
        this._mapCache.height = h;
        this._mapCacheReady = false;
      }
      cache = this._mapCache;
      if (this._mapCacheReady) {
        realCtx.drawImage(cache, 0, 0);
        skipStatic = true;
      } else {
        ctx = cache.getContext('2d');
      }
    }

    if (!skipStatic) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = outsideCity ? '#0d2218' : '#0b1220';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(toX(-halfSpan), toY(-halfSpan), (span / viewSpan) * w, (span / viewSpan) * h);

    if (outsideCity && this.world && Array.isArray(this.world.openWorldProps)) {
      ctx.fillStyle = 'rgba(74, 222, 128, 0.65)';
      for (const prop of this.world.openWorldProps) {
        if (!prop || !prop.group) continue;
        const p = prop.group.position;
        const px = toX(p.x);
        const py = toY(p.z);
        if (px < 0 || px > w || py < 0 || py > h) continue;
        ctx.fillRect(px - 1, py - 1, 2, 2);
      }
    }

    // Block outlines
    if (this.world && Array.isArray(this.world.blockCenters) && typeof WORLD_CFG !== 'undefined') {
      const bw = Math.max(2, ((WORLD_CFG.blockSize || 50) / viewSpan) * w);
      ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.45)';
      ctx.lineWidth = 0.7;
      for (let i = 0; i < this.world.blockCenters.length; i++) {
        const b = this.world.blockCenters[i];
        if (!b) continue;
        const bx = toX(b.x) - bw * 0.5;
        const by = toY(b.z) - bw * 0.5;
        ctx.fillRect(bx, by, bw, bw);
        ctx.strokeRect(bx, by, bw, bw);
      }
    }

    // Street grid
    if (this.world && Array.isArray(this.world.streetCoords)) {
      const roadPx = Math.max(1.5, ((WORLD_CFG.roadWidth || 14) / viewSpan) * w);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = roadPx;
      for (let i = 0; i < this.world.streetCoords.length; i++) {
        const s = this.world.streetCoords[i];
        const px = toX(s);
        const py = toY(s);

        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, h);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, py);
        ctx.lineTo(w, py);
        ctx.stroke();
      }
    }

    }
    if (cache && !skipStatic) {
      realCtx.drawImage(cache, 0, 0);
      ctx = realCtx;
      this._mapCacheReady = true;
    }

    // Landmarks: Station (T) and Airport (A)
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const stationX = this.world && typeof this.world.railX === 'number' ? toX(this.world.railX) : w * 0.5;
    const stationY = toY(0);
    if (poiNear(this.world && typeof this.world.railX === 'number' ? this.world.railX : 0, 0)) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillText('T', stationX, stationY);
    }

    const airportX = toX(halfSpan * 0.55);
    const airportY = toY(halfSpan * 0.55);
    if (poiNear(halfSpan * 0.55, halfSpan * 0.55)) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillText('A', airportX, airportY);
    }

    // Fuel stations (F)
    if (this.world && Array.isArray(this.world.fuelStations)) {
      for (let i = 0; i < this.world.fuelStations.length; i++) {
        const fs = this.world.fuelStations[i];
        if (!fs) continue;
        // Wider radius than other letters: there is no low-fuel warning, so the
        // player must be able to spot a station from a distance.
        if (!poiNear(fs.x || 0, fs.z || 0, 420)) continue;
        const fx = toX(fs.x || 0);
        const fy = toY(fs.z || 0);
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(fx, fy, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#090d16';
        ctx.fillText('F', fx, fy + 0.5);
      }
    }

    // Outskirts routes linking neighbourhoods to the city
    if (this.world && Array.isArray(this.world.outsideRoutes)) {
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = outsideCity ? 5 : 3;
      for (const r of this.world.outsideRoutes) {
        if (!r) continue;
        ctx.beginPath();
        ctx.moveTo(toX(r.ax), toY(r.az));
        ctx.lineTo(toX(r.bx), toY(r.bz));
        ctx.stroke();
      }
    }

    // District landmarks
    if (this.world && this.world.island) {
      const ib = this.world.island.bridge;
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(toX(ib.ax), toY(ib.az));
      ctx.lineTo(toX(ib.bx), toY(ib.bz));
      ctx.stroke();
      if (poiNear(this.world.island.x, this.world.island.z)) {
        ctx.fillStyle = '#86efac';
        ctx.fillText('I', toX(this.world.island.x), toY(this.world.island.z));
      }
    }
    if (this.world && this.world.harbour && poiNear(this.world.harbour.x, this.world.harbour.z)) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillText('H', toX(this.world.harbour.x), toY(this.world.harbour.z));
    }
    if (this.world && this.world.refinery && poiNear(this.world.refinery.x, this.world.refinery.z)) {
      ctx.fillStyle = '#fb923c';
      ctx.fillText('R', toX(this.world.refinery.x), toY(this.world.refinery.z));
    }
    if (this.world && Array.isArray(this.world.metroStations)) {
      ctx.fillStyle = '#a855f7';
      for (const st of this.world.metroStations) {
        if (poiNear(st.x, st.z)) ctx.fillText('M', toX(st.x), toY(st.z));
      }
    }

    if (this.world && Array.isArray(this.world.propertyMarkers)) {
      ctx.fillStyle = '#facc15';
      for (const m of this.world.propertyMarkers) {
        if (m.group && m.group.visible && poiNear(m.x, m.z)) ctx.fillText('V', toX(m.x), toY(m.z));
      }
    }

    if (this.world && Array.isArray(this.world.territories)) {
      for (const t of this.world.territories) {
        ctx.strokeStyle = t.owner === 'player' ? '#22c55e' : (t.owner === 'rival' ? '#ef4444' : '#64748b');
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(toX(t.x), toY(t.z), (t.radius / viewSpan) * w, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    if (this.world && this.world.gunStorePos && poiNear(this.world.gunStorePos.x, this.world.gunStorePos.z)) {
      ctx.fillStyle = '#f472b6';
      ctx.fillText('G', toX(this.world.gunStorePos.x), toY(this.world.gunStorePos.z));
    }
    if (this.safehouseOwned && poiNear(SAFEHOUSE.x, SAFEHOUSE.z)) {
      ctx.fillStyle = '#22c55e';
      ctx.fillText('S', toX(SAFEHOUSE.x), toY(SAFEHOUSE.z));
    }
    if (this.activeMission && this.activeMission.def && this.activeMission.def.type === 'turf_waves') {
      const zone = (typeof TERRITORIES !== 'undefined' ? TERRITORIES : []).find((t) => t.id === this.activeMission.def.territory) || this.activeMission.checkpointTarget;
      if (zone) {
        ctx.fillStyle = '#ef4444';
        ctx.fillText('W', toX(zone.x), toY(zone.z));
      }
    }

    if (this.world && Array.isArray(this.world.districts)) {
      for (const d of this.world.districts) {
        if (!poiNear(d.x, d.z)) continue;
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(d.short, toX(d.x), toY(d.z));
      }
    }

    // Bus stops (B)
    if (this.world && Array.isArray(this.world.busStops)) {
      ctx.fillStyle = '#60a5fa';
      for (const stop of this.world.busStops) {
        if (!stop) continue;
        if (!poiNear(stop.x || 0, stop.z || 0)) continue;
        const bx = toX(stop.x || 0);
        const by = toY(stop.z || 0);
        if (bx < 0 || bx > w || by < 0 || by > h) continue;
        ctx.beginPath();
        ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#090d16';
        ctx.fillText('B', bx, by + 0.5);
        ctx.fillStyle = '#60a5fa';
      }
    }

    // Pizza shops (P)
    if (this.world && Array.isArray(this.world.pizzaShops)) {
      for (let i = 0; i < this.world.pizzaShops.length; i++) {
        const ps = this.world.pizzaShops[i];
        if (!ps) continue;
        // Job entry point - keep a wider radius so players can find work.
        if (!poiNear(ps.x || 0, ps.z || 0, 320)) continue;
        const px = toX(ps.x || 0);
        const py = toY(ps.z || 0);
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#090d16';
        ctx.fillText('P', px, py + 0.5);
      }
    }

    // Traffic dots
    if (this.world && Array.isArray(this.world.trafficPool)) {
      ctx.fillStyle = '#94a3b8';
      for (let i = 0; i < this.world.trafficPool.length; i++) {
        const t = this.world.trafficPool[i];
        const pos = t && t.group && t.group.position ? t.group.position : (t && t.mesh ? t.mesh.position : null);
        if (!pos) continue;
        ctx.fillRect(toX(pos.x) - 1, toY(pos.z) - 1, 2, 2);
      }
    }

    // Active objective (pizza / continuous delivery / taxi / mission)
    let activeTarget = null;
    let ringColor = '#22d3ee';
    if (this.deliveryMode && this.deliveryMode.active && this.deliveryMode.target) {
      activeTarget = this.deliveryMode.target;
      ringColor = '#4ade80';
    } else if (this.pizzaJob && this.pizzaJob.active && this.pizzaJob.target) {
      activeTarget = this.pizzaJob.target;
      ringColor = '#fb923c';
    } else if (this.taxiMode && (this.taxiTarget || this.taxiPickupPoint)) {
      activeTarget = this.taxiTarget || this.taxiPickupPoint;
      ringColor = '#facc15';
    } else if (this.activeMission && this.activeMission.checkpointTarget) {
      activeTarget = this.activeMission.checkpointTarget;
      ringColor = '#38bdf8';
    }

    const carHeading = this.onFoot && this.player
      ? (this.player.heading || 0)
      : (this.car && typeof this.car.getHeading === 'function' ? this.car.getHeading() : 0);
    const playerX = toX(carPos.x || 0);
    const playerY = toY(carPos.z || 0);

    if (activeTarget && typeof activeTarget.x === 'number' && typeof activeTarget.z === 'number') {
      const ox = toX(activeTarget.x);
      const oy = toY(activeTarget.z);

      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(playerX, playerY);
      ctx.lineTo(ox, oy);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ox, oy, 5.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Part C: extra POIs (Step 76/85/88/90 city + my mission stunt pads)
    if (this.world && Array.isArray(this.world.extraPois)) {
      for (const e of this.world.extraPois) {
        if (!e || !poiNear(e.x || 0, e.z || 0)) continue;
        ctx.fillStyle = e.color || '#f8fafc';
        ctx.fillText(e.letter || '•', toX(e.x || 0), toY(e.z || 0));
      }
    }

    // Player arrow
    ctx.save();
    ctx.translate(playerX, playerY);
    ctx.rotate(-carHeading);
    ctx.fillStyle = '#00f5d4';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.5, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _loop(now) {
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = clamp(rawDt, 0.001, 0.05);
    if (this._reloadTimer > 0) this._reloadTimer = Math.max(0, this._reloadTimer - dt);
    if (this._recoil > 0) this._recoil = Math.max(0, this._recoil - dt * 3);   // recoil decays
    this._fpsFrames += 1;
    this._fpsTimer += Math.min(rawDt, 0.5);
    if (this._fpsTimer >= 0.5) {
      this._fps = Math.round(this._fpsFrames / this._fpsTimer);
      if (this._fps > 0 && this._fps < 22 && !this._autoQualityDone && !this._qualityManual && this.quality !== 'low') {
        this._autoQualityDone = true;
        this._setQuality('low', true);
      }
      this._fpsFrames = 0;
      this._fpsTimer = 0;
      const fpsEl = document.getElementById('hud-fps-value');
      if (fpsEl) fpsEl.textContent = String(this._fps);
    }
    this._pollGamepad();

    const input = this.state === 'play'
      ? this._readInput()
      : { forward: false, backward: false, left: false, right: false, nos: false };

    // Step 81 FREEZE: paused -> render current scene without advancing any simulation
    if (this.paused && this.state === 'play') {
      this._updateHud();
      this._updateMinimap();
      if (this.composer) { try { this.composer.render(); } catch (_e) { this.renderer.render(this.scene, this.camera); } }
      else { this.renderer.render(this.scene, this.camera); }
      requestAnimationFrame(this._loop);
      return;
    }

    if (this.state === 'play') {
      this.elapsedTime += dt;
      this.wanted = Math.max(0, (this.wanted || 0) - SURVIVAL.wantedDecay * dt);
      if (this.movieOwned) {
        this._movieTimer = (this._movieTimer || 0) + dt;
        if (this._movieTimer >= 30) {
          this._movieTimer = 0;
          const inc = 25 * (1 + (this.moviePromo || 0));
          this.coins = (this.coins || 0) + inc;
          if (typeof CityStorage.save === 'function') CityStorage.save({ coins: this.coins });
          if (typeof this._toast === 'function') this._toast(`MOVIE INCOME +$${inc}`, 1400);
          if (typeof this._updateHud === 'function') this._updateHud();
        }
      }

      const maxHp = SURVIVAL.maxHealth || 100;
      const sinceCrash = this.elapsedTime - (this._lastCrashTime || 0);
      if (sinceCrash >= (SURVIVAL.healthRegenDelay || 6)) {
        this.health = Math.min(maxHp,
          (typeof this.health === 'number' ? this.health : maxHp) + (SURVIVAL.healthRegenPerSec || 0) * dt);
      }
    }

    if (this.rideMode) {
      this._updateRide(dt, input);
    } else if (this.onFoot) {
      this._updateFoot(dt, input);
      // Gangstar-style hospital: heal when near hospital
      if (this.world && this.world.hospitalPos) {
        const hp = this.world.hospitalPos;
        const p = this.player || { x: 0, z: 0 };
        if (Math.hypot(p.x - hp.x, p.z - hp.z) < 18) {
          const maxHp = (typeof SURVIVAL !== 'undefined' && SURVIVAL.maxHealth) || 100;
          this.health = Math.min(maxHp, (this.health || 0) + 20 * dt);
        }
      }
      if (typeof this._updateEnemies === 'function') this._updateEnemies(dt);
    } else if (!this.flightMode) {
      this.car.update(dt, input);
      if (this.state === 'play') {
        this._resolveCollisions(dt);
      }
    }

    const carPos = this.car.getPosition();
    const activePos = this.onFoot && this.player
      ? { x: this.player.x, z: this.player.z, y: this.player.y || 0 }
      : carPos;
    this.world.emergencyActive = !this.onFoot && ['ambulance', 'fire_truck'].includes(String(this.currentVehicle || ''));
    this.world.emergencyPos = activePos;
    this.world.update(dt, activePos, this.wanted || 0, Boolean(this.onFoot));
    this._checkToll(dt);
    if (!this._arrestPromptOpen && Math.round(this.wanted || 0) >= 3 && this.world && Array.isArray(this.world.policePool)) {
      let nearCop = false;
      for (const cop of this.world.policePool) {
        if (!cop || !cop.mesh) continue;
        const cp = cop.mesh.position;
        if (Math.hypot(cp.x - activePos.x, cp.z - activePos.z) < 9) { nearCop = true; break; }
      }
      const slow = this.onFoot || !this.car || Math.abs(this.car.speed || 0) < 3;
      if (nearCop && slow) this._arrestTimer = (this._arrestTimer || 0) + dt;
      else this._arrestTimer = 0;
      if ((this._arrestTimer || 0) > 1.2) this._arrestPlayer();
    } else if (this._arrestPromptOpen) {
      if (this.car) this.car.speed = 0;
      this._arrestChoiceTimer = Math.max(0, (this._arrestChoiceTimer || 0) - dt);
      const secs = Math.ceil(this._arrestChoiceTimer);
      const timerEl = document.getElementById('arrest-timer');
      if (timerEl && timerEl.textContent !== `JAIL IN ${secs}s`) timerEl.textContent = `JAIL IN ${secs}s`;
      if (this._arrestChoiceTimer <= 0) this._closeArrestPrompt(false);
    }
    if (this._jailed) {
      if (this.car) this.car.speed = 0;
      this._jailTimer = Math.max(0, (this._jailTimer || 0) - dt);
      const jSecs = Math.ceil(this._jailTimer);
      const jailEl = document.getElementById('jail-timer');
      if (jailEl && jailEl.textContent !== `RELEASED IN ${jSecs}s`) jailEl.textContent = `RELEASED IN ${jSecs}s`;
      if (this._jailTimer <= 0) this._releaseFromJail();
    }

    if (this.state === 'play') {
      if (this._lastCarPos) {
        const moved = Math.hypot(carPos.x - this._lastCarPos.x, carPos.z - this._lastCarPos.z);
        if (moved > 0.01 && moved < 6) this._distanceAccum += moved;
      }
      this._lastCarPos = { x: carPos.x, z: carPos.z };
      if (this._distanceAccum >= 60) {
        const p = CityStorage.addDistance(this._distanceAccum);
        this._checkLevelUp(this.level);
        this.level = p.level;
        this._distanceAccum = 0;
      }
      if (typeof this._updateMissions === 'function') {
        this._updateMissions(dt, carPos);
      }
      if (this.pizzaJob && this.pizzaJob.active && typeof this._updatePizzaJob === 'function') {
        this._updatePizzaJob(dt, carPos);
      }
      if (this.deliveryMode && this.deliveryMode.active && typeof this._updateContinuousDelivery === 'function') {
        this._updateContinuousDelivery(dt, carPos);
      }
    }

    if (this.state === 'play' && this.taxiMode && typeof TAXI !== 'undefined') {
      const pPos = this.car.getPosition();

      if (this.taxiFareMarker) {
        this.taxiFareMarker.position.y = Math.sin((this.world ? this.world.time : 0) * 3) * 0.28;
        this.taxiFareMarker.rotation.y += dt * 0.8;
      }

      if (!this.taxiPassenger && !this.taxiPickupPoint) {
        if (typeof this._startFare === 'function') this._startFare();
      } else if (!this.taxiPassenger && this.taxiPickupPoint && !this._fareBoarding) {
        const onGround = (pPos.y || 0) < 3;
        const d = Math.hypot(pPos.x - this.taxiPickupPoint.x, pPos.z - this.taxiPickupPoint.z);
        if (onGround && d <= ((typeof TAXI !== 'undefined' && TAXI.pickupMarkerRadius) || 8)) {
          const ped = this._startJobBoarding(pPos, 'taxi');
          if (ped) {
            this._fareBoarding = true;
            if (typeof this._toast === 'function') this._toast('PASSENGER BOARDING...', 1400);
          } else {
            this._finalizeTaxiPickup(pPos);
          }
        }
      } else if (this.taxiPassenger && this.taxiTarget) {
        const dDrop = Math.hypot(pPos.x - this.taxiTarget.x, pPos.z - this.taxiTarget.z);
        if ((pPos.y || 0) < 3 && dDrop <= (TAXI.dropoffRadius || 10)) {
          const tripDist = Math.hypot(
            this.taxiTarget.x - (this.taxiPickupPos ? this.taxiPickupPos.x : pPos.x),
            this.taxiTarget.z - (this.taxiPickupPos ? this.taxiPickupPos.z : pPos.z)
          );
          const meterBonus = 1 + (this.taxiLevel || 0) * 0.15;
          const nightBonus = (this.world && typeof this.world.lightPhase === 'number' && this.world.lightPhase > 0.5) ? 1.2 : 1;
          const fare = Math.round(((TAXI.fareBase || 35) + tripDist * (TAXI.farePerMeter || 0.5)) * meterBonus * nightBonus);
          this.taxiEarnings = (this.taxiEarnings || 0) + fare;
          if (typeof this._endFare === 'function') this._endFare(fare);
          else {
            this.taxiPassenger = null;
            this.taxiTarget = null;
            if (this.world) this.world.taxiTarget = null;
          }
          this._updateHud();
        }
      }
    }

    if (this.state === 'play' && typeof FUEL !== 'undefined') {
      const maxFuel = FUEL.max || 100;
      this.fuel = typeof this.fuel === 'number' ? this.fuel : maxFuel;
      const nearStation = this.world && typeof this.world._updateFuelStation === 'function'
        ? this.world._updateFuelStation(dt, carPos)
        : false;
      if (nearStation) {
        this.fuel = clamp(this.fuel + (FUEL.refillRate || 55) * dt, 0, maxFuel);
      } else if (Math.abs((this.car && this.car.speed) || 0) > 0.5) {
        this.fuel = clamp(this.fuel - (FUEL.drainPerSec || 0.35) * dt, 0, maxFuel);
      }
    }

    const speedFactor = clamp(Math.abs(this.car.speed) / Math.max(1, CAR_CFG.maxSpeed), 0, 1);
    this.effects.update(dt, this.car, speedFactor);
    this.audio.update(dt, {
      speed: this.car.speed || 0,
      throttle: Boolean(input.forward || input.gas),
      drifting: Boolean(this.car.drifting),
      onFoot: Boolean(this.onFoot),
      moving: Boolean(this._footMoving),
      running: Boolean(this._footRunning),
      wanted: this.wanted || 0,
      type: this.currentVehicle || ''
    });

    this._updateCat(dt);
    this._updateGun(dt);   // Step 91: on-foot gun replaces pet
    this._updateJobProps(dt);
    this._updateDistrictEvents(dt);

    this._pedChatTimer = (this._pedChatTimer || 0) + dt;
    if (this._pedChatTimer > 6 && this.world && typeof this.world.showPedSpeech === 'function' && this.state === 'play') {
      this._pedChatTimer = 0;
      const p = this.onFoot && this.player ? this.player : this.car.getPosition();
      let near = null;
      let bestD = 9;
      for (const ped of (this.world.pedPool || [])) {
        if (!ped || !ped.root || ped.waiting || ped.boarding) continue;
        const d = Math.hypot(ped.root.position.x - p.x, ped.root.position.z - p.z);
        if (d < bestD) { bestD = d; near = ped; }
      }
      if (near) {
        const lines = ['NICE RIDE!', 'TAXI!', 'HELLO!', 'SLOW DOWN!', 'MEOW!'];
        this.world.showPedSpeech(near, lines[Math.floor(Math.random() * lines.length)]);
      }
    }

    this._updateCamera(dt);
    if (this.flightMode && typeof this._updateFlight === 'function') {
      this._updateFlight(dt, input);
    }
    this._followSun(activePos.x, activePos.z);
    this._updateHud();
    this._updateMinimap();
    const phaseNow = this.world && typeof this.world.lightPhase === 'number'
      ? ((this.world.lightPhase % 1) + 1) % 1 : 0;
    const dayLightNow = clamp(0.5 + 0.5 * Math.cos(phaseNow * Math.PI * 2), 0, 1);
    if (this.car && typeof this.car.setWetLook === 'function') {
      this.car.setWetLook(dayLightNow < 0.45 || Boolean(this.world && this.world.weather && (this.world.weather.raining || this.world.weather.snowing)));
      // wet-weather physics keys off ACTUAL rain, not the night-wet visual
      this.car._wetRoad = Boolean(this.world && this.world.weather && this.world.weather.raining);
      // Step 87 ice tier: snowing -> icy grip
      this.car._iceRoad = Boolean(this.world && this.world.weather && this.world.weather.snowing);
    }
    if (this.car && Array.isArray(this.car.headlightBeams)) {
      for (const beam of this.car.headlightBeams) {
        if (beam) beam.visible = dayLightNow < 0.45 && !this.onFoot;
      }
    }
    if (this._bloomPass && this.world && typeof this.world.lightPhase === 'number') {
      const phase = ((this.world.lightPhase % 1) + 1) % 1;
      const dayLight = clamp(0.5 + 0.5 * Math.cos(phase * Math.PI * 2), 0, 1);
      this._bloomPass.strength = (0.12 + 0.55 * (1 - dayLight)) * (this._qualityBloom == null ? 1 : this._qualityBloom);
    }
    if (this.composer) {
      try { this.composer.render(); }
      catch (_e) { this.renderer.render(this.scene, this.camera); }
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    requestAnimationFrame(this._loop);
  }
}

export default Game;