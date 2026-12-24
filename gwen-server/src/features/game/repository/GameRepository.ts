import type { DBGame } from '../model/DBGame.js';

export interface GameRepository {
  save(game: DBGame): Promise<DBGame>;
  findById(id: string): Promise<DBGame | null>;
  findByPlayerId(
    playerId: string,
    options: { page: number; limit: number },
  ): Promise<{ content: DBGame[]; total: number }>;
  update(id: string, game: Partial<DBGame>): Promise<DBGame | null>;
  markEloApplied(gameId: string): Promise<void>;
  hasEloBeenApplied(gameId: string): Promise<boolean>;
}
