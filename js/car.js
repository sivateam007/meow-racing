import * as THREE from 'three';
import { CAR_CFG, SPEED_LEVELS, COLORS, VEHICLE_TYPES, clamp, lerp } from './config.js';

export const VEHICLE_SHARED = (() => {
  const tire = new THREE.CylinderGeometry(1, 1, 1, 14);
  tire.rotateZ(Math.PI * 0.5);
  const rim = new THREE.CylinderGeometry(0.62, 0.62, 1.03, 10);
  rim.rotateZ(Math.PI * 0.5);
  const lamp = new THREE.BoxGeometry(1, 1, 1);
  const mirror = new THREE.BoxGeometry(1, 1, 1);
  const grille = new THREE.BoxGeometry(1, 1, 1);
  const wedgeShape = new THREE.Shape();
  wedgeShape.moveTo(0, 0);
  wedgeShape.lineTo(1, 0);
  wedgeShape.lineTo(1, 1);
  wedgeShape.closePath();
  const wedge = new THREE.ExtrudeGeometry(wedgeShape, { depth: 1, bevelEnabled: false });
  wedge.center();

  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.85 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.22, metalness: 0.9 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.88, metalness: 0.05 });
  const headLensMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 1.25, roughness: 0.15, metalness: 0.2
  });
  const tailLensMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626, emissive: 0xef4444, emissiveIntensity: 1.15, roughness: 0.2, metalness: 0.2
  });
  return { tire, rim, lamp, mirror, grille, wedge, glassMat, chromeMat, rubberMat, headLensMat, tailLensMat };
})();

export class Car {
  constructor(scene, initialSkinId = 'meow_orange') {
    this.scene = scene;
    this.group = new THREE.Group();
    this.chassis = new THREE.Group();
    this.group.add(this.chassis);

    this.speed = 0;
    this.lateralSpeed = 0;
    this.heading = 0;
    this.drifting = false;
    this.nitro = 100;
    this.boosting = false;
    this.steerAngle = 0;
    this.wheelSpin = 0;
    this.roll = 0;
    this.pitch = 0;
    this.damage = 0;
    this.damageMul = 1;
    this.dentGroup = null;
    this.elevatedSurfaces = [];
    // Ballistic airtime: launched off a ramp crest, falls under gravity, lands on support.
    this._airborne = false;
    this._vertVel = 0;
    this._slopeVel = 0;
    this._prevGroundY = null;
    this._risingPeak = 0;
    this._wetness = 0;
    this._wetRoad = false;
    this._ice = 0;
    this._iceRoad = false;

    this.speedLevel = 1;
    this.maxSpeed = CAR_CFG.maxSpeed;
    this.accel = CAR_CFG.accel;
    this.driftMaxSpeed = CAR_CFG.driftMaxSpeed;

    this.wheels = [];
    this.frontPivots = [];
    this.rearWheelPositions = [];

    this._buildModel();
    this.setSkin(initialSkinId);
    this.scene.add(this.group);
    this.reset(0, 0, 0);
  }

  _buildModel() {
    this.bodyMat = new THREE.MeshStandardMaterial({
      color: COLORS.carBodyDefault,
      roughness: 0.28,
      metalness: 0.35
    });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: COLORS.carAccentDefault,
      roughness: 0.4,
      metalness: 0.15
    });
    this.trimMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.35,
      metalness: 0.6
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.12,
      metalness: 0.8
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.85,
      metalness: 0.1
    });

    const lowerBody = new THREE.Mesh(
      new THREE.BoxGeometry(CAR_CFG.width, CAR_CFG.height * 0.5, CAR_CFG.length),
      this.bodyMat
    );
    lowerBody.position.y = CAR_CFG.wheelRadius + CAR_CFG.height * 0.24;
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    this.chassis.add(lowerBody);

    const hoodStripe = new THREE.Mesh(
      new THREE.BoxGeometry(CAR_CFG.width * 0.28, CAR_CFG.height * 0.52, CAR_CFG.length * 0.96),
      this.accentMat
    );
    hoodStripe.position.y = CAR_CFG.wheelRadius + CAR_CFG.height * 0.25;
    this.chassis.add(hoodStripe);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(CAR_CFG.width * 0.78, CAR_CFG.height * 0.45, CAR_CFG.length * 0.48),
      glassMat
    );
    cabin.position.set(0, CAR_CFG.wheelRadius + CAR_CFG.height * 0.68, -0.15);
    cabin.castShadow = true;
    this.chassis.add(cabin);

    const earGeo = new THREE.ConeGeometry(0.26, 0.5, 4);
    [-0.45, 0.45].forEach((xOff, idx) => {
      const ear = new THREE.Mesh(earGeo, this.bodyMat);
      ear.position.set(xOff, CAR_CFG.wheelRadius + CAR_CFG.height * 1.02, 0.45);
      ear.rotation.set(0.16, Math.PI * 0.25, idx === 0 ? 0.14 : -0.14);
      ear.castShadow = true;
      this.chassis.add(ear);
    });

    const wheelGeo = new THREE.CylinderGeometry(
      CAR_CFG.wheelRadius,
      CAR_CFG.wheelRadius,
      CAR_CFG.wheelWidth,
      14
    );
    wheelGeo.rotateZ(Math.PI * 0.5);

    const rimGeo = new THREE.CylinderGeometry(
      CAR_CFG.wheelRadius * 0.56,
      CAR_CFG.wheelRadius * 0.56,
      CAR_CFG.wheelWidth + 0.02,
      8
    );
    rimGeo.rotateZ(Math.PI * 0.5);

    const wheelConfigs = [
      { x: -CAR_CFG.width * 0.52, z: -CAR_CFG.length * 0.32, front: true },
      { x: CAR_CFG.width * 0.52, z: -CAR_CFG.length * 0.32, front: true },
      { x: -CAR_CFG.width * 0.52, z: CAR_CFG.length * 0.32, front: false },
      { x: CAR_CFG.width * 0.52, z: CAR_CFG.length * 0.32, front: false }
    ];

    wheelConfigs.forEach((cfg) => {
      const pivot = new THREE.Group();
      pivot.position.set(cfg.x, CAR_CFG.wheelRadius, cfg.z);

      const tire = new THREE.Mesh(wheelGeo, tireMat);
      tire.castShadow = true;
      const rim = new THREE.Mesh(rimGeo, this.trimMat);
      tire.add(rim);

      pivot.add(tire);
      this.chassis.add(pivot);
      this.wheels.push(tire);

      if (cfg.front) {
        this.frontPivots.push(pivot);
      } else {
        this.rearWheelPositions.push(new THREE.Vector3(cfg.x, 0.15, cfg.z));
      }
    });
  }

  setSkin(skinId) {
    const found = CAR_CFG.skins.find((s) => s.id === skinId) || CAR_CFG.skins[0];
    this.skinId = found.id;
    this.bodyMat.color.setHex(found.body);
    this.accentMat.color.setHex(found.accent);
    this.trimMat.color.setHex(found.trim);
  }

