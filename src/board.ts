import {
  BoardState,
  BoosterType,
  ComboResult,
  DailyRewardDay,
  LevelConfig,
  MoveSnapshot,
  SaveState,
  Tile,
  TraySlot,
  WorldId,
} from './types';

export const TRAY_CAPACITY = 7;
export const COMBO_WINDOW_MS = 3000;
export const SAVE_KEY = 'cozy_postcards_tile_cafe_v1';

const WORLD_ORDER: WorldId[] = [
  'crystal-vault',
  'tycoon-city',
  'pirate-cove',
  'pharaoh-tomb',
];

const WORLD_KINDS: Record<WorldId, string[]> = {
  'crystal-vault': ['prism', 'amethyst', 'lantern', 'key', 'compass', 'chalice', 'rune', 'crown'],
  'tycoon-city': ['espresso', 'postcard', 'taxi', 'ticket', 'camera', 'croissant', 'clock', 'luggage'],
  'pirate-cove': ['anchor', 'shell', 'map', 'spyglass', 'pearl', 'barrel', 'helm', 'coin'],
  'pharaoh-tomb': ['scarab', 'ankh', 'lotus', 'vase', 'sun', 'scroll', 'mask', 'pyramid'],
};

export const DAILY_REWARDS: DailyRewardDay[] = [
  { day: 1, coins: 50 },
  { day: 2, coins: 75, booster: 'undo', boosterAmount: 1 },
  { day: 3, coins: 100 },
  { day: 4, coins: 125, booster: 'shuffle', boosterAmount: 1 },
  { day: 5, coins: 150 },
  { day: 6, coins: 200, booster: 'hint', boosterAmount: 1 },
  { day: 7, coins: 350, booster: 'hint', boosterAmount: 2 },
];

export function getWorldForLevel(level: number): WorldId {
  const index = Math.floor((Math.max(1, level) - 1) / 5) % WORLD_ORDER.length;
  return WORLD_ORDER[index];
}

