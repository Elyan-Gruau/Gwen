import { InMemoryCollection } from '../../../persistence/InMemoryCollection.js';
import type { DBGame } from '../model/DBGame.js';
import type { GameRepository } from './GameRepository.js';

const creationTime = (game: DBGame) => game.created_at?.getTime() ?? 0;

export class InMemoryGameRepository implements GameRepository {
  private readonly games = new InMemoryCollection<DBGame>();

  async save(game: DBGame): Promise<DBGame> {
    return this.games.insert({
      winner_id: null,
      elo_applied: false,
      created_at: new Date(),
      updated_at: new Date(),
      ...game,
    });
  }

  async findById(id: string): Promise<DBGame | null> {
    return this.games.findById(id);
  }

  async findByPlayerId(
    playerId: string,
    { page, limit }: { page: number; limit: number },
  ): Promise<{ content: DBGame[]; total: number }> {
    const games = this.games
      .filter((game) => game.player1_id === playerId || game.player2_id === playerId)
      .filter((game) => game.status !== 'ACTIVE')
      .sort((a, b) => creationTime(b) - creationTime(a));
    return { content: games.slice(page * limit, (page + 1) * limit), total: games.length };
  }

  async update(id: string, game: Partial<DBGame>): Promise<DBGame | null> {
    return this.games.update(id, { ...game, updated_at: new Date() });
  }

  async markEloApplied(gameId: string): Promise<void> {
    this.games.update(gameId, { elo_applied: true });
  }

  async hasEloBeenApplied(gameId: string): Promise<boolean> {
    return this.games.findById(gameId)?.elo_applied ?? false;
  }
}
