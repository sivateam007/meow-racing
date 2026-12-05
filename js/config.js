export const COLORS = {
  skyDayTop: 0x38bdf8,
  skyDayHorizon: 0xbae6fd,
  skyNightTop: 0x070b1e,
  skyNightHorizon: 0x1e1b4b,
  fogDay: 0x93c5fd,
  fogNight: 0x0f172a,
  sunDay: 0xfffbeb,
  sunNight: 0x93c5fd,
  asphalt: 0x1e222d,
  sidewalk: 0x94a3b8,
  crosswalk: 0xf8fafc,
  laneLine: 0xfacc15,
  roadEdge: 0xe2e8f0,
  lampPole: 0x334155,
  lampGlow: 0xfef08a,
  trafficRed: 0xef4444,
  trafficYellow: 0xf59e0b,
  trafficGreen: 0x22c55e,
  carBodyDefault: 0xff9f1c,
  carAccentDefault: 0xfff8eb,
  smoke: 0xe2e8f0,
  spark: 0xffb703,
  coin: 0xffd166
};

export const WORLD_CFG = {
  blocksPerSide: 20,
  blockSize: 44,
  roadWidth: 14,
  laneOffset: 3.4,
  sidewalkWidth: 2.6,
  sidewalkHeight: 0.22,
  buildingMinHeight: 10,
  buildingMaxHeight: 42,
  skylineCount: 48,
  skylineRadiusMin: 650,
  skylineRadiusMax: 850,
  fogDensity: 0.0014,
  dayCycleDurationSec: 180,
  lightCycleDurationSec: 16,
  redLightRatio: 0.45,
  yellowLightRatio: 0.15,
  get gridSpan() {
    return this.blocksPerSide * (this.blockSize + this.roadWidth) + this.roadWidth;
  },
  get halfSpan() {
    return this.gridSpan * 0.5;
  }
};

export const CAR_CFG = {
  width: 2.0,
  height: 1.15,
  length: 4.2,
  wheelRadius: 0.42,
  wheelWidth: 0.34,
  accel: 18,
  reverseAccel: 12,
  brakeDecel: 30,
  coastDecel: 9,
  maxSpeed: 30,
  reverseMaxSpeed: 12,
  driftMaxSpeed: 27,
  steerSpeed: 2.65,
  driftSteerMult: 1.32,
  gripNormal: 10.5,
  gripDrift: 3.2,
  rollMax: 0.18,
  pitchMax: 0.06,
  collisionRadius: 2.15,
  bounceFactor: 0.42,
  cameraOffset: { x: 0, y: 5.4, z: 10.2 },
  cameraLookAhead: { x: 0, y: 1.3, z: -12 },
  cameraLerp: 8.5,
  skins: [
    { id: 'meow_orange', name: 'Tabby Gold', body: 0xff9f1c, accent: 0xfff8eb, trim: 0x1e293b },
    { id: 'cyber_cyan', name: 'Neon Whisker', body: 0x06b6d4, accent: 0xf472b6, trim: 0x0f172a },
    { id: 'sakura_rose', name: 'Sakura Paws', body: 0xf43f5e, accent: 0xfef08a, trim: 0x1e1b4b },
    { id: 'midnight_prowler', name: 'Midnight Cat', body: 0x1e293b, accent: 0x38bdf8, trim: 0x94a3b8 }
  ]
};

export const SPEED_LEVELS = [
  { label: 'ECO', maxSpeed: 18, accel: 12, driftMaxSpeed: 16 },
  { label: 'NORMAL', maxSpeed: 30, accel: 18, driftMaxSpeed: 27 },
  { label: 'SPORT', maxSpeed: 42, accel: 26, driftMaxSpeed: 38 }
];

export const TRAFFIC_CFG = {
  poolSize: 40,
  spawnMinDist: 38,
  spawnMaxDist: 135,
  recycleDist: 165,
  minVehicleGap: 11,
  stopLineBuffer: 7.5,
  turnProbability: 0.35,
  types: {
    sedan: {
      width: 1.95,
      height: 1.25,
      length: 4.1,
      speedMin: 13,
      speedMax: 21,
      colors: [0x3b82f6, 0x10b981, 0xe2e8f0, 0xf97316, 0x6366f1]
    },
    sports: {
      width: 2.0,
      height: 1.0,
      length: 4.3,
      speedMin: 21,
      speedMax: 30,
      colors: [0xef4444, 0xfacc15, 0x00f5d4, 0xec4899]
    },
    van: {
      width: 2.15,
      height: 1.75,
      length: 4.7,
      speedMin: 11,
      speedMax: 18,
      colors: [0xf8fafc, 0x38bdf8, 0xfbbf24, 0x94a3b8]
    },
    truck: {
      width: 2.35,
      height: 2.45,
      length: 6.4,
      speedMin: 9,
      speedMax: 15,
      colors: [0xdc2626, 0xd97706, 0x475569, 0x0284c7]
    },
    bus: {
      width: 2.4,
      height: 2.55,
      length: 7.2,
      speedMin: 10,
      speedMax: 16,
      colors: [0xf59e0b, 0x16a34a, 0x2563eb]
    }
  }
};

export const PED_CFG = {
  poolSize: 160,
  spawnMinDist: 14,
  spawnMaxDist: 130,
  recycleDist: 170,
  walkSpeedMin: 1.6,
  walkSpeedMax: 2.9,
  avoidRadius: 5.2,
  avoidStepDist: 1.6,
  collisionRadius: 0.75,
  sidewalkLaneCount: 2,
  slotSpacing: 2.6,
  turnProbability: 0.75,
  crossProbability: 0.4,
  shirtColors: [0x38bdf8, 0xf472b6, 0xfacc15, 0x4ade80, 0xfb923c, 0xc084fc, 0xf8fafc],
  pantsColors: [0x1e293b, 0x334155, 0x1d4ed8, 0x3f3f46]
};

export const INPUT = {
  forward: ['KeyW', 'ArrowUp'],
  backward: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  nos: ['ShiftLeft', 'KeyN'],
  flyUp: ['Space'],
  flyDown: ['KeyQ', 'ControlLeft']
};

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a, b, t) {
  return a + (b - a) * clamp(t, 0, 1);
}

