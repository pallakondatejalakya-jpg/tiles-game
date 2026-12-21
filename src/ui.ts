import { DAILY_REWARDS, TRAY_CAPACITY, canClaimDailyReward } from './board';
import { BoardState, BoosterType, ComboResult, SaveState, WorldId } from './types';

export interface UIHandlers {
  onPickTile: (tileId: string) => void;
  onBooster: (booster: BoosterType) => void;
  onToggleMute: () => void;
  onOpenDaily: () => void;
  onCloseDaily: () => void;
  onClaimDaily: () => void;
  onNextLevel: () => void;
  onRetryLevel: () => void;
  onResumePause: () => void;
}

const WORLD_LABELS: Record<WorldId, string> = {
  'crystal-vault': 'Crystal Vault',
  'tycoon-city': 'Tycoon City',
  'pirate-cove': 'Pirate Cove',
  'pharaoh-tomb': 'Pharaoh Tomb',
};

const KIND_ICONS: Record<string, string> = {
  prism: '💎',
  amethyst: '🔮',
  lantern: '🏮',
  key: '🗝️',
  compass: '🧭',
  chalice: '🏆',
  rune: '✨',
  crown: '👑',
  espresso: '☕',
  postcard: '💌',
  taxi: '🚕',
  ticket: '🎫',
  camera: '📷',
  croissant: '🥐',
  clock: '🕰️',
  luggage: '🧳',
  anchor: '⚓',
  shell: '🐚',
  map: '🗺️',
  spyglass: '🔭',
  pearl: '🦪',
  barrel: '🛢️',
  helm: '☸️',
  coin: '🪙',
  scarab: '🪲',
  ankh: '☥',
  lotus: '🪷',
  vase: '🏺',
  sun: '☀️',
  scroll: '📜',
  mask: '🎭',
  pyramid: '🔺',
};

const missingArtKinds = new Set<string>();

function iconFor(kind: string): string {
  return KIND_ICONS[kind] ?? '⭐';
}

function appendTileArt(container: HTMLElement, kind: string): void {
  if (missingArtKinds.has(kind)) {
    const fallback = document.createElement('span');
    fallback.className = 'tile-fallback';
    fallback.textContent = iconFor(kind);
    container.appendChild(fallback);
    return;
  }

  const img = document.createElement('img');
  img.className = 'tile-art';
  img.src = `./assets/tiles/${kind}.webp`;
  img.alt = kind;
  img.draggable = false;
  img.decoding = 'async';
  img.onerror = () => {
    missingArtKinds.add(kind);
    if (!container.isConnected) return;
    img.remove();
    const fallback = document.createElement('span');
    fallback.className = 'tile-fallback';
    fallback.textContent = iconFor(kind);
    container.appendChild(fallback);
  };
  container.appendChild(img);
}

export function triggerComboFeedback(root: HTMLElement, combo: ComboResult): void {
  if (!combo.matched) return;

  const floater = document.createElement('div');
  floater.className = combo.triggerJuice ? 'floating-score juice' : 'floating-score';
  floater.textContent =
    combo.comboCount > 1
      ? `+${combo.pointsAwarded} (${combo.multiplier}x!)`
      : `+${combo.pointsAwarded}`;
  root.appendChild(floater);
  window.setTimeout(() => floater.remove(), 950);

  if (combo.triggerJuice) {
    root.classList.remove('screen-shake');
    void root.offsetWidth;
    root.classList.add('screen-shake');
  }
}

