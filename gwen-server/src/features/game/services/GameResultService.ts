import { GameResult, type Game } from 'gwen-common';
import { getRepositories } from '../../../persistence/repositories.js';
import type { DBGame, EloByUserId, PlayerElo } from '../model/DBGame.js';
import { EloService } from './EloService.js';
import type { GameService } from './GameService.js';

type EndedGame = { metadata: DBGame; game: Game };

const DEFAULT_ELO = 1200;

export class GameResultService {
  private readonly savedResults = new WeakMap<Game, Promise<EloByUserId>>();

  constructor(private readonly gameService: GameService) {}

  saveOnce(endedGame: EndedGame): Promise<EloByUserId> {
    const { game } = endedGame;
    const alreadySaved = this.savedResults.get(game);
    if (alreadySaved) return alreadySaved;

    const saving = this.save(endedGame).catch((error) => {
      this.savedResults.delete(game);
      throw error;
    });
    this.savedResults.set(game, saving);
    return saving;
  }

  private async save({ game, metadata }: EndedGame): Promise<EloByUserId> {
    const eloByUserId = metadata.elo_by_user_id ?? (await this.computeElo(game));
    metadata.elo_by_user_id = eloByUserId;
    if (metadata.elo_applied) return eloByUserId;

    const gameId = metadata._id?.toString() ?? '';
    await this.gameService.finishGame(gameId, game.getWinnerId() ?? '', eloByUserId);

    const { users } = getRepositories();
    for (const [userId, { elo }] of Object.entries(eloByUserId)) {
      if (await users.existsById(userId)) {
        await users.updateElo(userId, elo);
      }
    }
    await this.gameService.markEloAsApplied(gameId);
    return eloByUserId;
  }

  private async computeElo(game: Game): Promise<EloByUserId> {
    const [player1Id, player2Id] = game.getPlayers().map((player) => player.getUserId());
    const [elo1, elo2] = await Promise.all([
      this.currentElo(player1Id),
      this.currentElo(player2Id),
    ]);

    return {
      [player1Id]: this.eloAfter(elo1, elo2, game.getGameResult(player1Id)),
      [player2Id]: this.eloAfter(elo2, elo1, game.getGameResult(player2Id)),
    };
  }

  private async currentElo(userId: string): Promise<number> {
    const user = await getRepositories().users.findById(userId);
    return user?.elo ?? DEFAULT_ELO;
  }

  private eloAfter(elo: number, opponentElo: number, result: GameResult | null): PlayerElo {
    const change = EloService.calculateEloChange(elo, opponentElo, result ?? GameResult.DRAW);
    return { elo: EloService.getNewElo(elo, change), change };
  }
}