export function randRange(min, max) {
  return min + Math.random() * (max - min);
}
/* === PHASE 2 ADDITIONS (Gemini) === */
export const VEHICLE_TYPES = {
  boat: { label: 'Boat', w: 2.4, h: 1.0, l: 6.5, speedMin: 8, speedMax: 18, colors: [0xe2e8f0, 0xdc2626, 0x0ea5e9] },
  sedan: {
    label: 'Sedan',
    w: 1.95,
    h: 1.25,
    l: 4.1,
    speedMin: 13,
    speedMax: 21,
    spawnWeight: 26,
    colors: [0x3b82f6, 0x10b981, 0xe2e8f0, 0xf97316, 0x6366f1]
  },
  sports: {
    label: 'Sports',
    w: 2.0,
    h: 1.0,
    l: 4.3,
    speedMin: 21,
    speedMax: 30,
    spawnWeight: 16,
    colors: [0xef4444, 0xfacc15, 0x00f5d4, 0xec4899]
  },
  van: {
    label: 'Van',
    w: 2.15,
    h: 1.75,
    l: 4.7,
    speedMin: 11,
    speedMax: 18,
    spawnWeight: 14,
    colors: [0xf8fafc, 0x38bdf8, 0xfbbf24, 0x94a3b8]
  },
  truck: {
    label: 'Truck',
    w: 2.35,
    h: 2.45,
    l: 6.4,
    speedMin: 9,
    speedMax: 15,
    spawnWeight: 10,
    colors: [0xdc2626, 0xd97706, 0x475569, 0x0284c7]
  },
  bus: {
    label: 'Bus',
    w: 2.45,
    h: 2.65,
    l: 7.4,
    speedMin: 10,
    speedMax: 16,
    spawnWeight: 10,
    colors: [0xf59e0b, 0x16a34a, 0x2563eb]
  },
  bike: {
    label: 'Bike',
    w: 0.95,
    h: 1.35,
    l: 2.2,
    speedMin: 18,
    speedMax: 29,
    spawnWeight: 12,
    colors: [0xff2a85, 0x00e5ff, 0xfacc15, 0xa855f7]
  },
  oil_tanker: {
    label: 'Oil Tanker',
    w: 2.45,
    h: 2.6,
    l: 7.2,
    speedMin: 9,
    speedMax: 14,
    spawnWeight: 8,
    colors: [0xd97706, 0xea580c, 0xf59e0b]
  },
  taxi: {
    label: 'Taxi',
    w: 1.95,
    h: 1.3,
    l: 4.15,
    speedMin: 15,
    speedMax: 24,
    spawnWeight: 14,
    colors: [0xfacc15, 0xfbbf24]
  },
  police: {
    label: 'Police',
    w: 2.0,
    h: 1.35,
    l: 4.3,
    speedMin: 22,
    speedMax: 32,
    spawnWeight: 0,
    colors: [0x0f172a, 0x1e293b]
  },
  coupe: { label: 'Coupe', w: 1.96, h: 1.12, l: 4.15, speedMin: 20, speedMax: 29, spawnWeight: 14, colors: [0xf43f5e, 0x38bdf8, 0xfacc15, 0xa855f7] },
  muscle: { label: 'Muscle', w: 2.08, h: 1.18, l: 4.55, speedMin: 22, speedMax: 32, spawnWeight: 12, colors: [0xf97316, 0x1e293b, 0xdc2626, 0xfbbf24] },
  supercar: { label: 'Supercar', w: 2.12, h: 0.94, l: 4.45, speedMin: 27, speedMax: 38, spawnWeight: 8, colors: [0x00f5d4, 0xff2a85, 0xfef08a, 0x2563eb] },
  hatchback: { label: 'Hatchback', w: 1.85, h: 1.32, l: 3.85, speedMin: 14, speedMax: 22, spawnWeight: 6, colors: [0x38bdf8, 0xf97316, 0x22c55e, 0xe2e8f0] },
  wagon: { label: 'Wagon', w: 1.98, h: 1.38, l: 4.5, speedMin: 14, speedMax: 23, spawnWeight: 6, colors: [0x64748b, 0x0ea5e9, 0xf59e0b, 0xf8fafc] },
  minivan: { label: 'Minivan', w: 2.1, h: 1.72, l: 4.85, speedMin: 12, speedMax: 19, spawnWeight: 6, colors: [0xf8fafc, 0x94a3b8, 0x3b82f6] },
  roadster: { label: 'Roadster', w: 1.94, h: 0.96, l: 4.05, speedMin: 23, speedMax: 33, spawnWeight: 6, colors: [0xef4444, 0xfacc15, 0x00f5d4, 0xf43f5e] },
  rally_car: { label: 'Rally Car', w: 2.02, h: 1.24, l: 4.25, speedMin: 22, speedMax: 32, spawnWeight: 6, colors: [0x2563eb, 0xfacc15, 0xf8fafc, 0x16a34a] },
  drift_car: { label: 'Drift Car', w: 1.98, h: 1.08, l: 4.2, speedMin: 22, speedMax: 31, spawnWeight: 6, colors: [0xff2a85, 0x00f5d4, 0xf97316] },
  limousine: { label: 'Limousine', w: 2.08, h: 1.42, l: 6.2, speedMin: 16, speedMax: 24, spawnWeight: 6, colors: [0x0f172a, 0xf8fafc, 0x475569] },
  grand_tourer: { label: 'Grand Tourer', w: 2.04, h: 1.12, l: 4.65, speedMin: 24, speedMax: 34, spawnWeight: 6, colors: [0x10b981, 0xf59e0b, 0x6366f1, 0xe2e8f0] },
  suv_luxury: { label: 'Luxury SUV', w: 2.18, h: 1.68, l: 4.95, speedMin: 18, speedMax: 26, spawnWeight: 6, colors: [0x1e293b, 0xf8fafc, 0xd97706] },
  pickup: { label: 'Pickup', w: 2.12, h: 1.62, l: 5.2, speedMin: 14, speedMax: 22, spawnWeight: 6, colors: [0xdc2626, 0x0284c7, 0xfbbf24, 0x475569] },
  tow_truck: { label: 'Tow Truck', w: 2.25, h: 2.1, l: 6.1, speedMin: 12, speedMax: 19, spawnWeight: 6, colors: [0xf59e0b, 0xea580c, 0xfacc15] },
  box_truck: { label: 'Box Truck', w: 2.38, h: 2.65, l: 6.8, speedMin: 10, speedMax: 16, spawnWeight: 6, colors: [0xf8fafc, 0x38bdf8, 0x94a3b8] },
  ambulance: { label: 'Ambulance', w: 2.22, h: 2.25, l: 5.6, speedMin: 18, speedMax: 27, spawnWeight: 6, colors: [0xf8fafc, 0xef4444, 0x38bdf8] },
  fire_truck: { label: 'Fire Truck', w: 2.45, h: 2.75, l: 7.6, speedMin: 14, speedMax: 22, spawnWeight: 6, colors: [0xdc2626, 0xef4444, 0xfacc15] },
  swat_van: { label: 'SWAT Van', w: 2.32, h: 2.15, l: 5.8, speedMin: 16, speedMax: 24, spawnWeight: 6, colors: [0x0f172a, 0x1e3a8a, 0x334155] },
  cement_mixer: { label: 'Cement Mixer', w: 2.48, h: 2.85, l: 7.3, speedMin: 9, speedMax: 14, spawnWeight: 6, colors: [0xfacc15, 0x94a3b8, 0xf97316] },
  dump_truck: { label: 'Dump Truck', w: 2.42, h: 2.55, l: 6.6, speedMin: 10, speedMax: 16, spawnWeight: 6, colors: [0xf97316, 0xd97706, 0x475569] },
  cruiser_bike: { label: 'Cruiser Bike', w: 1.02, h: 1.32, l: 2.35, speedMin: 17, speedMax: 26, spawnWeight: 6, colors: [0x0f172a, 0xd97706, 0xef4444] },
  dirt_bike: { label: 'Dirt Bike', w: 0.9, h: 1.38, l: 2.1, speedMin: 19, speedMax: 29, spawnWeight: 6, colors: [0xf97316, 0x22c55e, 0x3b82f6] },
  sport_bike: { label: 'Sport Bike', w: 0.92, h: 1.26, l: 2.18, speedMin: 24, speedMax: 35, spawnWeight: 6, colors: [0xff2a85, 0x00f5d4, 0xfacc15, 0xa855f7] },
pulsar_bike: { label: 'Pulsar Bike', w: 0.94, h: 1.28, l: 2.15, speedMin: 21, speedMax: 32, spawnWeight: 6, colors: [0x1e3a8a, 0xef4444, 0xfacc15, 0x0f172a] },
  enfield_bike: { label: 'Enfield Bike', w: 1.04, h: 1.34, l: 2.38, speedMin: 16, speedMax: 25, spawnWeight: 6, colors: [0x14532d, 0x7c2d12, 0x0f172a, 0xd97706] },
  splendor_bike: { label: 'Splendor Bike', w: 0.86, h: 1.24, l: 2.02, speedMin: 14, speedMax: 22, spawnWeight: 6, colors: [0x0f172a, 0xdc2626, 0x2563eb, 0x64748b] },
  scooter_bike: { label: 'Scooter Bike', w: 0.88, h: 1.26, l: 1.96, speedMin: 13, speedMax: 21, spawnWeight: 6, colors: [0xf8fafc, 0x38bdf8, 0xf59e0b, 0xec4899] },
  hero_bike: { label: 'Hero Bike', w: 0.88, h: 1.25, l: 2.05, speedMin: 15, speedMax: 23, spawnWeight: 6, colors: [0xdc2626, 0x0f172a, 0x0284c7, 0xe2e8f0] },
  mahindra_bike: { label: 'Mahindra Bike', w: 0.94, h: 1.28, l: 2.12, speedMin: 17, speedMax: 26, spawnWeight: 6, colors: [0xb91c1c, 0x1e293b, 0xf97316] },
  honda_bike: { label: 'Honda Bike', w: 0.92, h: 1.27, l: 2.14, speedMin: 18, speedMax: 28, spawnWeight: 6, colors: [0xef4444, 0xf8fafc, 0x2563eb, 0x1e293b] },
  tvs_bike: { label: 'TVS Bike', w: 0.92, h: 1.26, l: 2.10, speedMin: 18, speedMax: 28, spawnWeight: 6, colors: [0x22c55e, 0xfacc15, 0x0f172a, 0x38bdf8] },
  helicopter: { label: 'Helicopter', w: 2.35, h: 2.65, l: 7.4, speedMin: 18, speedMax: 34, spawnWeight: 6, colors: [0x2563eb, 0xf8fafc, 0xf59e0b] },
  army_helicopter: { label: 'Army Helicopter', w: 2.5, h: 2.8, l: 7.8, speedMin: 20, speedMax: 36, spawnWeight: 6, colors: [0x3f4d2b, 0x2f3a20, 0x4b5836] },
  mini_chopper: { label: 'Mini Chopper', w: 1.85, h: 2.15, l: 5.4, speedMin: 16, speedMax: 30, spawnWeight: 6, colors: [0xf97316, 0x38bdf8, 0xfacc15] },
hero_splendor_bike: { label: 'Hero Splendor Plus', w: 0.78, h: 1.15, l: 2.00, speedMin: 13, speedMax: 21, spawnWeight: 8, colors: [0x1e293b, 0x6d28d9, 0xa16207, 0x15803d] },
  honda_shine_bike: { label: 'Honda CB Shine', w: 0.80, h: 1.16, l: 2.04, speedMin: 14, speedMax: 22, spawnWeight: 8, colors: [0x475569, 0xdc2626, 0x0f172a, 0x64748b] },
  bajaj_platina_bike: { label: 'Bajaj Platina 110', w: 0.78, h: 1.14, l: 2.01, speedMin: 13, speedMax: 21, spawnWeight: 7, colors: [0x0f172a, 0x991b1b, 0x0284c7] },
  tvs_raider_bike: { label: 'TVS Raider 125', w: 0.81, h: 1.15, l: 2.07, speedMin: 16, speedMax: 24, spawnWeight: 7, colors: [0xeab308, 0xef4444, 0x111827, 0x2563eb] },
  pulsar_ns200_bike: { label: 'Bajaj Pulsar NS200', w: 0.84, h: 1.18, l: 2.02, speedMin: 20, speedMax: 31, spawnWeight: 6, colors: [0x111827, 0xf8fafc, 0xb91c1c, 0x52525b] },
  pulsar_220f_bike: { label: 'Bajaj Pulsar 220F', w: 0.82, h: 1.22, l: 2.04, speedMin: 20, speedMax: 31, spawnWeight: 6, colors: [0x1d4ed8, 0xdc2626, 0x991b1b, 0x0f172a] },
  apache_rtr_bike: { label: 'TVS Apache RTR 200', w: 0.83, h: 1.16, l: 2.05, speedMin: 20, speedMax: 30, spawnWeight: 6, colors: [0x090d16, 0xf1f5f9, 0x1e40af] },
  yamaha_r15_bike: { label: 'Yamaha R15 V4', w: 0.78, h: 1.18, l: 1.99, speedMin: 22, speedMax: 33, spawnWeight: 6, colors: [0x1d4ed8, 0xe11d48, 0x0f172a, 0xf8fafc] },
  yamaha_mt15_bike: { label: 'Yamaha MT-15', w: 0.82, h: 1.14, l: 2.01, speedMin: 21, speedMax: 31, spawnWeight: 6, colors: [0x06b6d4, 0xf97316, 0x2563eb, 0x1e293b] },
  ktm_duke390_bike: { label: 'KTM 390 Duke', w: 0.84, h: 1.17, l: 2.07, speedMin: 23, speedMax: 35, spawnWeight: 5, colors: [0xf97316, 0x1d4ed8, 0x3f3f46] },
  classic_350_bike: { label: 'Royal Enfield Classic 350', w: 0.86, h: 1.18, l: 2.15, speedMin: 16, speedMax: 25, spawnWeight: 7, colors: [0x18181b, 0xb91c1c, 0x166534, 0xb45309] },
  bullet_350_bike: { label: 'Royal Enfield Bullet 350', w: 0.86, h: 1.18, l: 2.16, speedMin: 16, speedMax: 24, spawnWeight: 7, colors: [0x090d16, 0xdc2626, 0x7f1d1d, 0x334155] },
  jawa_42_bike: { label: 'Jawa 42 Bobber', w: 0.85, h: 1.14, l: 2.12, speedMin: 18, speedMax: 27, spawnWeight: 5, colors: [0xc2410c, 0xe2e8f0, 0xdc2626, 0x1e293b] },
  honda_activa_bike: { label: 'Honda Activa 6G', w: 0.74, h: 1.16, l: 1.84, speedMin: 12, speedMax: 19, spawnWeight: 8, colors: [0xf8fafc, 0x1d4ed8, 0x475569, 0xdc2626] },
  tvs_jupiter_bike: { label: 'TVS Jupiter 125', w: 0.74, h: 1.17, l: 1.85, speedMin: 12, speedMax: 19, spawnWeight: 8, colors: [0x52525b, 0xf1f5f9, 0xea580c, 0x0284c7] },
  suzuki_access_bike: { label: 'Suzuki Access 125', w: 0.73, h: 1.16, l: 1.87, speedMin: 13, speedMax: 20, spawnWeight: 7, colors: [0xf8fafc, 0x881337, 0x4d7c0f, 0x1e40af] },
  tvs_ntorq_bike: { label: 'TVS Ntorq 125', w: 0.76, h: 1.17, l: 1.86, speedMin: 14, speedMax: 22, spawnWeight: 7, colors: [0xdc2626, 0x1e3a8a, 0x65a30d, 0x475569] },
  himalayan_450_bike: { label: 'RE Himalayan 450', w: 0.88, h: 1.32, l: 2.24, speedMin: 19, speedMax: 29, spawnWeight: 5, colors: [0x111827, 0xf8fafc, 0x64748b, 0x78350f] },
  hero_xpulse_bike: { label: 'Hero XPulse 200', w: 0.86, h: 1.28, l: 2.22, speedMin: 17, speedMax: 26, spawnWeight: 6, colors: [0x0284c7, 0x1e3a8a, 0xef4444, 0xf1f5f9] },
  ninja_zx10r_bike: { label: 'Kawasaki Ninja ZX-10R', w: 0.80, h: 1.16, l: 2.08, speedMin: 27, speedMax: 39, spawnWeight: 5, colors: [0x16a34a, 0x3f3f46, 0xf8fafc] },
  auto_rickshaw: { label: 'Auto Rickshaw', w: 1.7, h: 2.0, l: 2.9, speedMin: 10, speedMax: 20, spawnWeight: 8, colors: [0x16a34a, 0xfacc15, 0xdc2626] },
  tempo_truck: { label: 'Tempo', w: 1.9, h: 2.2, l: 3.8, speedMin: 12, speedMax: 24, spawnWeight: 7, colors: [0xf8fafc, 0x2563eb, 0xf97316] },
  delivery_van: { label: 'Delivery Van', w: 2.1, h: 2.3, l: 4.6, speedMin: 14, speedMax: 26, spawnWeight: 6, colors: [0xfacc15, 0x1e40af, 0xf8fafc] },
  hero_honda_bike: { label: 'Hero Honda Splendor', w: 0.84, h: 1.15, l: 2.05, speedMin: 15, speedMax: 25, spawnWeight: 7, colors: [0x1e293b, 0xb91c1c, 0x2563eb] },
  yamaha_bike: { label: 'Yamaha FZ', w: 0.82, h: 1.16, l: 2.08, speedMin: 17, speedMax: 28, spawnWeight: 6, colors: [0x0f172a, 0xdc2626, 0x38bdf8] },
};