setVehicleType(typeKey) {
    const spec = typeof VEHICLE_TYPES !== 'undefined' && VEHICLE_TYPES[typeKey];
    if (!spec || !this.chassis) return;

    this.vehicleType = typeKey;
    const w = spec.w || CAR_CFG.width;
    const h = spec.h || CAR_CFG.height;
    const l = spec.l || CAR_CFG.length;
    const bodyHex = (spec.colors && spec.colors[0]) || COLORS.carBodyDefault;

    while (this.chassis.children.length > 0) {
      this.chassis.remove(this.chassis.children[0]);
    }
    this.dentGroup = null;
    this.wheels = [];
    this.frontPivots = [];
    this.rearWheelPositions = [];

    this.bodyMat = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.28, metalness: 0.4 });
    this.accentMat = new THREE.MeshStandardMaterial({ color: COLORS.carAccentDefault, roughness: 0.35, metalness: 0.2 });
    const cabinMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.14, metalness: 0.78 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });

    const wheelR = typeKey === 'bike' ? 0.38 : CAR_CFG.wheelRadius;
    const lowerH = typeKey === 'bike' ? h * 0.45 : h * 0.52;
    const bodyW = typeKey === 'bike' ? Math.max(0.5, w * 0.65) : w;

const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.4 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.85 });
    const headLightMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    const tailLightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    this.brakeLightMat = tailLightMat;
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.7 });

    const isHeli = typeKey.includes('helicopter') || typeKey === 'mini_chopper';
    const isBoat = typeKey === 'boat';   // B.1: hull, no wheels
    if (typeKey.includes('bike') || typeKey.endsWith('_bike')) {
    const isScooter = /(activa|jupiter|access|ntorq)/.test(typeKey);
        const isSports = /(pulsar|r15|mt15|duke|rtr|zx10r)/.test(typeKey);
        const isCruiser = /(classic|bullet|jawa)/.test(typeKey);
        const isAdventure = /(himalayan|xpulse)/.test(typeKey);

        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.24, lowerH * 0.85, l * 0.78), this.bodyMat);
        frame.position.set(0, wheelR + lowerH * 0.45, 0);
        frame.castShadow = true;
        this.chassis.add(frame);

        if (isScooter) {
          const floorboard = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.86, 0.14, l * 0.42), trimMat);
          floorboard.position.set(0, wheelR + 0.24, -l * 0.04);
          this.chassis.add(floorboard);

          const legShield = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.88, lowerH * 0.85, 0.22), this.bodyMat);
          legShield.position.set(0, wheelR + lowerH * 0.56, -l * 0.24);
          legShield.rotation.x = -0.18;
          legShield.castShadow = true;
          this.chassis.add(legShield);

          const frontMudguard = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.36, 0.07, l * 0.2), this.bodyMat);
          frontMudguard.position.set(0, wheelR + 0.34, -l * 0.34);
          frontMudguard.rotation.x = -0.12;
          this.chassis.add(frontMudguard);

          const headPod = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), headLightMat);
          headPod.position.set(0, wheelR + lowerH * 0.92, -l * 0.36);
          this.chassis.add(headPod);
        } else if (isSports) {
          const fairing = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.94, lowerH * 0.72, l * 0.36), this.accentMat);
          fairing.position.set(0, wheelR + lowerH * 0.74, -l * 0.22);
          fairing.rotation.x = 0.28;
          fairing.castShadow = true;
          this.chassis.add(fairing);

          const sportScreen = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.62, lowerH * 0.34, 0.08), cabinMat);
          sportScreen.position.set(0, wheelR + lowerH * 1.12, -l * 0.31);
          sportScreen.rotation.x = -0.45;
          this.chassis.add(sportScreen);

          const rearSettle = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.72, 0.22, l * 0.32), this.bodyMat);
          rearSettle.position.set(0, wheelR + lowerH * 0.96, l * 0.24);
          rearSettle.rotation.x = -0.12;
          this.chassis.add(rearSettle);
        } else if (isCruiser) {
          const teardropTank = new THREE.Mesh(new THREE.SphereGeometry(bodyW * 0.48, 12, 10), this.bodyMat);
          teardropTank.scale.set(1, 0.68, 1.45);
          teardropTank.position.set(0, wheelR + lowerH * 0.9, -l * 0.12);
          teardropTank.castShadow = true;
          this.chassis.add(teardropTank);

          const twinSeat = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.88, 0.24, l * 0.42), cabinMat);
          twinSeat.position.set(0, wheelR + lowerH * 0.94, l * 0.16);
          this.chassis.add(twinSeat);

          const uprightBars = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 1.55, 0.14, 0.16), chromeMat);
          uprightBars.position.set(0, wheelR + lowerH * 1.24, -l * 0.24);
          this.chassis.add(uprightBars);
        } else if (isAdventure) {
          const advTank = new THREE.Mesh(new THREE.SphereGeometry(bodyW * 0.46, 12, 10), this.bodyMat);
          advTank.scale.set(1, 0.8, 1.3);
          advTank.position.set(0, wheelR + lowerH * 0.92, -l * 0.12);
          advTank.castShadow = true;
          this.chassis.add(advTank);

          const tallScreen = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.74, lowerH * 0.56, 0.08), cabinMat);
          tallScreen.position.set(0, wheelR + lowerH * 1.25, -l * 0.32);
          tallScreen.rotation.x = -0.28;
          this.chassis.add(tallScreen);

          const luggageRail = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.86, 0.12, l * 0.26), trimMat);
          luggageRail.position.set(0, wheelR + lowerH * 1.05, l * 0.34);
          this.chassis.add(luggageRail);

          const highFender = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.4, 0.07, l * 0.22), this.bodyMat);
          highFender.position.set(0, wheelR + lowerH * 0.58, -l * 0.34);
          this.chassis.add(highFender);

          const crashBar = new THREE.Mesh(new THREE.TorusGeometry(bodyW * 0.5, 0.035, 6, 10, Math.PI), chromeMat);
          crashBar.rotation.z = Math.PI * 0.5;
          crashBar.position.set(0, wheelR + lowerH * 0.5, -l * 0.16);
          this.chassis.add(crashBar);
        } else {
          const tank = new THREE.Mesh(new THREE.SphereGeometry(bodyW * 0.42, 12, 10), this.bodyMat);
          tank.scale.set(1, 0.72, 1.3);
          tank.position.set(0, wheelR + lowerH * 0.88, -l * 0.1);
          tank.castShadow = true;
          this.chassis.add(tank);

          const seat = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.82, 0.22, l * 0.38), cabinMat);
          seat.position.set(0, wheelR + lowerH * 0.94, l * 0.14);
          this.chassis.add(seat);
        }

        const bars = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 1.25, 0.12, 0.16), chromeMat);
        bars.position.set(0, wheelR + lowerH * 1.15, -l * 0.24);
        this.chassis.add(bars);

        const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, l * 0.48, 8), chromeMat);
        exhaust.rotation.x = Math.PI * 0.5;
        exhaust.position.set(bodyW * 0.42, wheelR + 0.16, l * 0.22);
        this.chassis.add(exhaust);

        const jacketMat = new THREE.MeshStandardMaterial({ color: isSports ? 0x111827 : 0x1e293b, roughness: 0.7 });
        const riderBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.28), jacketMat);
        riderBody.position.set(0, wheelR + lowerH + 0.32, l * 0.05);
        riderBody.rotation.x = isSports ? 0.36 : (isCruiser || isAdventure ? 0.08 : 0.18);
        riderBody.castShadow = true;
        this.chassis.add(riderBody);

        const riderHead = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), this.bodyMat);
        riderHead.position.set(0, wheelR + lowerH + 0.72, -l * 0.04);
        riderHead.castShadow = true;
        this.chassis.add(riderHead);

        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.09, 0.1), cabinMat);
        visor.position.set(0, wheelR + lowerH + 0.74, -l * 0.04 - 0.16);
        this.chassis.add(visor);

        const hLight = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.08), headLightMat);
        hLight.position.set(0, wheelR + lowerH * 0.95, -l * 0.38);
        this.chassis.add(hLight);

        const tLight = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.11, 0.08), tailLightMat);
        tLight.position.set(0, wheelR + lowerH * 0.93, l * 0.38);
        this.chassis.add(tLight);
    } else if (!isHeli) {
      const baseY = wheelR + lowerH * 0.5;
      const midBody = new THREE.Mesh(new THREE.BoxGeometry(bodyW, lowerH * 0.78, l * 0.54), this.bodyMat);
      midBody.position.set(0, baseY - lowerH * 0.08, l * 0.02);
      midBody.castShadow = true;
      midBody.receiveShadow = true;
      this.chassis.add(midBody);

      const hood = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.96, lowerH * 0.62, l * 0.26), this.bodyMat);
      hood.position.set(0, baseY - lowerH * 0.14, -l * 0.34);
      hood.rotation.x = 0.06;
      hood.castShadow = true;
      this.chassis.add(hood);

      const trunk = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.96, lowerH * 0.66, l * 0.22), this.bodyMat);
      trunk.position.set(0, baseY - lowerH * 0.12, l * 0.36);
      trunk.rotation.x = -0.05;
      trunk.castShadow = true;
      this.chassis.add(trunk);

      const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 1.02, lowerH * 0.26, 0.22), trimMat);
      frontBumper.position.set(0, wheelR + lowerH * 0.16, -l * 0.49);
      this.chassis.add(frontBumper);

      const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 1.02, lowerH * 0.26, 0.22), trimMat);
      rearBumper.position.set(0, wheelR + lowerH * 0.16, l * 0.49);
      this.chassis.add(rearBumper);

      const grille = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.56, lowerH * 0.24, 0.08), trimMat);
      grille.position.set(0, wheelR + lowerH * 0.42, -l * 0.48);
      this.chassis.add(grille);

      const cabinH = Math.max(0.38, h - lowerH * 0.45);
      const cabinL = l * 0.46;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.84, cabinH, cabinL), cabinMat);
      cabin.position.set(0, wheelR + lowerH * 0.78 + cabinH * 0.45, l * 0.04);
      cabin.castShadow = true;
      this.chassis.add(cabin);

      const windshield = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.82, cabinH * 0.72, 0.12), cabinMat);
      windshield.position.set(0, wheelR + lowerH * 0.78 + cabinH * 0.44, -l * 0.18);
      windshield.rotation.x = -0.42;
      this.chassis.add(windshield);

      for (const side of [-1, 1]) {
        const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.14), chromeMat);
        mirror.position.set(side * (bodyW * 0.52), wheelR + lowerH * 0.85, -l * 0.14);
        this.chassis.add(mirror);

        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), headLightMat);
        hl.position.set(side * (bodyW * 0.34), wheelR + lowerH * 0.52, -l * 0.48);
        this.chassis.add(hl);

        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.08), tailLightMat);
        tl.position.set(side * (bodyW * 0.34), wheelR + lowerH * 0.56, l * 0.48);
        this.chassis.add(tl);

        for (const zSign of [-1, 1]) {
          const arch = new THREE.Mesh(new THREE.BoxGeometry(0.18, wheelR * 1.45, wheelR * 2.1), trimMat);
          arch.position.set(side * (bodyW * 0.48), wheelR * 0.82, zSign * (l * 0.32));
          this.chassis.add(arch);
        }
      }
    }

