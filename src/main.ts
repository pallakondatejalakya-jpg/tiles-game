import { sound } from './audio';
import {
  claimDailyReward,
  createBoardState,
  loadSaveState,
  persistSaveState,
  pickTile,
  useHintAutoMatchBooster,
  useShuffleBooster,
  useUndoBooster,
} from './board';
import { BoosterType, ComboResult } from './types';
import { renderGame, triggerComboFeedback } from './ui';

const root = document.getElementById('app');
if (!root) {
  throw new Error('Missing #app mount element');
}

const appRoot: HTMLElement = root;
let save = loadSaveState();
let board = createBoardState(save.currentLevel);
let showDaily = false;
let paused = false;
let glowKind: string | null = null;
let glowTimer: number | null = null;

sound.setMuted(save.muted);

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function flashGlow(kind: string | null): void {
  if (!kind) return;
  glowKind = kind;
  if (glowTimer !== null) {
    window.clearTimeout(glowTimer);
  }
  glowTimer = window.setTimeout(() => {
    glowKind = null;
    draw();
  }, 420);
}

function handleCombo(combo: ComboResult): void {
  if (combo.matched) {
    sound.playMatch(combo.comboCount);
    flashGlow(combo.clearedKind);
    triggerComboFeedback(appRoot, combo);
  }
  if (board.status === 'won') {
    save = {
      ...save,
      coins: save.coins + 40,
    };
    persistSaveState(save);
    sound.playWin();
  } else if (board.status === 'lost') {
    sound.playLose();
  }
}

function draw(): void {
  renderGame(
    appRoot,
    board,
    save,
    {
      showDaily,
      paused,
      todayIso: todayIso(),
      glowKind,
    },
    {
      onPickTile: (tileId: string) => {
        sound.unlock();
        sound.startMusic(board.config.world);
        const beforeCount = board.tray.length;
        const result = pickTile(board, tileId);
        if (result.state === board) {
          sound.playBlocked();
          return;
        }
        board = result.state;
        if (!result.combo.matched && board.tray.length > beforeCount) {
          sound.playTap();
        }
        draw();
        handleCombo(result.combo);
      },
      onBooster: (booster: BoosterType) => {
        sound.unlock();
        if (save.boosters[booster] <= 0 || board.status !== 'playing') return;

        let combo: ComboResult | null = null;
        if (booster === 'undo') {
          if (board.history.length === 0) return;
          board = useUndoBooster(board);
        } else if (booster === 'shuffle') {
          board = useShuffleBooster(board);
        } else {
          const hintResult = useHintAutoMatchBooster(board);
          board = hintResult.state;
          combo = hintResult.combo;
        }

        save = {
          ...save,
          boosters: {
            ...save.boosters,
            [booster]: save.boosters[booster] - 1,
          },
        };
        persistSaveState(save);
        sound.playBooster();
        draw();
        if (combo) {
          handleCombo(combo);
        }
      },
      onToggleMute: () => {
        const nextMuted = !save.muted;
        save = { ...save, muted: nextMuted };
        persistSaveState(save);
        sound.setMuted(nextMuted);
        draw();
      },
      onOpenDaily: () => {
        sound.unlock();
        showDaily = true;
        draw();
      },
      onCloseDaily: () => {
        showDaily = false;
        draw();
      },
      onClaimDaily: () => {
        sound.unlock();
        const claimed = claimDailyReward(save, todayIso());
        save = claimed.save;
        if (claimed.reward) {
          sound.playWin();
        }
        draw();
      },
      onNextLevel: () => {
        sound.unlock();
        const nextLevel = save.currentLevel + 1;
        save = { ...save, currentLevel: nextLevel };
        persistSaveState(save);
        board = createBoardState(nextLevel);
        sound.startMusic(board.config.world);
        draw();
      },
      onRetryLevel: () => {
        sound.unlock();
        board = createBoardState(board.config.level);
        sound.startMusic(board.config.world);
        draw();
      },
      onResumePause: () => {
        paused = false;
        draw();
      },
    }
  );
}

// Keep a history entry so the Android hardware back button pauses instead of exiting.
window.history.pushState({ gameActive: true }, '');
window.addEventListener('popstate', () => {
  if (showDaily) {
    showDaily = false;
  } else if (board.status === 'playing') {
    paused = !paused;
  }
  window.history.pushState({ gameActive: true }, '');
  draw();
});

document.addEventListener('backbutton', (event) => {
  event.preventDefault();
  if (showDaily) {
    showDaily = false;
  } else if (board.status === 'playing') {
    paused = !paused;
  }
  draw();
});

draw();