export const SURVIVAL = {
  maxHealth: 200,
  crashDamage: 8,
  pedPenalty: 5,
  healthRegenPerSec: 1.5,
  healthRegenDelay: 6,
  wantedDecay: 0.12,
  wantedMax: 5,
  missionReward: 150,
  oilDistrictSize: 44
};

export const MISSION = {
  targetDistance: 240,
  reward: 150
};
/* === PHASE 3 ADDITIONS (Gemini) === */
// Note: In WORLD_CFG, change `blocksPerSide: 6` to `blocksPerSide: 9`.

export const TERRAIN = {
  hillCount: 14,
  mountainRingMin: 230,
  mountainRingMax: 360,
  bridgeCount: 6,
  bridgeHeight: 9,
  bridgeWidth: 14,
  rampLength: 36
};

export const PED_STYLES = ['casual', 'business', 'runner', 'skater', 'tourist'];

export const PIZZA = {
  shopCount: 3,
  pickupRadius: 12,
  deliverRadius: 12,
  orderTime: 40,
  tipPerSecond: 0.8,
  minTip: 3,
  shopPalette: [0xef4444, 0xf97316, 0xeab308]
};

// Add inside VEHICLE_TYPES:
// coupe: { label: 'Coupe', w: 1.96, h: 1.12, l: 4.15, speedMin: 20, speedMax: 29, spawnWeight: 14, colors: [0xf43f5e, 0x38bdf8, 0xfacc15, 0xa855f7] },
// muscle: { label: 'Muscle', w: 2.08, h: 1.18, l: 4.55, speedMin: 22, speedMax: 32, spawnWeight: 12, colors: [0xf97316, 0x1e293b, 0xdc2626, 0xfbbf24] },
// supercar: { label: 'Supercar', w: 2.12, h: 0.94, l: 4.45, speedMin: 27, speedMax: 38, spawnWeight: 8, colors: [0x00f5d4, 0xff2a85, 0xfef08a, 0x2563eb] },
/* === PHASE 4 ADDITIONS (Gemini) === */
export const FUEL = {
  max: 100,
  drainPerSec: 0.35,
  refillRate: 55,
  stationRadius: 11,
  startAmount: 100
};