if (isHeli) {
      this.rotors = [];
      this.wheels = [];
      this.frontWheels = [];
      this.rearWheels = [];

      const heliMat = new THREE.MeshStandardMaterial({ color: this.bodyColor || 0x2563eb, roughness: 0.35, metalness: 0.55 });
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.75, transparent: true, opacity: 0.65 });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.5 });
      const bladeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.6 });

      const bodyY = Math.max(1.1, wheelR + h * 0.42);
      const fuselage = new THREE.Mesh(new THREE.BoxGeometry(bodyW, h * 0.55, l * 0.52), heliMat);
      fuselage.position.set(0, bodyY, -l * 0.06);
      fuselage.castShadow = true;
      this.chassis.add(fuselage);

      const cockpit = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.88, h * 0.44, l * 0.26), glassMat);
      cockpit.position.set(0, bodyY + h * 0.04, -l * 0.34);
      cockpit.castShadow = true;
      this.chassis.add(cockpit);

      const tailBoom = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.24, h * 0.22, l * 0.52), heliMat);
      tailBoom.position.set(0, bodyY + h * 0.08, l * 0.42);
      tailBoom.castShadow = true;
      this.chassis.add(tailBoom);

      const tailBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), tailLightMat);
      tailBeacon.position.set(0, bodyY + h * 0.2, l * 0.68);
      this.chassis.add(tailBeacon);

      const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.14, h * 0.42, l * 0.14), heliMat);
      tailFin.position.set(0, bodyY + h * 0.22, l * 0.64);
      this.chassis.add(tailFin);

      for (const side of [-1, 1]) {
        const skid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, l * 0.64), darkMat);
        skid.position.set(side * (bodyW * 0.44), 0.14, -l * 0.04);
        this.chassis.add(skid);

        for (const zOff of [-l * 0.14, l * 0.2]) {
          const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, bodyY - 0.14, 0.1), darkMat);
          strut.position.set(side * (bodyW * 0.42), (bodyY + 0.14) * 0.5, zOff);
          strut.rotation.z = side * -0.12;
          this.chassis.add(strut);
        }
      }

      const mainRotorHub = new THREE.Group();
      mainRotorHub.position.set(0, bodyY + h * 0.36, -l * 0.06);
      const bladeA = new THREE.Mesh(new THREE.BoxGeometry(l * 0.88, 0.06, 0.28), bladeMat);
      const bladeB = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, l * 0.88), bladeMat);
      mainRotorHub.add(bladeA, bladeB);
      this.chassis.add(mainRotorHub);
      this.rotors.push(mainRotorHub);

      const tailRotorHub = new THREE.Group();
      tailRotorHub.position.set(bodyW * 0.18, bodyY + h * 0.24, l * 0.65);
      const tBladeA = new THREE.Mesh(new THREE.BoxGeometry(0.06, h * 0.36, 0.14), bladeMat);
      const tBladeB = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, h * 0.36), bladeMat);
      tailRotorHub.add(tBladeA, tBladeB);
      this.chassis.add(tailRotorHub);
      this.rotors.push(tailRotorHub);
    }

    const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, CAR_CFG.wheelWidth, 12);
    wheelGeo.rotateZ(Math.PI * 0.5);

    const isBike = typeKey.includes('bike') || typeKey.endsWith('_bike');
    const coords = (isHeli || isBoat)
      ? []
      : isBike
        ? [
            { x: 0, z: -l * 0.34, front: true },
            { x: 0, z: l * 0.34, front: false }
          ]
        : [
            { x: -w * 0.52, z: -l * 0.32, front: true },
            { x: w * 0.52, z: -l * 0.32, front: true },
            { x: -w * 0.52, z: l * 0.32, front: false },
            { x: w * 0.52, z: l * 0.32, front: false }
          ];

    for (const c of coords) {
      const pivot = new THREE.Group();
      pivot.position.set(c.x, wheelR, c.z);
      const wm = new THREE.Mesh(wheelGeo, tireMat);
      wm.castShadow = true;
      if (isBike) {
        const rimGeo = new THREE.CylinderGeometry(wheelR * 0.5, wheelR * 0.5, CAR_CFG.wheelWidth + 0.02, 12);
        rimGeo.rotateZ(Math.PI * 0.5);
        const rimMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, metalness: 0.7, roughness: 0.4 });
        const rim = new THREE.Mesh(rimGeo, rimMat);
        wm.add(rim);
        if (/(himalayan|xpulse)/.test(typeKey)) {
          const knobGeo = new THREE.TorusGeometry(wheelR * 0.94, 0.035, 6, 12);
          knobGeo.rotateY(Math.PI * 0.5);
          const knob = new THREE.Mesh(knobGeo, tireMat);
          wm.add(knob);
        }
      }
      pivot.add(wm);
      this.chassis.add(pivot);
      this.wheels.push(wm);
      if (c.front) this.frontPivots.push(pivot);
      else this.rearWheelPositions.push(new THREE.Vector3(c.x, 0.15, c.z));
    }

    const roofY = wheelR + h;
    if (isBike) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w * 1.05, 0.08, 0.1), this.trimMat || this.accentMat);
      bar.position.set(0, wheelR + h * 0.82, -l * 0.34);
      this.chassis.add(bar);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), this.accentMat);
      head.position.set(0, roofY + 0.18, -0.1);
      this.chassis.add(head);
    }

    if (['police', 'ambulance', 'fire_truck', 'swat_van'].includes(typeKey)) {
      const red = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const blue = new THREE.MeshBasicMaterial({ color: 0x3b82f6 });
      for (const [sx, mat] of [[-w * 0.22, red], [w * 0.22, blue]]) {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(w * 0.32, 0.22, 0.34), mat);
        lamp.position.set(sx, roofY + 0.1, -0.05);
        this.chassis.add(lamp);
      }
    }

    if (['pickup', 'tow_truck', 'box_truck', 'cement_mixer', 'dump_truck'].includes(typeKey)) {
      const cargo = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.94, h * 0.9, l * 0.48),
        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6, metalness: 0.25 })
      );
      cargo.position.set(0, wheelR + lowerH + h * 0.4, -l * 0.22);
      cargo.castShadow = true;
      this.chassis.add(cargo);
    }

    if (typeKey === 'auto_rickshaw') {
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, 0.16, l * 0.55), this.accentMat);
      canopy.position.set(0, wheelR + h * 0.9, 0.1);
      this.chassis.add(canopy);
      for (const side of [-1, 1]) {
        for (const zz of [-0.5, 0.6]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, h * 0.5, 0.08), this.accentMat);
          post.position.set(side * w * 0.46, wheelR + h * 0.65, zz);
          this.chassis.add(post);
        }
      }
    }

    if (typeKey === 'tempo_truck' || typeKey === 'delivery_van') {
      const cargo = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.98, h * 0.72, l * 0.5),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 })
      );
      cargo.position.set(0, wheelR + lowerH + h * 0.32, l * 0.12);
      this.chassis.add(cargo);
    }

    if (['coupe', 'muscle', 'supercar', 'sports', 'roadster', 'rally_car', 'drift_car', 'grand_tourer'].includes(typeKey)) {
      const spoiler = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.14, 0.5), this.accentMat);
      spoiler.position.set(0, roofY + 0.06, -l * 0.4);
      this.chassis.add(spoiler);
    }

