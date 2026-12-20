// Amazon Medevac — every tuned number lives here, named, so the feel of
// the floatplane can be adjusted one value at a time.
//
// You are the river doctor's pilot: nine sorties down the great river,
// twenty-seven villages waiting on the banks, four storm cells building
// over the canopy. Thread the gold rings that mark the safe channel,
// drop medicine crates by parachute, then put the floats down on the
// water lane and taxi to the dock.

export const TITLE = 'AMAZON MEDEVAC';
export const SUBTITLE = '9 sorties · 27 river villages · 4 storm cells';
export const TAGLINE = 'a medical floatplane down the great river';

export const STEP = 1 / 120; // fixed simulation step, seconds

export const PLANE = {
  stallSpeed: 24, // m/s — below this the nose drops and she mushes
  cruiseSpeed: 52, // m/s at full throttle, level
  maxSpeed: 78, // m/s in a dive
  minSpeed: 12,
  throttleRate: 0.55, // throttle travel per second
  accelRate: 0.16, // how fast speed chases its target (1/s)
  pitchRate: 0.85, // rad/s of pitch command
  pitchMax: 0.52,
  pitchReturn: 0.55, // pitch eases back to level when hands off (1/s)
  bankRate: 1.9, // rad/s toward commanded bank
  bankMax: 0.95, // rad of bank at full stick
  turnRate: 0.62, // heading change per rad of bank, per second
  climbFactor: 0.92, // share of sin(pitch)*speed that becomes climb
  sinkAtStall: 7.5, // m/s of extra sink when stalled
  groundEffect: 6, // metres over water where the floats cushion
};

export const FEEL = {
  cameraLag: 2.6, // chase camera heading smoothing (1/s)
  cameraBack: 33, // metres behind the aircraft
  cameraUp: 7.6, // metres above the aircraft
  cameraLookAhead: 58, // metres ahead the camera aims
  shakeDecay: 3.2,
  toastSeconds: 3.4,
  bannerSeconds: 2.6,
};

export const WORLD = {
  riverHalfBase: 58, // half the river's width, metres
  treeCell: 46, // jungle scatter lattice, metres
  treeRange: 1150, // draw trees this far out
  terrainStep: 40,
  terrainCells: 36, // cells each way from the camera focus
  fogNear: 420,
  fogFar: 1750,
};

export const SCORE = {
  ring: 150,
  ringCentreBonus: 100,
  dropBullseye: 600,
  dropNear: 350,
  dropFar: 150,
  landing: 400,
  smoothLanding: 250,
  sortieComplete: 500,
  fuelBonusPerUnit: 4,
};