export const DISTRICTS = {
  downtown: 'downtown',
  suburbs: 'suburbs',
  beach: 'beach',
  desert: 'desert',
  airport: 'airport',
  industrial: 'industrial'
};
/* === PHASE 5 ADDITIONS (Gemini) === */
export const TRAIN = {
  carCount: 4,
  carLength: 9,
  speed: 18,
  stationRadius: 16,
  fare: 60
};

export const TAXI = {
  fareBase: 35,
  farePerMeter: 0.5,
  pickupRadius: 8,
  dropoffRadius: 10,
  pickupMarkerRadius: 8,
  fareSpawnMin: 30,
  fareSpawnMax: 70
};

export const SHOP = {
  prices: {
    bike: 400,
    coupe: 900,
    muscle: 1400,
    supercar: 2200,
    bus: 1800
  },
  stock: ['bike','coupe','muscle','supercar','bus','hatchback','wagon','minivan','roadster','rally_car','drift_car','limousine','grand_tourer','suv_luxury','pickup','tow_truck','box_truck','ambulance','fire_truck','swat_van','cement_mixer','dump_truck','cruiser_bike','dirt_bike','sport_bike', '', 'hero_splendor_bike','honda_shine_bike','bajaj_platina_bike','tvs_raider_bike','pulsar_ns200_bike','pulsar_220f_bike','apache_rtr_bike','yamaha_r15_bike','yamaha_mt15_bike','ktm_duke390_bike','classic_350_bike','bullet_350_bike','jawa_42_bike','honda_activa_bike','tvs_jupiter_bike','suzuki_access_bike','tvs_ntorq_bike','himalayan_450_bike','hero_xpulse_bike','ninja_zx10r_bike']
};