const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.22 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.42,
      roughness: 0.1,
      metalness: 0.8
    });
    const wiperMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });
    const plateMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });

    if (Array.isArray(this.wheels)) {
      for (let wIdx = 0; wIdx < this.wheels.length; wIdx++) {
        const wheel = this.wheels[wIdx];
        if (!wheel) continue;
        const spokeCross = new THREE.Mesh(new THREE.BoxGeometry(0.06, wheelR * 1.45, wheelR * 1.45), rimMat);
        spokeCross.rotation.x = Math.PI * 0.25;
        wheel.add(spokeCross);
      }
    }

    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.04), plateMat);
    plate.position.set(0, wheelR + lowerH * 0.24, l * 0.5);
    this.chassis.add(plate);

    const exhaustTip = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.28, 8), rimMat);
    exhaustTip.rotation.x = Math.PI * 0.5;
    exhaustTip.position.set(bodyW * 0.32, wheelR + 0.14, l * 0.51);
    this.chassis.add(exhaustTip);

    if (typeKey.includes('bike')) {
      for (const side of [-1, 1]) {
        const bMirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.1), rimMat);
        bMirror.position.set(side * (bodyW * 0.62), wheelR + lowerH * 1.24, -l * 0.22);
        this.chassis.add(bMirror);
      }
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(wheelR * 0.65, wheelR * 0.65, 0.04, 12), rimMat);
      disc.rotation.z = Math.PI * 0.5;
      disc.position.set(0, wheelR, -l * 0.34);
      this.chassis.add(disc);
    } else {
      const roofStripe = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.18, 0.04, l * 0.44), stripeMat);
      roofStripe.position.set(0, wheelR + lowerH * 0.78 + Math.max(0.38, h - lowerH * 0.45) * 0.92, -l * 0.04);
      this.chassis.add(roofStripe);

      const glassTint = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.85, Math.max(0.32, h - lowerH * 0.45) * 0.68, l * 0.44), glassMat);
      glassTint.position.set(0, wheelR + lowerH * 0.78 + Math.max(0.38, h - lowerH * 0.45) * 0.45, -l * 0.04);
      this.chassis.add(glassTint);

      const wiper = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.42, 0.04, 0.05), wiperMat);
      wiper.position.set(0, wheelR + lowerH * 0.92, -l * 0.24);
      wiper.rotation.x = -0.35;
      this.chassis.add(wiper);
    }

    // Reapply saved customization after the chassis was rebuilt.
    this._part_rims = null;
    if (this.finish) this.setFinish(this.finish);
    if (this.partFlags) {
      for (const part of Object.keys(this.partFlags)) {
        if (this.partFlags[part]) this.setPart(part, true);
      }
    }

    // Night headlight beams (toggled by Game using the day/night phase).
    this.headlightBeams = [];
    if (typeof THREE !== 'undefined') {
      for (const side of [-1, 1]) {
        const beam = new THREE.Mesh(
          new THREE.ConeGeometry(1.5, 18, 12, 1, true),
          new THREE.MeshBasicMaterial({ color: 0xfef9c3, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide })
        );
        beam.rotation.x = Math.PI * 0.5;
        beam.position.set(side * w * 0.34, wheelR + lowerH * 0.6, -l * 0.5 - 7);
        beam.visible = false;
        this.chassis.add(beam);
        this.headlightBeams.push(beam);
      }
    }

    this._applyVehicleDetailUpgrade(w, h, l, wheelR);
    this._applyDamageVisual();
  }

  _applyVehicleDetailUpgrade(w = 1.9, h = 1.4, l = 4.2, wheelR = 0.36) {
    if (!this.chassis || !Array.isArray(this.chassis.children)) return;
    const tKey = String(this.typeKey || this.vehicleType || '').toLowerCase();
    const cat = String((VEHICLE_TYPES[this.typeKey] || {}).category || '').toLowerCase();
    if (cat === 'bike' || cat === 'air' || tKey.includes('bike') || tKey.includes('scooter') ||
        tKey.includes('heli') || tKey.includes('chopper')) return;

    const cap = Math.min(this.chassis.children.length + 8, 40);
    const addPart = (mesh) => {
      if (this.chassis.children.length >= cap) return false;
      this.chassis.add(mesh);
      return true;
    };
    const bodyPaint = this.bodyMat || new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.28, metalness: 0.4 });
    const baseH = Math.max(0.28, wheelR * 0.82);
    const beltY = baseH + h * 0.42;

    // Front is -Z in this game (same as Car.update forward vector).
    const hoodWedge = new THREE.Mesh(VEHICLE_SHARED.wedge, bodyPaint);
    hoodWedge.scale.set(l * 0.18, h * 0.26, w * 0.84);
    hoodWedge.rotation.y = -Math.PI * 0.5;
    hoodWedge.position.set(0, beltY + h * 0.12, -l * 0.22);
    if (!addPart(hoodWedge)) return;

    const cabinGlass = new THREE.Mesh(VEHICLE_SHARED.lamp, VEHICLE_SHARED.glassMat);
    cabinGlass.scale.set(w * 0.82, h * 0.34, l * 0.44);
    cabinGlass.position.set(0, beltY + h * 0.19, -l * 0.03);
    if (!addPart(cabinGlass)) return;

    const frontGrille = new THREE.Mesh(VEHICLE_SHARED.grille, VEHICLE_SHARED.rubberMat);
    frontGrille.scale.set(w * 0.52, h * 0.2, 0.08);
    frontGrille.position.set(0, baseH + h * 0.22, -l * 0.502);
    if (!addPart(frontGrille)) return;

    for (const side of [-1, 1]) {
      const mirrorPod = new THREE.Mesh(VEHICLE_SHARED.mirror, bodyPaint);
      mirrorPod.scale.set(0.16, 0.1, 0.14);
      mirrorPod.position.set(side * (w * 0.54), beltY + h * 0.06, -l * 0.16);
      if (!addPart(mirrorPod)) return;
    }

    const headBar = new THREE.Mesh(VEHICLE_SHARED.lamp, VEHICLE_SHARED.headLensMat);
    headBar.scale.set(w * 0.78, h * 0.11, 0.07);
    headBar.position.set(0, baseH + h * 0.27, -l * 0.504);
    if (!addPart(headBar)) return;

    const tailBar = new THREE.Mesh(VEHICLE_SHARED.lamp, VEHICLE_SHARED.tailLensMat);
    tailBar.scale.set(w * 0.8, h * 0.11, 0.07);
    tailBar.position.set(0, baseH + h * 0.29, l * 0.504);
    if (!addPart(tailBar)) return;

    const exhaust = new THREE.Mesh(VEHICLE_SHARED.tire, VEHICLE_SHARED.chromeMat);
    exhaust.scale.set(0.08, 0.08, 0.24);
    exhaust.rotation.y = Math.PI * 0.5;
    exhaust.position.set(w * 0.28, baseH * 0.68, l * 0.51);
    addPart(exhaust);
  }

  setWetLook(wet = false) {
    if (!this.bodyMat) return;
    const isWet = Boolean(wet);
    if (this._lastWetLook === isWet) return;
    this._lastWetLook = isWet;
    const fin = String(this.finish || 'gloss').toLowerCase();
    if (isWet) {
      this.bodyMat.roughness = fin === 'matte' ? 0.34 : 0.16;
      this.bodyMat.metalness = fin === 'matte' ? 0.28 : 0.55;
    } else if (fin === 'matte') {
      this.bodyMat.roughness = 0.72;
      this.bodyMat.metalness = 0.12;
    } else if (fin === 'metallic') {
      this.bodyMat.roughness = 0.2;
      this.bodyMat.metalness = 0.75;
    } else {
      this.bodyMat.roughness = 0.28;
      this.bodyMat.metalness = 0.4;
    }
    this.bodyMat.needsUpdate = true;
  }

  setBodyColor(hex) {
    if (typeof hex !== 'number') return;
    if (this.bodyMat) {
      this.bodyMat.color.setHex(hex);
      if (this.bodyMat.emissive) this.bodyMat.emissive.setHex(0x000000);
    }
    if (this.accentMat) {
      const c = new THREE.Color(hex);
      this.accentMat.color.setRGB(
        Math.min(1, c.r * 0.75 + 0.2),
        Math.min(1, c.g * 0.75 + 0.2),
        Math.min(1, c.b * 0.75 + 0.2)
      );
    }
    this.bodyColor = hex;
  }

  setFinish(finish = 'gloss') {
    if (!this.bodyMat) return;
    this.finish = finish;
    if (finish === 'matte') {
      this.bodyMat.roughness = 0.88;
      this.bodyMat.metalness = 0.05;
    } else if (finish === 'metallic') {
      this.bodyMat.roughness = 0.2;
      this.bodyMat.metalness = 0.92;
    } else {
      this.bodyMat.roughness = 0.28;
      this.bodyMat.metalness = 0.4;
    }
    this.bodyMat.needsUpdate = true;
  }

  addDamage(amount = 0) {
    if (!Number.isFinite(amount) || amount <= 0) return;
    this.damage = clamp((this.damage || 0) + amount, 0, 100);
    this._applyDamageVisual();
  }

  repairVehicle() {
    this.damage = 0;
    this._applyDamageVisual();
  }

  _applyDamageVisual() {
    const t = (this.damage || 0) / 100;
    this.damageMul = 1 - t * 0.28;
    if (this.bodyMat) {
      const base = new THREE.Color(this.bodyColor ?? COLORS.carBodyDefault);
      base.lerp(new THREE.Color(0x3f3f46), t * 0.55);
      this.bodyMat.color.copy(base);
    }
    if (!this.chassis) return;
    if (!this.dentGroup || !this.dentGroup.parent) {
      this.dentGroup = new THREE.Group();
      this.chassis.add(this.dentGroup);
    }
    while (this.dentGroup.children.length > 0) this.dentGroup.remove(this.dentGroup.children[0]);
    if (t <= 0.35) return;
    const spec = (typeof VEHICLE_TYPES !== 'undefined' && VEHICLE_TYPES[this.vehicleType || this.typeKey]) || {};
    const w = spec.w || 2;
    const l = spec.l || 4.2;
    const dentMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.9, metalness: 0.35 });
    const count = 1 + Math.floor(t * 3);
    for (let i = 0; i < count; i++) {
      const dent = new THREE.Mesh(new THREE.BoxGeometry(w * 0.28, 0.08, l * 0.18), dentMat);
      dent.position.set((i % 2 ? 1 : -1) * w * 0.36, 0.75 + i * 0.16, (i - 1) * l * 0.2);
      dent.rotation.z = i * 0.5;
      this.dentGroup.add(dent);
    }
  }

  setPart(name, on) {
    if (name === 'rims') {
      if (Array.isArray(this._part_rims)) {
        for (const rim of this._part_rims) if (rim.parent) rim.parent.remove(rim);
        this._part_rims = null;
      }
      this.partFlags = this.partFlags || {};
      this.partFlags.rims = Boolean(on);
      if (on && Array.isArray(this.wheels)) {
        const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.18 });
        this._part_rims = [];
        for (const wheel of this.wheels) {
          const rim = new THREE.Mesh(new THREE.CylinderGeometry(CAR_CFG.wheelRadius * 0.62, CAR_CFG.wheelRadius * 0.62, CAR_CFG.wheelWidth + 0.04, 12), rimMat);
          rim.rotation.z = Math.PI * 0.5;
          wheel.add(rim);
          this._part_rims.push(rim);
        }
      }
      return;
    }
    if (!this.chassis) return;
    this.partFlags = this.partFlags || {};
    this.partFlags[name] = Boolean(on);
    const key = '_part_' + name;
    if (this[key]) {
      this.chassis.remove(this[key]);
      this[key] = null;
    }
    if (!on) return;
    const typeKey = this.vehicleType || this.typeKey || 'sedan';
    const spec = (typeof VEHICLE_TYPES !== 'undefined' && VEHICLE_TYPES[typeKey]) || {};
    const l = spec.l || CAR_CFG.length || 4.2;
    const h = spec.h || CAR_CFG.height || 1.3;
    const w = spec.w || CAR_CFG.width || 2;
    const wheelR = CAR_CFG.wheelRadius || 0.42;
    const mat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.6 });
    const g = new THREE.Group();
    if (name === 'spoiler') {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(w * 1.05, 0.1, 0.42), mat);
      wing.position.set(0, wheelR + h * 0.95, l * 0.43);
      g.add(wing);
      for (const side of [-1, 1]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.08), mat);
        strut.position.set(side * w * 0.34, wheelR + h * 0.8, l * 0.43);
        g.add(strut);
      }
    } else if (name === 'bullbar') {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w * 1.12, 0.16, 0.18), mat);
      bar.position.set(0, wheelR + h * 0.3, -l * 0.52);
      g.add(bar);
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.12), mat);
        post.position.set(side * w * 0.42, wheelR + h * 0.42, -l * 0.52);
        g.add(post);
      }
    } else if (name === 'neon') {
      const glow = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.95, 0.08, l * 0.85),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.55 })
      );
      glow.position.set(0, 0.14, 0);
      g.add(glow);
    }
    this.chassis.add(g);
    this[key] = g;
  }

  setSpeedLevel(index = 1) {
    const i = clamp(Math.round(index), 0, SPEED_LEVELS.length - 1);
    const level = SPEED_LEVELS[i];
    this.speedLevel = i;
    this.maxSpeed = level.maxSpeed;
    this.accel = level.accel;
    this.driftMaxSpeed = level.driftMaxSpeed;
    if (this.speed > this.maxSpeed) this.speed = this.maxSpeed;
    return level;
  }

  reset(x = 0, z = 0, heading = 0) {
    this.speed = 0;
    this.lateralSpeed = 0;
    this.heading = heading;
    this.drifting = false;
    this.steerAngle = 0;
    this.wheelSpin = 0;
    this.roll = 0;
    this.pitch = 0;
    this.group.position.set(x, 0, z);
    this.group.rotation.set(0, heading, 0);
    this.chassis.position.set(0, 0, 0);
    this.chassis.rotation.set(0, 0, 0);
  }

  // boat/water: read world water regions
  _isWater(x, z) {
    const areas = (this.world && Array.isArray(this.world.waterAreas)) ? this.world.waterAreas : [];
    for (const a of areas) {
      if (!a) continue;
      if (Math.abs(x - (a.x || 0)) <= (a.halfW || 0) && Math.abs(z - (a.z || 0)) <= (a.halfD || 0)) return true;
    }
    return false;
  }

  _surfaceHeightAt(x, z, currentY = 0) {
    let best = -Infinity;   // allow underground (subway) layers; returns 0 when nothing found
    const surfaces = Array.isArray(this.elevatedSurfaces) ? this.elevatedSurfaces : [];
    for (const s of surfaces) {
      if (!s) continue;
      const dx = s.bx - s.ax;
      const dz = s.bz - s.az;
      const len2 = dx * dx + dz * dz;
      if (len2 < 0.001) continue;
      const t = clamp(((x - s.ax) * dx + (z - s.az) * dz) / len2, 0, 1);
      const px = s.ax + dx * t;
      const pz = s.az + dz * t;
      if (Math.hypot(x - px, z - pz) > (s.width || 14) * 0.5 + 1.5) continue;
      const y = (s.y0 || 0) + ((s.y1 || 0) - (s.y0 || 0)) * t;
      // Only snap to a layer the car is already on or approaching. This keeps
      // ground traffic under the deck instead of teleporting it up to y=9.
      if (y > 1 && Math.abs(currentY - y) > 5) continue;
      if (y > best) best = y;
    }
    // Building tops: allow parking on / landing on rooftops. Street-level
    // buildings (no minY) contribute their `height`; snap rule mirrors
    // elevatedSurfaces, and ground-level cars inside a footprint are NOT lifted
    // (|currentY - top| > 5 for any street-level car under a >=10 m building ->
    // game._resolveCollisions still pushes them out horizontally instead).
    const cols = (this.world && typeof this.world.getColliders === 'function')
      ? this.world.getColliders()
      : ((this.world && Array.isArray(this.world.colliders)) ? this.world.colliders : []);
    for (const c of cols) {
      if (!c || typeof c.minX !== 'number' || typeof c.maxX !== 'number' ||
          typeof c.minZ !== 'number' || typeof c.maxZ !== 'number') continue;
      if (typeof c.height !== 'number' || c.height <= best) continue;   // only tops above current best
      if (typeof c.minY === 'number') continue;                          // elevated spans handled above
      if (x < c.minX || x > c.maxX || z < c.minZ || z > c.maxZ) continue; // inside footprint
      const top = c.height;
      if (top > 1 && Math.abs(currentY - top) > 5) continue;             // snap rule
      if (top > best) best = top;
    }
    return best === -Infinity ? 0 : best;   // flat ground=0; underground layers keep y<0
  }

  _clampToElevated(x, z, y, heading = 0) {
    if (y <= 3 && y >= -1) return null;   // ground cars aren't edge-clamped; underground handled below
    const surfaces = Array.isArray(this.elevatedSurfaces) ? this.elevatedSurfaces : [];
    const travelX = -Math.sin(heading || 0);
    const travelZ = -Math.cos(heading || 0);
    let best = null;
    for (const s of surfaces) {
      if (!s) continue;
      const dx = s.bx - s.ax;
      const dz = s.bz - s.az;
      const len2 = dx * dx + dz * dz;
      if (len2 < 0.001) continue;
      const tRaw = ((x - s.ax) * dx + (z - s.az) * dz) / len2;
      const t = clamp(tRaw, 0, 1);
      const px = s.ax + dx * t;
      const pz = s.az + dz * t;
      const sy = (s.y0 || 0) + ((s.y1 || 0) - (s.y0 || 0)) * t;
      if (Math.abs(sy - y) > (s.closed ? 5 : 1.5)) continue;
      const crossX = x - px;
      const crossZ = z - pz;
      const cross = Math.hypot(crossX, crossZ);
      if (cross > (s.width || 14) * 0.5 + 6) continue;
      // Prefer the deck aligned with the current heading, so turning at the
      // upper junction can switch from the X deck to the Z deck.
      const align = Math.abs(s.axis === 'z' ? travelZ : travelX);
      const score = align * 10 - cross;
      if (!best || score > best.score) {
        best = { s, tRaw, t, px, pz, crossX, crossZ, cross, score };
      }
    }
    if (!best) return null;
    const { s, tRaw, px, pz, crossX, crossZ, cross } = best;
    if (s.closed && (tRaw < 0.03 || tRaw > 0.97)) {
      const ct = clamp(tRaw, 0.03, 0.97);
      return { x: s.ax + (s.bx - s.ax) * ct, z: s.az + (s.bz - s.az) * ct };
    }
    if (!s.closed && (tRaw <= 0.03 || tRaw >= 0.97)) return null;
    const limit = (s.width || 14) * 0.5 - 1.2;
    if (cross <= limit) return null;
    return { x: px + (crossX / (cross || 1)) * limit, z: pz + (crossZ / (cross || 1)) * limit };
  }

  update(dt, input = {}) {
    const safeDt = Math.min(dt, 0.05);
    const typeKeyNow = String(this.vehicleType || this.typeKey || '');
    const isBikeNow = typeKeyNow.includes('bike') || typeKeyNow.endsWith('_bike');
    const isSportBike = /(pulsar|r15|mt15|duke|rtr|zx10r|ns200|220f)/.test(typeKeyNow);
    const forward = Boolean(input.forward);
    const backward = Boolean(input.backward);
    if (this.brakeLightMat) {
      this.brakeLightMat.color.setHex(backward ? 0xff2020 : 0xef4444);
    }
    const left = Boolean(input.left);
    const right = Boolean(input.right);
    const nosKey = Boolean(input && input.nos);
    const gasKey = Boolean(input && (input.forward || input.gas));
    const curNitro = typeof this.nitro === 'number' ? this.nitro : 100;
    const canBoost = nosKey && curNitro > 0;
    this.nitro = clamp(curNitro + (canBoost ? -26 : 10) * safeDt, 0, 100);
    this.boosting = canBoost && (gasKey || Math.abs(this.speed || 0) > 1);
    const damageMul = this.damageMul || 1;
    const accelMul = (this.boosting ? (gasKey ? 2.0 : 1.5) : 1) * damageMul;
    const limitMul = this.boosting ? 1.45 : 1;

    // Wet-weather physics: real rain only (not night-wet look); smoothed; dry=unchanged.
    this._wetness = lerp(this._wetness || 0, this._wetRoad ? 1 : 0, Math.min(1, safeDt * 2));
    const wetMul = lerp(1, 0.62, this._wetness);     // reduced grip
    const brakeMul = lerp(1, 0.78, this._wetness);   // longer braking
    // Step 87 ice tier: snow -> slippier than wet; dry & wet unaffected when not icing
    this._ice = lerp(this._ice || 0, this._iceRoad ? 1 : 0, Math.min(1, safeDt * 2));
    const iceMul = lerp(1, 0.45, this._ice);         // icy grip
    const iceBrakeMul = lerp(1, 0.7, this._ice);     // icy braking
    const gripMul = Math.min(wetMul, iceMul);        // wet OR ice reduces grip
    const brakeFactor = Math.min(brakeMul, iceBrakeMul);

    let steerDir = 0;
    if (typeof input.steer === 'number' && Number.isFinite(input.steer) && Math.abs(input.steer) > 0.01) {
      steerDir = clamp(input.steer, -1, 1);
    } else if (left && !right) {
      steerDir = -1;
    } else if (right && !left) {
      steerDir = 1;
    }

    const movingForward = this.speed >= 0;
    if (forward && !backward) {
      this.speed += this.accel * accelMul * safeDt;
    } else if (backward && !forward) {
      if (this.speed > 1.5) {
        this.speed -= CAR_CFG.brakeDecel * brakeFactor * safeDt;
      } else {
        this.speed -= CAR_CFG.reverseAccel * safeDt;
      }
    } else {
      const decel = CAR_CFG.coastDecel * safeDt;
      if (this.speed > 0) this.speed = Math.max(0, this.speed - decel);
      else if (this.speed < 0) this.speed = Math.min(0, this.speed + decel);
    }

    this.drifting = false;
    const maxFwd = this.maxSpeed * limitMul * damageMul;
    this.speed = clamp(this.speed, -CAR_CFG.reverseMaxSpeed, maxFwd);

    const reverseSign = this.speed < -0.25 ? -1 : 1;
    const speedAuthority = clamp(Math.abs(this.speed) / 7, 0.15, 1);
    const steerMult = this.drifting ? CAR_CFG.driftSteerMult : (isBikeNow ? (isSportBike ? 1.22 : 1.1) : 1);
    const yawDelta = -steerDir * CAR_CFG.steerSpeed * steerMult * speedAuthority * reverseSign * safeDt;
    this.heading += yawDelta;

    const targetLatVel = this.drifting ? steerDir * Math.abs(this.speed) * 0.28 : 0;
    const grip = (this.drifting ? CAR_CFG.gripDrift : CAR_CFG.gripNormal) * gripMul;
    this.lateralSpeed = lerp(this.lateralSpeed, targetLatVel, safeDt * grip);

    const fwdX = -Math.sin(this.heading);
    const fwdZ = -Math.cos(this.heading);
    const rightX = Math.cos(this.heading);
    const rightZ = -Math.sin(this.heading);

    const moveX = (fwdX * this.speed + rightX * this.lateralSpeed) * safeDt;
    const moveZ = (fwdZ * this.speed + rightZ * this.lateralSpeed) * safeDt;

    this.group.position.x += moveX;
    this.group.position.z += moveZ;
    let groundY = this._surfaceHeightAt(this.group.position.x, this.group.position.z, this.group.position.y);
    const curY = this.group.position.y;
    const GRAVITY = 24;
    // boat on water: float at -0.3, never airborne on water
    const isBoat = String(this.vehicleType || '') === 'boat';
    const onWater = isBoat && this._isWater(this.group.position.x, this.group.position.z);
    if (onWater && this._airborne) this._airborne = false;
    if (onWater) groundY = -0.3;
    // vertical rate of support under the car + how fast it is rising
    const prevGroundY = (typeof this._prevGroundY === 'number') ? this._prevGroundY : groundY;
    const slopeVel = safeDt > 0 ? clamp((groundY - prevGroundY) / safeDt, -40, 40) : 0;
    const prevSlopeVel = this._slopeVel || 0;   // before this frame's update
    this._slopeVel = lerp(prevSlopeVel, slopeVel, Math.min(1, safeDt * 12));

    if (this._airborne) {
      // ballistic arc: no support; fall under gravity; snap onto support when reached
      this._vertVel -= GRAVITY * safeDt;
      const newY = curY + this._vertVel * safeDt;
      if (newY <= groundY) {
        this.group.position.y = groundY;
        this._airborne = false;
        this._vertVel = 0;
      } else {
        this.group.position.y = newY;
      }
    } else {
      // launch detection: support drops away at the crest of an up-slope while moving fast.
      const supported = groundY >= curY - 0.12;
      const supportGone = groundY < curY - 0.12;
      const moving = Math.abs(this.speed) > 6;
      // remember peak rising slope while supported; _surfaceHeightAt width-clamps
      // and extends ground past a ramp end, so _slopeVel alone decays too early.
      if (supported && slopeVel > 0) this._risingPeak = Math.max(this._risingPeak || 0, slopeVel);
      if (supportGone && moving && curY > 0.25 && (this._risingPeak || 0) > 1.5) {
        this._airborne = true;
        this._vertVel = clamp(this._risingPeak, 2, 14);
        this._risingPeak = 0;
      } else {
        // grounded: original smooth follow
        this.group.position.y += (groundY - curY) * Math.min(1, safeDt * 6);
        if (Math.abs(this.group.position.y - groundY) < 0.02) this.group.position.y = groundY;
      }
      if (!supported) this._risingPeak = 0;
    }
    this._prevGroundY = groundY;

    if (!this._airborne && this.group.position.y > 3) {
      const clamped = this._clampToElevated(this.group.position.x, this.group.position.z, this.group.position.y, this.heading);
      if (clamped) {
        this.group.position.x = clamped.x;
        this.group.position.z = clamped.z;
        this.lateralSpeed *= 0.3;
      }
    }
    this.group.rotation.y = this.heading;

    this.steerAngle = lerp(this.steerAngle, -steerDir * 0.48, safeDt * 12);
    this.wheelSpin -= (this.speed * safeDt) / CAR_CFG.wheelRadius;

    const targetRoll = isBikeNow
      ? clamp(-steerDir * (isSportBike ? 0.5 : 0.4) * speedAuthority, -0.5, 0.5)
      : clamp(-steerDir * CAR_CFG.rollMax * (this.drifting ? 1.35 : 0.8), -0.28, 0.28);
    const targetPitch = isBikeNow && forward && this.speed > 8
      ? -(isSportBike ? 0.22 : 0.15)
      : forward
        ? -CAR_CFG.pitchMax * 0.5
        : backward && this.speed > 1
          ? CAR_CFG.pitchMax
          : 0;

    this.roll = lerp(this.roll, targetRoll, safeDt * 10);
    this.pitch = lerp(this.pitch, targetPitch, safeDt * 9);
    this.chassis.rotation.z = this.roll;
    this.chassis.rotation.x = this.pitch;

    for (const pivot of this.frontPivots) {
      pivot.rotation.y = this.steerAngle;
    }
    for (const wheel of this.wheels) {
      wheel.rotation.x = this.wheelSpin;
    }
  }

  collide(normalX = 0, normalZ = 0, impactStrength = 1) {
    const len = Math.hypot(normalX, normalZ);
    const nx = len > 0.0001 ? normalX / len : 0;
    const nz = len > 0.0001 ? normalZ / len : 1;

    const push = clamp(impactStrength, 0.2, 2.5) * 0.45;
    this.group.position.x += nx * push;
    this.group.position.z += nz * push;

    this.speed *= 1 - CAR_CFG.bounceFactor * clamp(impactStrength, 0.25, 1.4);
    this.lateralSpeed *= 0.4;
  }

  getPosition() {
    return this.group.position;
  }

  getHeading() {
    return this.heading;
  }

  getRearWheelWorldPositions(outArray = []) {
    outArray.length = 0;
    for (const localPt of this.rearWheelPositions) {
      const worldPt = localPt.clone();
      this.chassis.localToWorld(worldPt);
      outArray.push(worldPt);
    }
    return outArray;
  }
}

export default Car;