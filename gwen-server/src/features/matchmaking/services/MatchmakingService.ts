import type { Player } from 'gwen-common';
import type { UserService } from '../../auth/services/UserService.js';
import type { GameService } from '../../game/services/GameService.js';
import type { UserFactionDeckService } from '../../auth/services/UserFactionDeckService.js';
import { GameManager } from '../../game/services/GameManager';

export type Match = { player1: string; player2: string; gameId: string };

type PoolEntry = { userId: string; elo: number; timestamp: number; player: Player };

export class MatchmakingService {
  private readonly matchmakingPool: Map<string, PoolEntry> = new Map();
  private matchCheckInterval: NodeJS.Timeout | null = null;
  private onMatchFound: ((match: Match) => void) | null = null;
  private onMatchFailed: ((userIds: string[]) => void) | null = null;

  constructor(
    private readonly userService: UserService,
    private readonly gameService: GameService,
    private readonly userFactionDeckService: UserFactionDeckService,
  ) {
    // Set the UserFactionDeckService on GameManager singleton
    GameManager.getInstance().setUserFactionDeckService(userFactionDeckService);
    this.startMatchCheckInterval();
  }

  private startMatchCheckInterval() {
    // Check for matches every 2 seconds
    this.matchCheckInterval = setInterval(() => {
      this.checkForMatches().catch((error) => console.error('Error checking for matches:', error));
    }, 2000);
  }

  stopMatchCheckInterval() {
    if (this.matchCheckInterval) {
      clearInterval(this.matchCheckInterval);
      this.matchCheckInterval = null;
    }
  }

  setOnMatchFoundCallback(callback: (match: Match) => void) {
    this.onMatchFound = callback;
  }

  setOnMatchFailedCallback(callback: (userIds: string[]) => void) {
    this.onMatchFailed = callback;
  }

  private async checkForMatches() {
    for (const userId of [...this.matchmakingPool.keys()]) {
      await this.findMatch(userId);
    }
  }

  joinPool(player: Player, elo: number) {
    const userId = player.getUserId();
    this.matchmakingPool.set(userId, { userId, elo, timestamp: Date.now(), player });
  }

  async findMatch(userId: string): Promise<void> {
    const user = this.matchmakingPool.get(userId);
    const opponent = this.findOpponentWithExpandingRange(userId);
    if (!user || !opponent) return;

    this.matchmakingPool.delete(user.userId);
    this.matchmakingPool.delete(opponent.userId);

    try {
      const game = await this.gameService.createGame(
        user.userId,
        user.player.getDeck().getFactionId(),
        opponent.userId,
        opponent.player.getDeck().getFactionId(),
      );
      await GameManager.getInstance().activateGame(game, user.player, opponent.player);
      console.log('Game created with id: ', game._id?.toString());

      this.onMatchFound?.({
        player1: user.userId,
        player2: opponent.userId,
        gameId: game._id?.toString() || '',
      });
    } catch (error) {
      console.error('Error creating game:', error);
      this.onMatchFailed?.([user.userId, opponent.userId]);
    }
  }

  /**
   * Get the current ELO search range for a user
   * Returns min and max ELO within the search range
   */
  getSearchRange(userId: string): { minElo: number; maxElo: number; range: number } | null {
    const user = this.matchmakingPool.get(userId);
    if (!user) return null;

    const searchTimeMs = Date.now() - user.timestamp;
    const range = 100 + Math.floor(searchTimeMs / 5000) * 50;

    return {
      minElo: Math.max(0, user.elo - range),
      maxElo: user.elo + range,
      range,
    };
  }

  private findOpponent(userId: string, userElo: number, searchTimeMs: number = 0) {
    // Expand ELO range over time: start at 100, increase by 50 every 10 seconds, no limit
    // searchTimeMs is time searched in milliseconds
    const eloRange = 100 + Math.floor(searchTimeMs / 5000) * 50;

    // Search for someone with similar ELO
    for (const [, opponent] of this.matchmakingPool) {
      if (opponent.userId !== userId && Math.abs(opponent.elo - userElo) <= eloRange) {
        return opponent;
      }
    }
    return null;
  }

  /**
   * Find an opponent by checking each user's individual search time
   * This ensures matches can be found as search ranges expand over time
   */
  private findOpponentWithExpandingRange(userId: string) {
    const user = this.matchmakingPool.get(userId);
    if (!user) return null;

    const now = Date.now();
    const userSearchTimeMs = now - user.timestamp;
    const userEloRange = 100 + Math.floor(userSearchTimeMs / 5000) * 50;

    // Search through all other users
    for (const [opponentId, opponent] of this.matchmakingPool) {
      if (opponentId === userId) continue;

      // Calculate opponent's search time
      const opponentSearchTimeMs = now - opponent.timestamp;
      const opponentEloRange = 100 + Math.floor(opponentSearchTimeMs / 5000) * 50;

      const eloDifference = Math.abs(opponent.elo - user.elo);

      // Both users must accept this match (within each other's range)
      if (eloDifference <= userEloRange && eloDifference <= opponentEloRange) {
        return opponent;
      }
    }
    return null;
  }

  async leavePool(userId: string) {
    this.matchmakingPool.delete(userId);
  }

  getPoolSize(): number {
    return this.matchmakingPool.size;
  }
}