export const MISSION_LIST = [
  { id: 'm1_first_cruise', name: 'Avenue Warmup', type: 'cruise', minLevel: 1, reward: 120, xp: 50, target: 300, description: 'Drive 300m across city streets.' },
  { id: 'm2_first_fare', name: 'Corner Pickup', type: 'taxi', minLevel: 1, reward: 150, xp: 65, fareCount: 1, description: 'Complete 1 taxi fare.' },
  { id: 'm3_parcel_drop', name: 'Express Drop', type: 'delivery', minLevel: 2, reward: 180, xp: 80, timeLimit: 75, description: 'Reach the delivery marker in time.' },
  { id: 'm4_clean_run', name: 'Smooth Operator', type: 'survive', minLevel: 2, reward: 200, xp: 90, timeLimit: 45, description: 'Drive for 45s without crashing.' },
  { id: 'm5_boulevard_sprint', name: 'Grid Dash', type: 'sprint', minLevel: 3, reward: 260, xp: 120, checkpointCount: 3, timeLimit: 85, description: 'Hit 3 street checkpoints.' },
  { id: 'm6_city_tour', name: 'District Hopper', type: 'cruise', minLevel: 4, reward: 320, xp: 150, target: 900, description: 'Drive 900m across districts.' },
  { id: 'm7_night_cab', name: 'Shift Hustle', type: 'taxi', minLevel: 5, reward: 380, xp: 180, fareCount: 3, description: 'Complete 3 taxi fares.' },
  { id: 'm8_rush_courier', name: 'Cross-Town Rush', type: 'delivery', minLevel: 6, reward: 450, xp: 220, timeLimit: 65, description: 'Reach the cross-town delivery marker.' },
  { id: 'm9_cool_head', name: 'Unscathed Run', type: 'survive', minLevel: 7, reward: 550, xp: 270, timeLimit: 70, description: 'Survive 70s with zero crashes.' },
  { id: 'm10_apex_circuit', name: 'Apex Sprint', type: 'sprint', minLevel: 8, reward: 650, xp: 340, checkpointCount: 3, timeLimit: 75, description: 'Clear 3 high-speed checkpoints.' },
  { id: 'r1_street_duel', name: 'Street Duel', type: 'race', minLevel: 2, reward: 260, xp: 110, checkpointCount: 3, rivals: 2, timeLimit: 90, description: 'Beat 2 rivals to 3 checkpoints.' },
  { id: 'r2_night_racers', name: 'Night Racers', type: 'race', minLevel: 5, reward: 520, xp: 250, checkpointCount: 4, rivals: 3, timeLimit: 110, description: 'Outrun 3 rivals through 4 checkpoints.' },
  { id: 'r3_king_of_roads', name: 'King of the Roads', type: 'race', minLevel: 9, reward: 1100, xp: 560, checkpointCount: 5, rivals: 4, timeLimit: 140, description: 'Win a 5-checkpoint race against 4 rivals.' },
  { id: 'r4_coastal_dash', name: 'Coastal Dash', type: 'race', minLevel: 4, reward: 420, xp: 200, checkpointCount: 4, rivals: 3, timeLimit: 100, description: 'Four checkpoints, three rivals, no mercy.' },
  { id: 'r5_final_lap', name: 'Final Lap', type: 'race', minLevel: 10, reward: 1500, xp: 800, checkpointCount: 6, rivals: 5, timeLimit: 165, description: 'The ultimate six-checkpoint street race.' },
  { id: 'h1_first_score', name: 'First Score', type: 'heist', minLevel: 3, reward: 450, xp: 220, timeLimit: 110, wanted: 1, description: 'Collect the package, then lose the heat.' },
  { id: 'h2_bank_run', name: 'Bank Run', type: 'heist', minLevel: 6, reward: 900, xp: 440, timeLimit: 130, wanted: 2, description: 'Grab the cash and escape the district.' },
  { id: 'h3_big_score', name: 'The Big Score', type: 'heist', minLevel: 9, reward: 1800, xp: 900, timeLimit: 160, wanted: 3, description: 'City-wide heist chain finale.' },
  { id: 'b1_first_bounty', name: 'First Bounty', type: 'bounty', minLevel: 4, reward: 500, xp: 240, hits: 4, wanted: 3, description: 'Ram the marked target 4 times while police close in.' },
  { id: 'b2_convoy_hunter', name: 'Convoy Hunter', type: 'bounty', minLevel: 7, reward: 950, xp: 480, hits: 6, wanted: 4, description: 'Take down a heavy target under police pursuit.' },
  { id: 'b3_city_most_wanted', name: 'City Most Wanted', type: 'bounty', minLevel: 10, reward: 1800, xp: 900, hits: 8, wanted: 5, description: 'The final bounty - maximum heat.' },
  { id: 'c1_police_chase', name: 'Police Chase', type: 'pursuit', minLevel: 3, reward: 420, xp: 200, timeLimit: 60, wanted: 3, description: 'Survive 60 seconds with full police pursuit.' },
  { id: 'c2_high_speed_escape', name: 'High Speed Escape', type: 'pursuit', minLevel: 6, reward: 850, xp: 420, timeLimit: 85, wanted: 4, description: 'Evade the cops for 85 seconds.' },
  { id: 'c3_city_siege', name: 'City Siege', type: 'pursuit', minLevel: 9, reward: 1600, xp: 820, timeLimit: 110, wanted: 5, description: 'Outlast maximum wanted level for 110 seconds.' },
  { id: 'd1_daily_cruise', name: 'Cruise Bonus', type: 'cruise', daily: true, minLevel: 1, reward: 180, xp: 80, target: 400, description: 'DAILY: drive 400m for bonus coins.' },
  { id: 'd2_daily_fare', name: 'Fare Bonus', type: 'taxi', daily: true, minLevel: 1, reward: 220, xp: 90, fareCount: 1, description: 'DAILY: complete one taxi fare for bonus coins.' },
  { id: 'd3_daily_drop', name: 'Drop Bonus', type: 'delivery', daily: true, minLevel: 2, reward: 260, xp: 110, timeLimit: 80, description: 'DAILY: finish a delivery for bonus coins.' },
  { id: 'm11_master_cabby', name: 'Meow Cab Pro', type: 'taxi', minLevel: 9, reward: 780, xp: 420, fareCount: 5, description: 'Complete 5 taxi fares.' },
  { id: 'm12_city_legend', name: 'Open City Legend', type: 'cruise', minLevel: 10, reward: 900, xp: 500, target: 2000, description: 'Drive 2000m like a city legend.' },
  { id: 'pz1_first_slice', name: 'First Slice', type: 'pizza', minLevel: 1, reward: 120, xp: 60, orders: 1, orderTime: 50, description: 'Pick up 1 pizza and deliver it hot.' },
  { id: 'pz2_rush_hour', name: 'Rush Hour Run', type: 'pizza', minLevel: 3, reward: 320, xp: 150, orders: 3, orderTime: 42, description: 'Deliver 3 pizzas in one run.' },
  { id: 'pz3_pizza_legend', name: 'Pizza Legend', type: 'pizza', minLevel: 6, reward: 650, xp: 320, orders: 5, orderTime: 36, description: 'Deliver 5 pizzas before the city goes cold.' },
  { id: 'f1_air_delivery', name: 'Sky Drop', type: 'flight', flightTask: 'delivery', minLevel: 2, reward: 400, xp: 180, timeLimit: 95, description: 'Pick up at airport and drop at marker.' },
  { id: 'f2_aerial_checkpoints', name: 'Rotor Rings', type: 'flight', flightTask: 'checkpoints', checkpointCount: 4, minLevel: 4, reward: 700, xp: 320, timeLimit: 110, description: 'Fly through 4 aerial rings.' },
  { id: 'f3_skyline_run', name: 'Skyline Patrol', type: 'flight', flightTask: 'checkpoints', checkpointCount: 6, minLevel: 7, reward: 1200, xp: 600, timeLimit: 130, description: 'Fly through 6 high-altitude rings.' },
  { id: 'w1_street_clear', name: 'Street Clear', type: 'combat', target: 5, minLevel: 3, reward: 400, xp: 180, description: 'Defeat 5 hostile street targets.' },
  { id: 'w2_gun_run', name: 'Gun Run', type: 'combat', target: 10, minLevel: 5, reward: 800, xp: 360, description: 'Defeat 10 hostile targets across the city.' },
  { id: 'w3_city_war', name: 'City War', type: 'combat', target: 20, minLevel: 8, reward: 1600, xp: 700, description: 'Defeat 20 hostile targets in high-heat zones.' },
  { id: 'e1_first_response', name: 'First Response', type: 'ambulance', minLevel: 2, reward: 280, xp: 130, timeLimit: 100, work: 4, description: 'Reach the patient and stabilise them on scene.' },
  { id: 'e2_city_rescue', name: 'City Rescue', type: 'ambulance', minLevel: 6, reward: 620, xp: 300, timeLimit: 130, work: 6, description: 'A bigger emergency - reach and treat the patient.' },
  { id: 'e3_fire_call', name: 'Fire Call', type: 'fire', minLevel: 3, reward: 340, xp: 160, timeLimit: 110, work: 6, description: 'Drive the fire truck to the blaze and extinguish it.' },
  { id: 'e4_blaze_control', name: 'Blaze Control', type: 'fire', minLevel: 8, reward: 780, xp: 380, timeLimit: 150, work: 9, description: 'Hold position at a major fire until it is out.' },
  { id: 'v1_flyover_run', name: 'Flyover Run', type: 'flyover', minLevel: 3, reward: 360, xp: 170, timeLimit: 90, description: 'Climb the ramp, cross the upper deck and descend safely.' },
  { id: 'v2_sky_circuit', name: 'Sky Circuit', type: 'flyover', minLevel: 7, reward: 760, xp: 380, timeLimit: 120, description: 'Complete a full elevated circuit against the clock.' },
  { id: 't1_rooftop_sprint', name: 'Rooftop Sprint', type: 'rooftop', minLevel: 4, reward: 420, xp: 200, timeLimit: 95, checkpointCount: 3, description: 'Race across the upper deck checkpoints.' },
  { id: 't2_skyline_duel', name: 'Skyline Duel', type: 'rooftop', minLevel: 8, reward: 900, xp: 460, timeLimit: 120, checkpointCount: 4, description: 'High-altitude checkpoint duel above the city.' },
  { id: 'ft1_flyover_fare', name: 'Flyover Fare', type: 'flyover_taxi', minLevel: 4, reward: 380, xp: 180, timeLimit: 100, description: 'Pick up at the west ramp and drop at the east ramp.' },
  { id: 'ft2_sky_cab', name: 'Sky Cab', type: 'flyover_taxi', minLevel: 8, reward: 820, xp: 400, timeLimit: 120, description: 'Premium elevated fare across the whole flyover.' },
  { id: 'bd1_deck_breakdown', name: 'Deck Breakdown', type: 'breakdown', minLevel: 4, reward: 320, xp: 150, timeLimit: 90, work: 5, description: 'Reach the stalled car on the flyover and clear it.' },
  { id: 'bd2_traffic_clear', name: 'Traffic Clear', type: 'breakdown', minLevel: 7, reward: 680, xp: 330, timeLimit: 110, work: 7, description: 'Clear a major upper-deck obstruction.' },
  { id: 'dr1_sky_delivery', name: 'Sky Delivery', type: 'drone', minLevel: 5, reward: 400, xp: 190, timeLimit: 90, description: 'Launch a drone from the Sky Metro and deliver the package.' },
  { id: 'dr2_air_express', name: 'Air Express', type: 'drone', minLevel: 9, reward: 850, xp: 420, timeLimit: 110, description: 'Express drone delivery across the city.' },
  { id: 'hc1_first_heist', name: 'The Setup', type: 'heist_chain', minLevel: 5, reward: 900, xp: 420, timeLimit: 180, stages: 4, description: 'Plan, break in, escape and launder the score.' },
  { id: 'hc2_big_job', name: 'The Big Job', type: 'heist_chain', minLevel: 9, reward: 2200, xp: 1000, timeLimit: 220, stages: 4, description: 'A city-wide heist chain with maximum heat.' },
  { id: 'tf1_downtown_turf', name: 'Downtown Turf', type: 'turf', territory: 'downtown', minLevel: 3, reward: 320, xp: 150, target: 4, description: 'Clear 4 rivals from Downtown and claim it.' },
  { id: 'tf2_harbour_turf', name: 'Harbour Turf', type: 'turf', territory: 'harbour', minLevel: 5, reward: 480, xp: 230, target: 5, description: 'Take the Harbour docks from the rival crew.' },
  { id: 'tf3_industrial_turf', name: 'Industrial Turf', type: 'turf', territory: 'industrial', minLevel: 8, reward: 760, xp: 380, target: 6, description: 'Claim the industrial yards in a turf war.' },
  { id: 'rg1_target_range', name: 'Ammu-Nation Range', type: 'range_challenge', minLevel: 2, reward: 900, xp: 350, timeLimit: 60, description: 'Hit moving targets: Bronze 800, Silver 1500, Gold 2400.' },
  { id: 'tw1_turf_defense', name: 'Turf Defense', type: 'turf_waves', minLevel: 5, reward: 1100, xp: 480, timeLimit: 135, territory: 'downtown', waves: 3, description: 'Defend your turf through 3 enemy waves.' },
  { id: 'tw2_harbour_defense', name: 'Harbour Defense', type: 'turf_waves', minLevel: 9, reward: 1800, xp: 760, timeLimit: 150, territory: 'harbour', waves: 3, description: 'Hold the harbour against a full crew assault.' },
  // Step 77: four new missions
  { id: 's77_stunt_jumps', name: 'Stunt Jumps', type: 'stunt', minLevel: 3, reward: 500, xp: 240, timeLimit: 120, target: 3, description: 'Launch off the stunt ramps and land the jumps - 3 clean stunts.' },
  { id: 's77_vigilante', name: 'Vigilante', type: 'vigilante', minLevel: 4, reward: 550, xp: 260, target: 6, description: 'Clear 6 hostile street targets and keep the city safe.' },
  { id: 's77_bus_route', name: 'Bus Route', type: 'bus', minLevel: 2, reward: 450, xp: 200, timeLimit: 150, target: 4, description: 'Drive the bus through 4 scheduled stops.' },
  { id: 's77_cat_rescue', name: 'Cat Rescue', type: 'cat_rescue', minLevel: 1, reward: 400, xp: 180, timeLimit: 120, target: 3, description: 'Find and rescue 3 stranded stray cats around the city.' },
  // Step 92: on-foot combat pack (gun + shooting; type 'combat' auto-updates via _killEnemy)
  { id: 's92_street_clear', name: 'Street Clear II', type: 'combat', minLevel: 2, reward: 420, xp: 190, target: 5, description: 'On foot, clear 5 hostile street targets with a gun.' },
  { id: 's92_alley_sweep', name: 'Alley Sweep', type: 'combat', minLevel: 3, reward: 520, xp: 240, target: 8, description: 'Clear 8 hostiles from the alleys.' },
  { id: 's92_turf_defense', name: 'Turf Defense', type: 'combat', minLevel: 4, reward: 600, xp: 280, target: 10, description: 'Hold the block - clear 10 attackers.' },
  { id: 's92_gun_run', name: 'Gun Run II', type: 'combat', minLevel: 5, reward: 750, xp: 350, target: 12, description: 'Take down 12 across the city on foot.' },
  { id: 's92_vigilante_ii', name: 'Vigilante II', type: 'vigilante', minLevel: 6, reward: 800, xp: 380, target: 10, description: 'Clear 10 hostile targets on foot, keep the city safe.' },
  { id: 's92_city_sweep', name: 'City Sweep', type: 'combat', minLevel: 8, reward: 1100, xp: 520, target: 15, description: 'Sweep 15 hostiles in high-heat zones.' },
  // Step 95: GTA-style shooting pack (person + vehicle + more)
  { id: 's95_shoot_vehicle', name: 'Vehicle Revenge', type: 'shoot_vehicle', minLevel: 3, reward: 500, xp: 240, timeLimit: 90, description: 'Shoot the marked vehicle to destroy it.' },
  { id: 's95_drive_by', name: 'Drive-By Shootout', type: 'combat', minLevel: 4, reward: 550, xp: 260, target: 8, description: 'On foot, clear 8 hostiles in a drive-by zone.' },
  { id: 's95_rampage', name: 'Rampage', type: 'combat', minLevel: 5, reward: 700, xp: 340, target: 12, description: 'Rampage - take down 12 hostiles.' },
  { id: 's95_assassinate', name: 'Assassinate', type: 'combat', minLevel: 4, reward: 600, xp: 300, target: 1, description: 'Eliminate the marked hostile target.' },
  { id: 's95_shootout', name: 'Shootout', type: 'vigilante', minLevel: 6, reward: 800, xp: 380, target: 10, description: 'Hold your ground - clear 10 attackers.' },
  // Story missions (Gangstar-style acts; `story`+`act`; act-gated by _isStoryUnlocked; reuse safe types)
  { id: 's_story_1', name: 'Welcome to Meow City', type: 'cruise', story: true, act: 1, minLevel: 1, reward: 100, xp: 60, target: 150, description: 'Escape with your cousin; find T-DILLER. First cruise.' },
  { id: 's_story_2', name: 'Earn Your Stripes', type: 'delivery', story: true, act: 2, minLevel: 1, reward: 150, xp: 80, target: 1, description: 'LOS MATADORES recruit you. First parcel across town.' },
  { id: 's_story_3', name: 'Rival Gangs', type: 'combat', story: true, act: 3, minLevel: 2, reward: 200, xp: 110, target: 5, description: 'LOS LOCOS MUERTOS push in. Clear hostiles; reclaim turf.' },
  { id: 's_story_4', name: 'Big Job', type: 'heist', story: true, act: 4, minLevel: 3, reward: 300, xp: 160, target: 1, description: 'Pull a heist; hijack a getaway; lose the heat.' },
  { id: 's_story_5', name: 'Betrayal', type: 'shoot_vehicle', story: true, act: 5, minLevel: 4, reward: 400, xp: 200, target: 1, description: 'A rat in your gang; T-DILLER down. Exterminate the rat.' },
  { id: 's_story_6', name: 'Cousin Killed', type: 'cat_rescue', story: true, act: 6, minLevel: 5, reward: 500, xp: 240, target: 1, description: 'COUSIN TIA is hit. The order came from downtown.' },
  { id: 's_story_7', name: 'Revenge', type: 'vigilante', story: true, act: 7, minLevel: 6, reward: 600, xp: 300, target: 8, description: 'JOHNNY THE BOSS ordered it + wants you gone. Clear the streets.' },
  { id: 's_story_8', name: 'The Final Showdown', type: 'combat', story: true, act: 8, minLevel: 8, reward: 1000, xp: 500, target: 10, description: 'Storm the boss tower; kill JOHNNY THE BOSS. King of Meow City.' },
  // Phase 3.1 beach pack (reuse safe types; my Step-76 beach)
  { id: 's_beach_1', name: 'Beach Rescue', type: 'cat_rescue', minLevel: 1, reward: 300, xp: 150, timeLimit: 120, target: 2, description: 'Rescue 2 strays stranded on the beach.' },
  { id: 's_beach_2', name: 'Beach Takeover', type: 'combat', minLevel: 3, reward: 450, xp: 220, target: 6, description: 'Rival thugs want the beach. Clear them.' },
  { id: 's_beach_3', name: 'Beach Race', type: 'race', minLevel: 2, reward: 500, xp: 240, checkpointCount: 3, rivals: 2, timeLimit: 90, description: 'Beach-top checkpoint race.' },
  { id: 's_beach_4', name: 'Beach Smuggle', type: 'delivery', minLevel: 4, reward: 400, xp: 200, timeLimit: 80, description: 'Smuggle a package across the sand.' },
  // Phase 3.2-B.2 boat missions (outside-city coast; reuse safe types; NOT a water-physics rework)
  { id: 's_boat_1', name: 'Beach Boyz', type: 'race', minLevel: 2, reward: 500, xp: 240, checkpointCount: 3, rivals: 2, timeLimit: 90, description: 'Beach race against rival trio - keep the beach.' },
  { id: 's_boat_2', name: 'Clear The Docks', type: 'combat', minLevel: 3, reward: 450, xp: 220, target: 6, description: 'Rival gang in the harbor. Clear the docks.' },
  { id: 's_boat_3', name: 'Off The Boat', type: 'shoot_vehicle', minLevel: 4, reward: 550, xp: 260, target: 1, description: 'Shoot the marked boat/target.' },
  { id: 's_boat_4', name: 'Smuggle Run', type: 'delivery', minLevel: 4, reward: 450, xp: 220, timeLimit: 80, description: 'Boat/beach smuggle to the pier.' },
  // Gemini Phase 2: jar-derived harbor/boat beats (real schema, safe types)
  { id: 's_g2_crane', name: 'CLEAR THE CRANE', type: 'combat', minLevel: 3, reward: 600, xp: 280, target: 6, act: 5, description: 'Eliminate rival shooters around the harbor crane.' },
  { id: 's_g2_prisoner', name: 'FIND THE PRISONER ON THE BOAT', type: 'cat_rescue', minLevel: 4, reward: 700, xp: 320, target: 1, timeLimit: 110, act: 5, description: 'Reach the offshore boat and rescue the prisoner.' },
  { id: 's_g2_harbor_smuggle', name: 'HARBOR SMUGGLE', type: 'delivery', minLevel: 4, reward: 650, xp: 300, timeLimit: 90, act: 4, description: 'Move contraband along the coast and harbor docks before time runs out.' },
  { id: 's_g2_blow_docks', name: 'BLOW THE DOCKS', type: 'shoot_vehicle', minLevel: 5, reward: 950, xp: 420, target: 1, timeLimit: 90, act: 5, description: 'Blast the marked dockside target before rivals regroup.' },
  // Stealth / infiltration pack (guard vision cones, jar-style)
  { id: 's_stealth_1', name: 'INFILTRATION', type: 'stealth', minLevel: 3, reward: 600, xp: 280, target: 4, timeLimit: 150, description: 'Sneak past the guards and take them out unseen.' },
  { id: 's_stealth_2', name: 'QUIET NIGHT', type: 'stealth', minLevel: 6, reward: 950, xp: 430, target: 6, timeLimit: 180, description: 'Clear 6 patrolling guards without being spotted.' },
  // Paparazzi / press pack (photo targets, jar-style SNAP HAPPY / THE PRESS)
  { id: 's_photo_1', name: 'SNAP HAPPY', type: 'photo', minLevel: 2, reward: 350, xp: 160, target: 3, timeLimit: 120, description: 'Photograph 3 celebrities around the city.' },
  { id: 's_photo_2', name: 'THE PRESS', type: 'photo', minLevel: 5, reward: 700, xp: 320, target: 4, timeLimit: 140, description: 'Get the money shot: photograph 4 VIPs.' },
  // Gangstar 2: Kings of L.A. story-flavoured pack (jar-derived titles/beats; reuse safe types)
  { id: 's_story_g2_phone', name: 'FIND A PHONE BOOTH', type: 'delivery', act: 1, minLevel: 1, reward: 250, xp: 120, target: 1, timeLimit: 90, description: 'Find a phone booth and call L.C. to start the Meow City story.' },
  { id: 's_story_g2_beach', name: 'GET LITTLE T. AT THE BEACH', type: 'cat_rescue', act: 1, minLevel: 1, reward: 400, xp: 180, target: 1, timeLimit: 120, description: 'Little T. is blocked at the beach by Los Locos Muertos. Bring him back.' },
  { id: 's_story_g2_wheels', name: "GET EL TORO'S WHEELS", type: 'shoot_vehicle', act: 2, minLevel: 2, reward: 650, xp: 280, target: 1, timeLimit: 90, description: 'Take El Toro\'s ride and teach the rival crew a lesson.' },
  { id: 's_story_g2_bank', name: 'ROB THE BANK', type: 'heist', act: 3, minLevel: 3, reward: 1100, xp: 480, target: 1, description: 'Digger job: rob the bank, grab the money bags and escape the heist.' },
  { id: 's_story_g2_avenge', name: 'AVENGE JUAN', type: 'combat', act: 4, minLevel: 4, reward: 1500, xp: 620, target: 8, description: 'Juan is gone. Finish all the thugs responsible.' },
  { id: 's_story_g2_hospital', name: 'DRIVE TO THE SECRET HOSPITAL', type: 'delivery', act: 4, minLevel: 4, reward: 1700, xp: 700, target: 1, timeLimit: 110, description: 'Drive to the secret hospital on the edge of the city before it is too late.' },
  { id: 's_story_g2_docks', name: 'GANG WAR IN THE HARBOR', type: 'vigilante', act: 5, minLevel: 5, reward: 2200, xp: 900, target: 10, description: 'Clear the docks and take the harbor back from the rival gang.' },
  { id: 's_story_g2_boat', name: 'BLOW UP DA BOAT', type: 'shoot_vehicle', act: 5, minLevel: 5, reward: 2500, xp: 1000, target: 1, timeLimit: 90, description: 'Take out the marked boat out on the water and finish the harbor war.' },
  // Gemini Phase 5: Jar mission levels LV1-LV10 (24 missions; safe types)
  { id: 's_g2_lv1_old_cousin', name: 'AN OLD COUSIN', type: 'delivery', minLevel: 1, reward: 250, xp: 120, target: 1, timeLimit: 90, act: 1, description: 'Link up with an old connection across town before the clock runs out.' },
  { id: 's_g2_lv1_pier_slam', name: 'GO TO THE PIER', type: 'combat', minLevel: 1, reward: 300, xp: 140, target: 4, act: 1, description: 'Head to the pier and handle local street troublemakers.' },
  { id: 's_g2_lv2_spy_gang', name: 'SPY ON THE RIVAL GANG', type: 'pursuit', minLevel: 2, reward: 450, xp: 200, timeLimit: 90, act: 1, description: 'Tail the rival gang and shake off any heat if spotted.' },
  { id: 's_g2_lv2_sell_beach', name: 'SELL THE GOODS AT THE BEACH', type: 'delivery', minLevel: 2, reward: 500, xp: 220, target: 1, timeLimit: 95, act: 1, description: 'Carry the stash down to the beach buyer on schedule.' },
  { id: 's_g2_lv3_bball_shootout', name: 'B-BALL SHOOTOUT', type: 'combat', minLevel: 3, reward: 700, xp: 300, target: 6, act: 2, description: 'Clear out rival gunmen around the court.' },
  { id: 's_g2_lv3_protect_van', name: 'PROTECT THE VAN', type: 'breakdown', minLevel: 3, reward: 750, xp: 320, timeLimit: 100, act: 2, description: 'Keep the crew van moving safely through rival blocks.' },
  { id: 's_g2_lv4_wheels_of_fire', name: 'WHEELS OF FIRE', type: 'race', minLevel: 4, reward: 950, xp: 400, target: 1, timeLimit: 95, checkpointCount: 4, rivals: 2, description: 'Outrun rival drivers through heated city streets.' },
  { id: 's_g2_lv4_la_drag', name: 'LA DRAG', type: 'sprint', minLevel: 4, reward: 1050, xp: 440, target: 1, timeLimit: 80, description: 'Push top speed on a straight sprint run to the finish.' },
  { id: 's_g2_lv5_race_bboy', name: 'RACE B-BOY', type: 'race', minLevel: 5, reward: 1300, xp: 540, target: 1, timeLimit: 100, act: 2, checkpointCount: 4, rivals: 2, description: 'Go head-to-head against B-Boy in a high-stakes street race.' },
  { id: 's_g2_lv5_tiny_pin', name: 'BEAT DOWN TINY PIN', type: 'vigilante', minLevel: 5, reward: 1400, xp: 580, target: 6, act: 2, description: 'Track down Tiny Pin and clear out his crew.' },
  { id: 's_g2_lv6_saving_angelita', name: 'SAVING ANGELITA', type: 'cat_rescue', minLevel: 6, reward: 1700, xp: 700, target: 1, timeLimit: 115, act: 2, description: 'Reach Angelita under pressure and bring her to safety.' },
  { id: 's_g2_lv6_weapon_stash', name: "STEAL JUNIOR'S WEAPON STASH", type: 'heist', minLevel: 6, reward: 1850, xp: 760, target: 1, timeLimit: 120, act: 3, description: 'Hit Junior\'s stash, grab the gear, and make a clean getaway.' },
  { id: 's_g2_lv7_rocket_launcher', name: 'PICK UP THE ROCKET LAUNCHER', type: 'shoot_vehicle', minLevel: 7, reward: 2200, xp: 900, target: 2, timeLimit: 105, act: 3, description: 'Arm up heavy firepower and wreck marked targets in the lot.' },
  { id: 's_g2_lv7_take_down_rat', name: 'TAKE DOWN THE RAT', type: 'bounty', minLevel: 7, reward: 2350, xp: 960, target: 1, timeLimit: 110, act: 3, description: 'Hunt down the informant before he slips away.' },
  { id: 's_g2_lv8_against_odds', name: 'AGAINST ALL ODDS', type: 'survive', minLevel: 8, reward: 2750, xp: 1100, timeLimit: 90, act: 3, description: 'Hold out against relentless attackers until the clock runs down.' },
  { id: 's_g2_lv8_driving_missy', name: 'DRIVING MISSY', type: 'flyover_taxi', minLevel: 8, reward: 2900, xp: 1180, target: 2, timeLimit: 110, act: 3, description: 'Chauffeur Missy across elevated routes without wasting time.' },
  { id: 's_g2_lv9_lights_camera', name: 'LIGHTS CAMERA ACTION', type: 'stunt', minLevel: 9, reward: 3350, xp: 1350, target: 3, timeLimit: 105, act: 4, description: 'Pull off bold studio-grade stunts across the city.' },
  { id: 's_g2_lv9_steal_documents', name: 'STEAL DOCUMENTS', type: 'heist_chain', minLevel: 9, reward: 3500, xp: 1420, target: 2, timeLimit: 120, act: 4, description: 'Infiltrate, secure the files, and escape the heat.' },
  { id: 's_g2_lv10_master_of_chaos', name: 'MASTER OF CHAOS', type: 'pursuit', minLevel: 10, reward: 3900, xp: 1550, timeLimit: 110, act: 5, description: 'Stir up maximum heat and outmaneuver city law enforcement.' },
  { id: 's_g2_lv10_winning_it_all', name: 'WINNING IT ALL', type: 'bounty', minLevel: 10, reward: 4000, xp: 1600, target: 2, timeLimit: 120, act: 5, description: 'Take down top-tier rival targets to claim total city control.' },
  { id: 's_g2_lv4_escort_robbery', name: 'ESCORT A ROBBERY', type: 'heist', minLevel: 4, reward: 1100, xp: 460, target: 1, timeLimit: 105, act: 3, description: 'Cover the crew during a bank score and clear the exit route.' },
  { id: 's_g2_lv6_scare_traitor', name: 'SCARE THE TRAITOR', type: 'pursuit', minLevel: 6, reward: 1900, xp: 780, timeLimit: 95, act: 4, description: 'Chase down the traitor and push him to the limit.' },
  { id: 's_g2_lv8_laundry_van', name: 'STEAL A LAUNDRY VAN', type: 'breakdown', minLevel: 8, reward: 2800, xp: 1140, timeLimit: 105, act: 4, description: 'Grab the laundry van and haul it safely to the drop point.' },
  { id: 's_g2_lv9_morgue_van', name: 'HIJACK THE MORGUE VAN', type: 'heist', minLevel: 9, reward: 3400, xp: 1380, target: 1, timeLimit: 115, act: 4, description: 'Seize the morgue van and shake off pursuing heat.' },
];