export function renderGame(
  root: HTMLElement,
  board: BoardState,
  save: SaveState,
  options: { showDaily: boolean; paused: boolean; todayIso: string; glowKind: string | null },
  handlers: UIHandlers
): void {
  root.dataset.world = board.config.world;
  root.innerHTML = '';

  const header = document.createElement('header');
  header.className = 'hud';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'hud-title';
  titleWrap.innerHTML = `<span class="world-pill">${WORLD_LABELS[board.config.world]}</span><strong>Level ${board.config.level}</strong>`;

  const stats = document.createElement('div');
  stats.className = 'hud-actions';
  stats.innerHTML = `<span class="stat-chip">🪙 ${save.coins}</span><span class="stat-chip">⭐ ${board.score}</span>`;

  const dailyBtn = document.createElement('button');
  dailyBtn.type = 'button';
  dailyBtn.className = 'icon-btn';
  dailyBtn.setAttribute('aria-label', 'Daily Rewards');
  dailyBtn.textContent = canClaimDailyReward(save, options.todayIso) ? '🎁' : '📅';
  dailyBtn.onclick = handlers.onOpenDaily;

  const muteBtn = document.createElement('button');
  muteBtn.type = 'button';
  muteBtn.className = 'icon-btn';
  muteBtn.setAttribute('aria-label', save.muted ? 'Unmute audio' : 'Mute audio');
  muteBtn.textContent = save.muted ? '🔇' : '🔊';
  muteBtn.onclick = handlers.onToggleMute;

  stats.append(dailyBtn, muteBtn);
  header.append(titleWrap, stats);

  const trayWrap = document.createElement('section');
  trayWrap.className = 'tray';
  trayWrap.setAttribute('aria-label', '7-slot holding tray');
  for (let i = 0; i < TRAY_CAPACITY; i += 1) {
    const slotEl = document.createElement('div');
    const item = board.tray[i];
    slotEl.className = item
      ? `tray-slot filled${options.glowKind === item.kind ? ' golden-glow' : ''}`
      : 'tray-slot';
    if (item) {
      appendTileArt(slotEl, item.kind);
    }
    trayWrap.appendChild(slotEl);
  }

  const stage = document.createElement('main');
  stage.className = 'board-stage';

  const grid = document.createElement('div');
  grid.className = 'board-grid';
  const cellPctX = 100 / board.config.cols;
  const cellPctY = 100 / board.config.rows;

  const sortedTiles = [...board.tiles]
    .filter((t) => !t.removed)
    .sort((a, b) => a.layer - b.layer || a.y - b.y || a.x - b.x);

  for (const tile of sortedTiles) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `tile${tile.blocked ? ' blocked' : ''}${
      options.glowKind === tile.kind ? ' golden-glow' : ''
    }`;
    btn.style.left = `${tile.x * cellPctX}%`;
    btn.style.top = `${tile.y * cellPctY - tile.layer * 1.1}%`;
    btn.style.width = `${cellPctX}%`;
    btn.style.height = `${cellPctY}%`;
    btn.style.zIndex = String(tile.layer * 20 + Math.round(tile.y * 2));
    btn.setAttribute('aria-label', tile.kind);
    appendTileArt(btn, tile.kind);
    btn.disabled = tile.blocked;
    btn.onclick = () => handlers.onPickTile(tile.id);
    grid.appendChild(btn);
  }
  stage.appendChild(grid);

  const boosters = document.createElement('footer');
  boosters.className = 'boosters';
  const boosterMeta: Array<{ id: BoosterType; label: string; icon: string }> = [
    { id: 'undo', label: 'Undo', icon: '↩️' },
    { id: 'shuffle', label: 'Shuffle', icon: '🔀' },
    { id: 'hint', label: 'Match', icon: '✨' },
  ];

  for (const meta of boosterMeta) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'booster-btn';
    b.disabled = save.boosters[meta.id] <= 0 || board.status !== 'playing';
    b.innerHTML = `<span>${meta.icon} ${meta.label}</span><span class="badge">${save.boosters[meta.id]}</span>`;
    b.onclick = () => handlers.onBooster(meta.id);
    boosters.appendChild(b);
  }

  root.append(header, trayWrap, stage, boosters);

  if (options.showDaily) {
    const modal = document.createElement('div');
    modal.className = 'overlay';
    const card = document.createElement('div');
    card.className = 'modal-card';
    card.innerHTML = `<h2>7-Day Streak</h2><p class="sub">Day ${save.streakDay} of 7 completed</p>`;

    const calendar = document.createElement('div');
    calendar.className = 'streak-grid';
    for (const day of DAILY_REWARDS) {
      const cell = document.createElement('div');
      cell.className = `streak-day${day.day <= save.streakDay ? ' claimed' : ''}`;
      const bonus = day.booster ? ` +${day.boosterAmount} ${day.booster}` : '';
      cell.innerHTML = `<strong>D${day.day}</strong><span>${day.coins}🪙${bonus}</span>`;
      calendar.appendChild(cell);
    }

    const row = document.createElement('div');
    row.className = 'modal-actions';
    const claimable = canClaimDailyReward(save, options.todayIso);
    if (claimable) {
      const claimBtn = document.createElement('button');
      claimBtn.type = 'button';
      claimBtn.className = 'booster-btn';
      claimBtn.textContent = 'Claim Reward';
      claimBtn.onclick = handlers.onClaimDaily;
      row.appendChild(claimBtn);
    }
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'secondary-btn';
    closeBtn.textContent = 'Close';
    closeBtn.onclick = handlers.onCloseDaily;
    row.appendChild(closeBtn);

    card.append(calendar, row);
    modal.appendChild(card);
    root.appendChild(modal);
  }

  if (options.paused && board.status === 'playing') {
    const modal = document.createElement('div');
    modal.className = 'overlay';
    const card = document.createElement('div');
    card.className = 'modal-card';
    card.innerHTML = `<h2>Paused</h2><p class="sub">Level ${board.config.level}</p>`;
    const resumeBtn = document.createElement('button');
    resumeBtn.type = 'button';
    resumeBtn.className = 'booster-btn';
    resumeBtn.textContent = 'Resume';
    resumeBtn.onclick = handlers.onResumePause;
    card.appendChild(resumeBtn);
    modal.appendChild(card);
    root.appendChild(modal);
  }

  if (board.status !== 'playing') {
    const modal = document.createElement('div');
    modal.className = 'overlay';
    const card = document.createElement('div');
    card.className = 'modal-card';
    const won = board.status === 'won';
    card.innerHTML = won
      ? `<h2>Postcard Complete!</h2><p class="sub">Score: ${board.score} (+40 coins)</p>`
      : `<h2>Tray Full</h2><p class="sub">Score: ${board.score}</p>`;
    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'booster-btn';
    actionBtn.textContent = won ? 'Next Level' : 'Try Again';
    actionBtn.onclick = won ? handlers.onNextLevel : handlers.onRetryLevel;
    card.appendChild(actionBtn);
    modal.appendChild(card);
    root.appendChild(modal);
  }
}

