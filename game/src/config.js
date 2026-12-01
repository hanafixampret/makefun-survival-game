// Emberfall — tuning constants. One job: every number the game balances on.
// Day/night, movement, gathering, building costs, wolves, hunger and cold.
export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2400, height: 1600 };

export const DAY_LENGTH = 100; // seconds of daylight per cycle
export const NIGHT_LENGTH = 60; // seconds of night per cycle
export const CYCLE = DAY_LENGTH + NIGHT_LENGTH;
export const WIN_DAY = 6; // survive 5 nights; dawn of day 6 is the victory

export const PLAYER_SPEED = 178;
export const PLAYER_SPRINT = 252;
export const PLAYER_RADIUS = 16;
export const SWING_RANGE = 62;
export const SWING_ARC = 1.15; // radians either side of aim
export const SWING_COOLDOWN = 0.34;

export const HUNGER_DRAIN = 0.5; // per second, walking
export const HUNGER_DRAIN_SPRINT = 1.25;
export const STARVE_DAMAGE = 2.2; // hp per second while hunger is 0
export const WARMTH_DRAIN_NIGHT = 2.6; // per second at night away from fire
export const FREEZE_DAMAGE = 2.0; // hp per second while warmth is 0
export const REGEN_HUNGER_ABOVE = 70; // hp regen needs hunger above this
export const REGEN_RATE = 1.6; // hp per second while fed and safe
export const FIRE_REGEN_RATE = 2.4; // hp per second resting by a campfire

export const BERRY_FOOD = 25;
export const ROASTED_FOOD = 45;
export const ROASTED_HEAL = 6;

export const TREE_HITS = 3;
export const TREE_WOOD = 3;
export const ROCK_HITS = 3;
export const ROCK_STONE = 2;
export const BUSH_BERRIES = 2;
export const BUSH_REGROW = 60;
export const TUFT_FIBER = 1;

export const COSTS = {
  campfire: { wood: 4, stone: 2 },
  wall: { wood: 3 },
  spike: { wood: 2, stone: 1 },
  shelter: { wood: 8, stone: 4 },
  cloak: { pelt: 2 },
};

export const FIRE_LIGHT_RADIUS = 270;
export const FIRE_WARM_RADIUS = 225;
export const SHELTER_RADIUS = 170;
export const WOLF_KEEP_AWAY = 205; // wolves circle outside a lit fire's glow

export const WOLF = {
  hp: 30,
  speed: 96,
  speedEnraged: 128,
  damage: 8,
  attackCooldown: 1.05,
  radius: 15,
  biteRange: 30,
  senseRadius: 620,
};

export const SCORE = {
  perDay: 100,
  perWolf: 25,
  perGather: 2,
  perBuild: 15,
};

export const BUILD_ORDER = ['campfire', 'wall', 'spike', 'shelter'];
export const BUILD_NAMES = {
  campfire: 'Campfire',
  wall: 'Wooden Wall',
  spike: 'Spike Trap',
  shelter: 'Shelter',
};
export const BUILD_KEYS = { '1': 'campfire', '2': 'wall', '3': 'spike', '4': 'shelter' };

// Palette — the clearing's own colours, shared by world and HUD art.
export const PALETTE = {
  grassA: '#4d7a3a',
  grassB: '#5d8a44',
  grassC: '#436e31',
  dirt: '#8a6a44',
  dirtDark: '#6e5233',
  pond: '#3d7ea6',
  pondDeep: '#2a5d84',
  pine: '#2e5d33',
  pineDark: '#234826',
  oak: '#5f8f3e',
  oakDark: '#4a7030',
  trunk: '#6b4a2c',
  rock: '#8d8d94',
  rockDark: '#6f6f76',
  berry: '#c73e4e',
  fiber: '#c9b458',
  fire: '#ff9a2e',
  fireCore: '#ffd76a',
  night: '#0a1226',
  dusk: '#ff9e5e',
  dawn: '#ffd9a0',
};

export const RES_NAMES = { wood: 'Wood', stone: 'Stone', berry: 'Berry', fiber: 'Fiber', pelt: 'Wolf Pelt' };
export const RES_COLORS = { wood: '#a9743c', stone: '#9a9aa2', berry: '#c73e4e', fiber: '#c9b458', pelt: '#7a6a8a' };
export const RES_ICONS = { wood: '🪵', stone: '🪨', berry: '🫐', fiber: '🌾', pelt: '🐺' };