export const SAFEHOUSE = {
  cost: 1500,
  x: 174,
  z: 116,
  label: 'MEOW SAFE HOUSE'
};

export const LEVEL_TITLES = [
  'Rookie Wheel',
  'Street Scout',
  'Block Runner',
  'Lane Drifter',
  'District Driver',
  'Traffic Ace',
  'Night Cruiser',
  'Route Master',
  'Apex Chaser',
  'City Outlaw',
  'Metro Ace',
  'Meow Legend'
];

// Gemini Phase 6: level environments (city / beach / boat / harbor / night / rooftop / subway)
export const LEVEL_AREAS = [
  { level: 1, name: 'Rookie Wheel', area: 'DOWNTOWN', desc: 'City streets' },
  { level: 2, name: 'Street Scout', area: 'SUBURBS', desc: 'Quiet blocks' },
  { level: 3, name: 'Block Runner', area: 'BEACH', desc: 'Sand + boardwalk' },
  { level: 4, name: 'Lane Drifter', area: 'HARBOR', desc: 'Docks + boat' },
  { level: 5, name: 'District Driver', area: 'HIGHWAY', desc: 'Fast lanes' },
  { level: 6, name: 'Traffic Ace', area: 'NIGHT MARKET', desc: 'Neon stalls' },
  { level: 7, name: 'Night Cruiser', area: 'ROOFTOPS', desc: 'Flyover decks' },
  { level: 8, name: 'Route Master', area: 'SUBWAY', desc: 'Underground' },
  { level: 9, name: 'Apex Chaser', area: 'COAST BOAT', desc: 'Open water' },
  { level: 10, name: 'City Outlaw', area: 'DOWNTOWN HEIST', desc: 'Bank run' },
  { level: 11, name: 'Metro Ace', area: 'FLYOVER', desc: 'Sky lanes' },
  { level: 12, name: 'Meow Legend', area: 'CITY KING', desc: 'Final turf' }
];

