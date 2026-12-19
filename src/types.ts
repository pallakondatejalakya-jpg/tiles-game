export type WorldId =
  | 'crystal-vault'
  | 'tycoon-city'
  | 'pirate-cove'
  | 'pharaoh-tomb';

export type BoosterType = 'undo' | 'shuffle' | 'hint';

export interface Tile {
  id: string;
  kind: string;
  world: WorldId;
  x: number;
  y: number;
  layer: number;
  removed: boolean;
  blocked: boolean;
}

export interface TraySlot {
  tileId: string;
  kind: string;
}

export interface LevelConfig {
  level: number;
  world: WorldId;
  cols: number;
  rows: number;
  layers: number;
  distinctKinds: number;
  tripleSets: number;
}

export interface MoveSnapshot {
  tiles: Tile[];
  tray: TraySlot[];
  score: number;
  comboCount: number;
  lastMatchAt: number;
}

export interface ComboResult {
  matched: boolean;
  clearedKind: string | null;
  comboCount: number;
  multiplier: number;
  pointsAwarded: number;
  triggerJuice: boolean;
}

export interface DailyRewardDay {
  day: number;
  coins: number;
  booster?: BoosterType;
  boosterAmount?: number;
}

export interface SaveState {
  currentLevel: number;
  coins: number;
  boosters: Record<BoosterType, number>;
  streakDay: number;
  lastClaimDate: string | null;
  muted: boolean;
}

export interface BoardState {
  config: LevelConfig;
  tiles: Tile[];
  tray: TraySlot[];
  score: number;
  comboCount: number;
  lastMatchAt: number;
  history: MoveSnapshot[];
  status: 'playing' | 'won' | 'lost';
}