export function buildLevelConfig(level: number): LevelConfig {
  const safeLevel = Math.max(1, level);
  const world = getWorldForLevel(safeLevel);
  const distinctKinds = Math.min(8, 4 + Math.floor((safeLevel - 1) / 2));
  const tripleSets = Math.min(18, 6 + safeLevel);
  return {
    level: safeLevel,
    world,
    cols: 6,
    rows: 6,
    layers: Math.min(4, 2 + Math.floor((safeLevel - 1) / 3)),
    distinctKinds,
    tripleSets,
  };
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function cloneTiles(tiles: Tile[]): Tile[] {
  return tiles.map((tile) => ({ ...tile }));
}

function snapshotBoard(state: BoardState): MoveSnapshot {
  return {
    tiles: cloneTiles(state.tiles),
    tray: state.tray.map((slot) => ({ ...slot })),
    score: state.score,
    comboCount: state.comboCount,
    lastMatchAt: state.lastMatchAt,
  };
}

export function recomputeBlocked(tiles: Tile[]): Tile[] {
  const active = tiles.filter((t) => !t.removed);
  return tiles.map((tile) => {
    if (tile.removed) {
      return { ...tile, blocked: false };
    }
    const covered = active.some(
      (other) =>
        other.id !== tile.id &&
        other.layer > tile.layer &&
        Math.abs(other.x - tile.x) < 0.9 &&
        Math.abs(other.y - tile.y) < 0.9
    );
    return { ...tile, blocked: covered };
  });
}

function buildSlots(config: LevelConfig, totalTiles: number): Array<{ x: number; y: number; layer: number }> {
  const candidates: Array<{ x: number; y: number; layer: number }> = [];
  for (let layer = 0; layer < config.layers; layer++) {
    const offset = (layer % 2) * 0.5;
    const maxCol = config.cols - (layer % 2);
    const maxRow = config.rows - (layer % 2);
    for (let y = 0; y < maxRow; y++) {
      for (let x = 0; x < maxCol; x++) {
        candidates.push({ x: x + offset, y: y + offset, layer });
      }
    }
  }
  const picked = shuffleArray(candidates).slice(0, totalTiles);
  // Sort top layers first so early triples stay accessible and avoid deadlocks.
  return picked.sort((a, b) => b.layer - a.layer);
}

export function createBoardState(level: number): BoardState {
  const config = buildLevelConfig(level);
  const pool = WORLD_KINDS[config.world].slice(0, config.distinctKinds);
  const kindDeck: string[] = [];

  for (let i = 0; i < config.tripleSets; i++) {
    const kind = pool[i % pool.length];
    kindDeck.push(kind, kind, kind);
  }

  const slots = buildSlots(config, kindDeck.length);
  const tiles: Tile[] = slots.map((slot, index) => ({
    id: `L${config.level}-T${index}`,
    kind: kindDeck[index],
    world: config.world,
    x: slot.x,
    y: slot.y,
    layer: slot.layer,
    removed: false,
    blocked: false,
  }));

  // Shuffle kinds in small layer-aware chunks so matching triples sit near the surface.
  const chunkSize = 9;
  for (let start = 0; start < tiles.length; start += chunkSize) {
    const slice = tiles.slice(start, start + chunkSize);
    const shuffledKinds = shuffleArray(slice.map((t) => t.kind));
    slice.forEach((tile, idx) => {
      tile.kind = shuffledKinds[idx];
    });
  }

  return {
    config,
    tiles: recomputeBlocked(tiles),
    tray: [],
    score: 0,
    comboCount: 0,
    lastMatchAt: 0,
    history: [],
    status: 'playing',
  };
}

function insertIntoTray(tray: TraySlot[], entry: TraySlot): TraySlot[] {
  const next = [...tray];
  const lastSameIndex = next.map((s) => s.kind).lastIndexOf(entry.kind);
  if (lastSameIndex >= 0) {
    next.splice(lastSameIndex + 1, 0, entry);
  } else {
    next.push(entry);
  }
  return next;
}

function resolveTrayTriple(
  state: BoardState,
  tray: TraySlot[],
  nowMs: number
): { tray: TraySlot[]; combo: ComboResult; score: number; comboCount: number; lastMatchAt: number } {
  const counts = new Map<string, number>();
  for (const slot of tray) {
    counts.set(slot.kind, (counts.get(slot.kind) ?? 0) + 1);
  }

  let matchedKind: string | null = null;
  for (const [kind, count] of counts.entries()) {
    if (count >= 3) {
      matchedKind = kind;
      break;
    }
  }

  if (!matchedKind) {
    return {
      tray,
      combo: {
        matched: false,
        clearedKind: null,
        comboCount: state.comboCount,
        multiplier: Math.max(1, state.comboCount),
        pointsAwarded: 0,
        triggerJuice: false,
      },
      score: state.score,
      comboCount: state.comboCount,
      lastMatchAt: state.lastMatchAt,
    };
  }

  let toRemove = 3;
  const remaining = tray.filter((slot) => {
    if (slot.kind === matchedKind && toRemove > 0) {
      toRemove -= 1;
      return false;
    }
    return true;
  });

  const withinWindow = state.lastMatchAt > 0 && nowMs - state.lastMatchAt <= COMBO_WINDOW_MS;
  const comboCount = withinWindow ? state.comboCount + 1 : 1;
  const multiplier = comboCount;
  const pointsAwarded = 100 * multiplier;

  return {
    tray: remaining,
    combo: {
      matched: true,
      clearedKind: matchedKind,
      comboCount,
      multiplier,
      pointsAwarded,
      triggerJuice: comboCount >= 3,
    },
    score: state.score + pointsAwarded,
    comboCount,
    lastMatchAt: nowMs,
  };
}

export function pickTile(
  state: BoardState,
  tileId: string,
  nowMs: number = Date.now()
): { state: BoardState; combo: ComboResult } {
  const noOp: ComboResult = {
    matched: false,
    clearedKind: null,
    comboCount: state.comboCount,
    multiplier: Math.max(1, state.comboCount),
    pointsAwarded: 0,
    triggerJuice: false,
  };

  if (state.status !== 'playing' || state.tray.length >= TRAY_CAPACITY) {
    return { state, combo: noOp };
  }

  const target = state.tiles.find((t) => t.id === tileId && !t.removed && !t.blocked);
  if (!target) {
    return { state, combo: noOp };
  }

  const history = [...state.history, snapshotBoard(state)];
  const updatedTiles = recomputeBlocked(
    state.tiles.map((t) => (t.id === target.id ? { ...t, removed: true } : t))
  );
  const inserted = insertIntoTray(state.tray, { tileId: target.id, kind: target.kind });
  const resolved = resolveTrayTriple(state, inserted, nowMs);

  const anyLeftOnBoard = updatedTiles.some((t) => !t.removed);
  const status: BoardState['status'] =
    !anyLeftOnBoard && resolved.tray.length === 0
      ? 'won'
      : resolved.tray.length >= TRAY_CAPACITY
        ? 'lost'
        : 'playing';

  return {
    state: {
      ...state,
      tiles: updatedTiles,
      tray: resolved.tray,
      score: resolved.score,
      comboCount: resolved.comboCount,
      lastMatchAt: resolved.lastMatchAt,
      history,
      status,
    },
    combo: resolved.combo,
  };
}

export function useUndoBooster(state: BoardState): BoardState {
  if (state.history.length === 0) return state;
  const previous = state.history[state.history.length - 1];
  return {
    ...state,
    tiles: recomputeBlocked(previous.tiles),
    tray: previous.tray,
    score: previous.score,
    comboCount: previous.comboCount,
    lastMatchAt: previous.lastMatchAt,
    history: state.history.slice(0, -1),
    status: 'playing',
  };
}

export function useShuffleBooster(state: BoardState): BoardState {
  if (state.status !== 'playing') return state;
  const activeIds = new Set(state.tiles.filter((t) => !t.removed).map((t) => t.id));
  const shuffledKinds = shuffleArray(
    state.tiles.filter((t) => activeIds.has(t.id)).map((t) => t.kind)
  );
  let cursor = 0;
  const tiles = state.tiles.map((tile) => {
    if (!activeIds.has(tile.id)) return tile;
    return { ...tile, kind: shuffledKinds[cursor++] };
  });
  return {
    ...state,
    history: [...state.history, snapshotBoard(state)],
    tiles: recomputeBlocked(tiles),
  };
}

export function useHintAutoMatchBooster(
  state: BoardState,
  nowMs: number = Date.now()
): { state: BoardState; combo: ComboResult } {
  const noOp: ComboResult = {
    matched: false,
    clearedKind: null,
    comboCount: state.comboCount,
    multiplier: Math.max(1, state.comboCount),
    pointsAwarded: 0,
    triggerJuice: false,
  };
  if (state.status !== 'playing') return { state, combo: noOp };

  const activeTiles = state.tiles.filter((t) => !t.removed);
  const trayCounts = new Map<string, number>();
  for (const slot of state.tray) {
    trayCounts.set(slot.kind, (trayCounts.get(slot.kind) ?? 0) + 1);
  }

  // Prefer a kind already in the tray so we clear a triple with minimal tray growth.
  const sortedTray = [...trayCounts.entries()].sort((a, b) => b[1] - a[1]);
  const targetKind = sortedTray[0]?.[0] ?? activeTiles[0]?.kind;
  
    persistSaveState(updated);
  return { save: updated, reward };
}