// In-car radio stations (procedural jingle only; no external audio).
export const RADIO_STATIONS = [
  { name: 'MEOW FM', freq: '98.7', tone: 330, color: '#22d3ee' },
  { name: 'CAT ROCK', freq: '101.3', tone: 392, color: '#f472b6' },
  { name: 'LATIN HEAT', freq: '104.5', tone: 440, color: '#fb923c' },
  { name: 'G-FUNK', freq: '106.1', tone: 294, color: '#a78bfa' },
  { name: 'EL TORO RADIO', freq: '107.9', tone: 247, color: '#f87171' }
];

export const FLIGHT = {
  liftPerSec: 14,
  maxAltitude: 120,
  rotorSpeed: 12,
throttleRates: [0, 0.35, 0.7, 1],
  descendRate: 1.3,
  throttleLabels: ['IDLE', 'LOW', 'MED', 'HIGH'],
  forwardSpeed: 34,
  throttleSmooth: 6.5,
  yawDamp: 8.5,
  cameraDist: 18.5,
  cameraHeight: 7.5,
};


export const WEAPONS = {
  fists: { damage: 8, range: 3, cooldown: 0.4, ammo: Infinity, price: 0 },
  pistol: { damage: 24, range: 40, cooldown: 0.25, ammo: 12, price: 300 },
  smg: { damage: 14, range: 55, cooldown: 0.1, ammo: 45, price: 900 },
  rifle: { damage: 40, range: 90, cooldown: 0.5, ammo: 8, price: 1800 }
};

