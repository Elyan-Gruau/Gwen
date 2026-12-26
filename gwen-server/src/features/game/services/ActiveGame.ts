import type { Game } from 'gwen-common';
import { getRepositories } from '../../../persistence/repositories.js';
import type { DBGame } from '../model/DBGame.js';

const IDLE_DELAY_MS = 10 * 60 * 1000;

export class ActiveGame {
  private lastUsedAt = Date.now();
  private lastSavedState: string | undefined;
  private currentSave: Promise<void> = Promise.resolve();
  private queuedSave: Promise<void> | null = null;

  constructor(
    readonly metadata: DBGame,
    readonly game: Game,
  ) {
    this.lastSavedState = JSON.stringify(metadata.state);
  }

  hasPlayer(userId: string): boolean {
    return this.game.getPlayers().some((player) => player.getUserId() === userId);
  }

  markAsUsed(): void {
    this.lastUsedAt = Date.now();
  }

  isIdle(): boolean {
    return Date.now() - this.lastUsedAt >= IDLE_DELAY_MS;
  }

  isSaved(): boolean {
    return JSON.stringify(this.game.toSnapshot()) === this.lastSavedState;
  }

  save(): Promise<void> {
    this.queuedSave ??= this.currentSave.then(() => {
      this.queuedSave = null;
      this.currentSave = this.saveLatestState();
      return this.currentSave;
    });
    return this.queuedSave;
  }

  private async saveLatestState(): Promise<void> {
    if (this.isSaved()) return;

    const gameId = this.metadata._id?.toString() ?? '';
    const state = this.game.toSnapshot();
    try {
      await getRepositories().games.update(gameId, { state });
      this.lastSavedState = JSON.stringify(state);
    } catch (error) {
      console.error(`Game ${gameId} could not be saved, next request will try again:`, error);
    }
  }
}