// One palette per sortie: the day wears on as the river runs north —
// dawn gold, hard noon, storm grey, and a blue-hour final landing.
export const PALETTES = [
  { name: 'dawn', skyTop: '#2e5f8a', skyMid: '#7fb2c9', horizon: '#ffd9a0', sun: '#fff3cf', sunAz: 0.7, sunEl: 0.16, fog: '#cfe0d8', water: '#1d6f74', waterHi: '#7fd4c9', sand: '#e3cf9e', jungleLo: '#1d4d2b', jungleHi: '#4d8f3f', ridge: '#3d6b5e', cloud: '#ffffff', ambient: 0.92 },
  { name: 'morning', skyTop: '#2b6cb0', skyMid: '#8fc7e8', horizon: '#eaf6f2', sun: '#fffbe8', sunAz: 0.45, sunEl: 0.42, fog: '#d7ecec', water: '#177e8c', waterHi: '#8fe3dd', sand: '#ecd9a8', jungleLo: '#1e552e', jungleHi: '#57a047', ridge: '#477a68', cloud: '#ffffff', ambient: 1.0 },
  { name: 'noon', skyTop: '#1f6fd0', skyMid: '#79c2ef', horizon: '#e8fbff', sun: '#ffffff', sunAz: 0.1, sunEl: 0.78, fog: '#d9f0ee', water: '#12809b', waterHi: '#93e6e2', sand: '#f2e2ae', jungleLo: '#1c5c30', jungleHi: '#5cab4b', ridge: '#4c8468', cloud: '#ffffff', ambient: 1.05 },
  { name: 'afternoon', skyTop: '#2a6db4', skyMid: '#93c4e2', horizon: '#fdf0d2', sun: '#fff6da', sunAz: -0.35, sunEl: 0.5, fog: '#e2ecd9', water: '#17798a', waterHi: '#86dcd2', sand: '#eed7a2', jungleLo: '#205631', jungleHi: '#55a047', ridge: '#48785f', cloud: '#fffdf4', ambient: 1.0 },
  { name: 'golden', skyTop: '#3a5f9e', skyMid: '#c99a7a', horizon: '#ffb36b', sun: '#ffe9b8', sunAz: -0.75, sunEl: 0.2, fog: '#ecd3ae', water: '#1a6a72', waterHi: '#f2c98a', sand: '#e8c48e', jungleLo: '#1b472a', jungleHi: '#4c8a3e', ridge: '#3f6658', cloud: '#ffe8d2', ambient: 0.9 },
  { name: 'storm', skyTop: '#33414f', skyMid: '#5d707c', horizon: '#a8b8ae', sun: '#e8ece2', sunAz: -0.5, sunEl: 0.34, fog: '#93a89e', water: '#1c5f66', waterHi: '#7fb5ad', sand: '#cbb98e', jungleLo: '#173d24', jungleHi: '#3d7440', ridge: '#33544a', cloud: '#cfd8d4', ambient: 0.72 },
  { name: 'dusk', skyTop: '#2c3e70', skyMid: '#8a6a92', horizon: '#ff9e66', sun: '#ffd9a8', sunAz: -0.95, sunEl: 0.1, fog: '#c9a58e', water: '#1a5f6e', waterHi: '#f0b183', sand: '#dfba8a', jungleLo: '#173d26', jungleHi: '#417c3a', ridge: '#37594e', cloud: '#f2cdb4', ambient: 0.8 },
  { name: 'sunset', skyTop: '#27355e', skyMid: '#7a5583', horizon: '#ff8a5c', sun: '#ffc98f', sunAz: -1.1, sunEl: 0.05, fog: '#bd9584', water: '#18596a', waterHi: '#eda075', sand: '#d8ae80', jungleLo: '#153822', jungleHi: '#3a7036', ridge: '#2f4f45', cloud: '#eab9a6', ambient: 0.72 },
  { name: 'bluehour', skyTop: '#16264d', skyMid: '#3d5480', horizon: '#e88a5e', sun: '#ffb37e', sunAz: -1.2, sunEl: 0.0, fog: '#7d7f8c', water: '#144e60', waterHi: '#d99a72', sand: '#c4a075', jungleLo: '#102e1e', jungleHi: '#2f6132', ridge: '#26423a', cloud: '#8d93a8', ambient: 0.62 },
];

// The nine sorties. Each: thread the rings over the safe channel, drop
// the crate to the village clinic, land on the buoy lane beyond it.
export const SORTIES = [
  { name: 'Vaccine dawn', village: 2, rings: 4, wind: 1.5, storm: 0, palette: 0, brief: 'Cold-chain vaccines for the clinic. Easy water, first light.' },
  { name: 'The long bend', village: 5, rings: 5, wind: 2.5, storm: 0, palette: 1, brief: 'Antivenom, and the river doubles back on itself.' },
  { name: 'Noon clinic run', village: 8, rings: 5, wind: 3, storm: 0, palette: 2, brief: 'Surgical kit under a hard white sun. Watch the glare.' },
  { name: 'First cell building', village: 11, rings: 6, wind: 4.5, storm: 1, palette: 3, brief: 'A storm cell is stacking over the canopy. Thread past it.' },
  { name: 'Golden hour mercy', village: 14, rings: 6, wind: 4, storm: 0, palette: 4, brief: 'Blood plasma before dark. The river turns to copper.' },
  { name: 'Inside the rain', village: 17, rings: 7, wind: 7, storm: 1, palette: 5, brief: 'Rain in sheets, gusts off the trees. Gentle hands.' },
  { name: 'Dusk delivery', village: 20, rings: 7, wind: 5, storm: 1, palette: 6, brief: 'Insulin for the night clinic. Lamps will mark the lane.' },
  { name: 'Sunset fever run', village: 23, rings: 8, wind: 6, storm: 1, palette: 7, brief: 'Fever medicine, a red sky, and no room for a second pass.' },
  { name: 'Blue-hour landing', village: 26, rings: 8, wind: 5, storm: 0, palette: 8, brief: 'Last village on the river. Bring her home by lamplight.' },
];