export const ENEMIES = {
  health: 60,
  damage: 4,
  speed: 2.6,
  attackRange: 3.5,
  spawnCount: 2,
  respawnSec: 20
};

// Append inside MISSION_LIST array before closing bracket:
// { id: 'w1_street_clear', name: 'Street Clear', type: 'combat', target: 5, minLevel: 3, reward: 400, xp: 180, description: 'Defeat 5 hostile street targets.' },
// { id: 'w2_gun_run', name: 'Gun Run', type: 'combat', target: 10, minLevel: 5, reward: 800, xp: 360, description: 'Defeat 10 hostile targets across the city.' },
// { id: 'w3_city_war', name: 'City War', type: 'combat', target: 20, minLevel: 8, reward: 1600, xp: 700, description: 'Defeat 20 hostile targets in high-heat zones.' }


// "Meow City" — Gangstar-2-style story (adapted; not a copyrighted port). 
export const STORY = {
  title: 'MEOW CITY',
  protagonist: 'you, a stranger just off the bus',
  companion: 'COUSIN TIA',
  boss: 'T-DILLER',
  gang: 'LOS MATADORES',
  rivalGangs: ['LOS LOCOS MUERTOS', 'THE SNAKE PIT'],
  antagonist: 'JOHNNY THE BOSS',
  theme: 'a city that welcomes anyone willing to work - until it makes you choose',
  intro: 'After escaping with your cousin across the border, you and COUSIN TIA arrive in Meow City chasing the dream. Find T-DILLER. Earn your stripes.',
  outro: 'With every rival boss eliminated, T-DILLER\'s name clear, and your cousin avenged, Meow City is yours. Enjoy, king of the city.'
};

// Gangstar-style long story campaign: 17 acts chaining existing story missions (jar-inspired beats; no new engine)
export const ACTS = [
  { id: 1, name: 'WELCOME TO MEOW CITY', mission: 's_story_1', reward: 0,
    beat: 'Escape with COUSIN TIA; find T-DILLER. Learn the roads.' },
  { id: 2, name: 'AN OLD COUSIN', mission: 's_story_g2_phone', reward: 100,
    beat: 'Find a phone booth and call the family. L.C. is waiting at the beach.' },
  { id: 3, name: 'LITTLE T. AT THE BEACH', mission: 's_story_g2_beach', reward: 150,
    beat: 'Los Locos Muertos blocked Little T. at the beach. Bring him home.' },
  { id: 4, name: 'EARN YOUR STRIPES', mission: 's_story_2', reward: 200,
    beat: 'T-DILLER recruits you into LOS MATADORES. First parcel across town.' },
  { id: 5, name: 'RIVAL GANGS', mission: 's_story_3', reward: 250,
    beat: 'LOS LOCOS MUERTOS push in. Clear the hostiles; reclaim turf.' },
  { id: 6, name: 'SPY ON THE RIVAL GANG', mission: 's_g2_lv2_spy_gang', reward: 300,
    beat: 'Tail the rival crew across the city and stay off their radar.' },
  { id: 7, name: "GET EL TORO'S WHEELS", mission: 's_story_g2_wheels', reward: 350,
    beat: 'Take El Toro\'s ride and teach the rival crew a lesson.' },
  { id: 8, name: 'BIG JOB', mission: 's_story_4', reward: 400,
    beat: 'A heist; hijack a getaway; lose the heat. The city pays.' },
  { id: 9, name: 'ROB THE BANK', mission: 's_story_g2_bank', reward: 450,
    beat: 'Digger job: grab the money bags and escape the heist.' },
  { id: 10, name: 'BETRAYAL', mission: 's_story_5', reward: 500,
    beat: 'A rat in your gang; T-DILLER down. "Exterminate the rat."' },
  { id: 11, name: 'COUSIN KILLED', mission: 's_story_6', reward: 600,
    beat: 'COUSIN TIA is hit; the order came from downtown. Find your cousin.' },
  { id: 12, name: 'THE SECRET HOSPITAL', mission: 's_story_g2_hospital', reward: 700,
    beat: 'Drive across the city to the secret hospital before it is too late.' },
  { id: 13, name: 'REVENGE', mission: 's_story_7', reward: 800,
    beat: 'JOHNNY THE BOSS ordered it + wants you gone. Clear the streets.' },
  { id: 14, name: 'AVENGE JUAN', mission: 's_story_g2_avenge', reward: 900,
    beat: 'Your cousin is gone. Finish every thug responsible.' },
  { id: 15, name: 'GANG WAR IN THE HARBOR', mission: 's_story_g2_docks', reward: 1100,
    beat: 'Take the docks back from the rival gang.' },
  { id: 16, name: 'BLOW UP DA BOAT', mission: 's_story_g2_boat', reward: 1300,
    beat: 'Finish the harbor war: destroy the marked boat.' },
  { id: 17, name: 'THE FINAL SHOWDOWN', mission: 's_story_8', reward: 1500,
    beat: 'Storm the boss tower; kill JOHNNY THE BOSS. "This is for my cousin. Hasta la vista." King of Meow City.' }
];

export const TERRITORIES = [
  { id: 'downtown', name: 'DOWNTOWN', x: 0, z: 0, radius: 150, color: 0x22d3ee },
  { id: 'harbour', name: 'HARBOUR', x: 0, z: 830, radius: 160, color: 0x38bdf8 },
  { id: 'university', name: 'UNIVERSITY', x: -620, z: 120, radius: 150, color: 0xa855f7 },
  { id: 'industrial', name: 'INDUSTRIAL', x: 800, z: 400, radius: 160, color: 0xf97316 },
  { id: 'airport', name: 'AIRPORT', x: 380, z: -680, radius: 160, color: 0x4ade80 }
];

export const STORY_NPCS = [
  { name: 'MEERA', x: -29, z: -29, reward: 120, lines: ['Welcome to Meow City. I am MEERA.', 'Everyone here is trying to eat - earn yours.', 'Central Park is my corner. Drive one cruise, then call me.'] },
  { name: 'ARJUN', x: 87, z: 29, reward: 160, lines: ['ARJUN. Garage, parts, and a quiet word.', 'I need a quick driver - one parcel across town.', 'Do it clean, and the garage will remember you.'] },
  { name: 'PRIYA', x: -87, z: 87, reward: 180, lines: ['PRIYA. The streets turn dangerous after dark.', 'I hear hostiles clearing blocks. Watch your back.', 'Harbour, too - cargo ships dock down south.'] },
  { name: 'INSPECTOR RAO', x: 29, z: -87, reward: 220, lines: ['INSPECTOR RAO. Red lights and bus lanes cost money.', 'You have a reputation now. One last heist.', 'Lose the heat, cash out. Meow City remembers.'] }
];



