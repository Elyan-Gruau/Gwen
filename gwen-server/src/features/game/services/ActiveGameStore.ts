import { Game, GwenConfig } from 'gwen-common';
import { getRepositories } from '../../../persistence/repositories.js';
import { ActiveGame } from './ActiveGame.js';

export class ActiveGameStore {
  private readonly activeGames = new Map<string, ActiveGame>();
  private readonly loadingGames = new Map<string, Promise<ActiveGame | undefined>>();

  add(gameId: string, activeGame: ActiveGame): void {
    this.releaseIdleGames();
    this.activeGames.set(gameId, activeGame);
  }

  async find(gameId: string): Promise<ActiveGame | undefined> {
    const activeGame = this.activeGames.get(gameId) ?? (await this.loadOnce(gameId));
    activeGame?.markAsUsed();
    return activeGame;
  }

  private loadOnce(gameId: string): Promise<ActiveGame | undefined> {
    const alreadyLoading = this.loadingGames.get(gameId);
    if (alreadyLoading) return alreadyLoading;

    const loading = this.load(gameId).finally(() => this.loadingGames.delete(gameId));
    this.loadingGames.set(gameId, loading);
    return loading;
  }

  private async load(gameId: string): Promise<ActiveGame | undefined> {
    const metadata = await getRepositories().games.findById(gameId);
    if (!metadata?.state) return undefined;

    const game = Game.fromSnapshot(metadata.state, GwenConfig.getCurrentDatapackCardIndex());
    const activeGame = new ActiveGame(metadata, game);
    this.add(gameId, activeGame);
    return activeGame;
  }

  private releaseIdleGames(): void {
    for (const [gameId, activeGame] of this.activeGames) {
      if (!activeGame.isIdle()) continue;

      if (activeGame.isSaved()) {
        this.activeGames.delete(gameId);
      } else {
        void activeGame.save();
      }
    }
  }
}
