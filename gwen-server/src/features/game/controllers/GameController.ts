import {
  Body,
  Controller,
  Get,
  Path,
  Post,
  QueryParam,
  Request,
  Response,
  Route,
  Security,
  SuccessResponse,
  Tags,
} from 'tsoa';
import { GameService } from '../services/GameService.js';
import { GameManager, GameWithMetadata } from '../services/GameManager.js';
import { GameResultService } from '../services/GameResultService.js';
import { getRepositories } from '../../../persistence/repositories.js';

import type {
  DTOGame,
  DTOGameWithMetadata,
  DTOGameEndResult,
  DTOPlaceCardRequest,
  DTOGameHistoryEntry,
  DTOGameHistoryPage,
  DTOGameHistoryResult,
} from '../dtos/DTOGame.js';
import { GameResult, INITIAL_GEMS, TURN_DURATION_SECONDS } from 'gwen-common';
import type { DBGame } from '../model/DBGame.js';
import type { AuthenticatedRequest } from '../../../config/authentication.js';
import { GameMapper } from '../mappers/GameMapper';

const gameService = new GameService();
const gameResultService = new GameResultService(gameService);

@Route('games')
@Tags('Games')
@Security('jwt')
@Response('401', 'Unauthorized')
export class GameController extends Controller {
  @Get('{gameId}/active')
  @SuccessResponse('200', 'Active game with metadata')
  @Response('404', 'Active game not found')
  @Response('500', 'Server error')
  public async getGameWithMetadataById(
    @Path() gameId: string,
    @Request() request: AuthenticatedRequest,
  ): Promise<DTOGameWithMetadata> {
    try {
      const { userId } = request.user;
      const gameManager = GameManager.getInstance();
      const gameWithMetadata = gameManager.getActiveGameOfPlayer(gameId, userId);
      const { game } = gameWithMetadata;

      // Auto-pass if the current player's turn has exceeded the time limit
      const turnStartedAt = game.getTurnStartedAt();
      const currentPlayerId = game.getCurrentPlayerTurnUserId();
      if (
        turnStartedAt &&
        currentPlayerId &&
        game.getPhase() === 'PLAY_CARDS' &&
        !game.hasPlayerPassed(currentPlayerId)
      ) {
        const elapsedSeconds = (Date.now() - turnStartedAt.getTime()) / 1000;
        if (elapsedSeconds >= TURN_DURATION_SECONDS) {
          game.skipTurn(currentPlayerId);
          game.autoPassIfNoCards(game.getPlayer1().getUserId());
          game.autoPassIfNoCards(game.getPlayer2().getUserId());
        }
      }

      return await this.toDTOGameWithMetadata(gameWithMetadata, userId);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return this.throwHttpError(`Active game with ${gameId} not found`, 404);
      }
      return this.throwHttpError('Failed to retrieve active game', 500);
    }
  }

  @Get('{gameId}')
  @SuccessResponse('200', 'Game details')
  @Response('404', 'Game not found')
  @Response('500', 'Server error')
  public async getGame(@Path() gameId: string): Promise<DTOGame> {
    try {
      const game = await gameService.getGame(gameId);
      if (!game) {
        return this.throwHttpError('Game not found', 404);
      }

      return this.toDto(game);
    } catch {
      return this.throwHttpError('Failed to retrieve game', 500);
    }
  }

  @Post('{gameId}/end-round')
  @SuccessResponse('200', 'Round ended, results calculated')
  @Response('400', 'Cannot end round')
  @Response('404', 'Game not found')
  @Response('500', 'Server error')
  public async endRound(
    @Path() gameId: string,
    @Request() request: AuthenticatedRequest,
  ): Promise<DTOGameWithMetadata> {
    try {
      const { userId } = request.user;
      const gameManager = GameManager.getInstance();
      const gameWithMetadata = gameManager.getActiveGameOfPlayer(gameId, userId);
      const game = gameWithMetadata.game;

      // Determine round result and advance game state
      game.endRound();

      return await this.toDTOGameWithMetadata(gameWithMetadata, userId);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return this.throwHttpError(`Game ${gameId} not found`, 404);
      }
      if (error instanceof Error) {
        return this.throwHttpError(error.message, 400);
      }
      return this.throwHttpError('Failed to end round', 500);
    }
  }

  @Post('{gameId}/start-round')
  @SuccessResponse('200', 'Round started successfully')
  @Response('400', 'Cannot start round')
  @Response('404', 'Game not found')
  @Response('500', 'Server error')
  public async startRound(
    @Path() gameId: string,
    @Request() request: AuthenticatedRequest,
  ): Promise<DTOGameWithMetadata> {
    try {
      const { userId } = request.user;
      const gameManager = GameManager.getInstance();
      const gameWithMetadata = gameManager.getActiveGameOfPlayer(gameId, userId);
      const game = gameWithMetadata.game;

      game.startRound();

      return await this.toDTOGameWithMetadata(gameWithMetadata, userId);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return this.throwHttpError(`Game ${gameId} not found`, 404);
      }
      if (error instanceof Error) {
        return this.throwHttpError(error.message, 400);
      }
      return this.throwHttpError('Failed to start round', 500);
    }
  }

  @Post('{gameId}/place-card')
  @SuccessResponse('200', 'Card placed successfully')
  @Response('400', 'Invalid placement')
  @Response('404', 'Game not found')
  @Response('500', 'Server error')
  public async placeCard(
    @Path() gameId: string,
    @Body() body: DTOPlaceCardRequest,
    @Request() request: AuthenticatedRequest,
  ): Promise<DTOGameWithMetadata> {
    try {
      const { userId } = request.user;
      const gameManager = GameManager.getInstance();
      const gameWithMetadata = gameManager.getActiveGameOfPlayer(gameId, userId);
      const game = gameWithMetadata.game;

      if (!body?.cardId || !body?.rowType) {
        return this.throwHttpError('cardId and rowType are required', 400);
      }

      // Place the card
      game.placeCard(userId, body.cardId, body.rowType);

      // Auto-pass players with no cards left
      const player1 = game.getPlayer1();
      const player2 = game.getPlayer2();
      game.autoPassIfNoCards(player1.getUserId());
      game.autoPassIfNoCards(player2.getUserId());

      return await this.toDTOGameWithMetadata(gameWithMetadata, userId);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return this.throwHttpError(`Game ${gameId} not found`, 404);
      }
      if (error instanceof Error) {
        return this.throwHttpError(error.message, 400);
      }
      return this.throwHttpError('Failed to place card', 500);
    }
  }

  @Post('{gameId}/pass-turn')
  @SuccessResponse('200', 'Turn passed successfully')
  @Response('400', 'Cannot pass turn')
  @Response('404', 'Game not found')
  @Response('500', 'Server error')
  public async passTurn(
    @Path() gameId: string,
    @Request() request: AuthenticatedRequest,
  ): Promise<DTOGameWithMetadata> {
    try {
      const { userId } = request.user;
      const gameManager = GameManager.getInstance();
      const gameWithMetadata = gameManager.getActiveGameOfPlayer(gameId, userId);
      const game = gameWithMetadata.game;

      // Pass the turn
      game.passTurn(userId);

      // Auto-pass players with no cards left
      const player1 = game.getPlayer1();
      const player2 = game.getPlayer2();
      game.autoPassIfNoCards(player1.getUserId());
      game.autoPassIfNoCards(player2.getUserId());

      return await this.toDTOGameWithMetadata(gameWithMetadata, userId);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return this.throwHttpError(`Game ${gameId} not found`, 404);
      }
      if (error instanceof Error) {
        return this.throwHttpError(error.message, 400);
      }
      return this.throwHttpError('Failed to pass turn', 500);
    }
  }

  @Post('{gameId}/resign')
  @SuccessResponse('200', 'Player resigned, opponent wins')
  @Response('400', 'Cannot resign')
  @Response('404', 'Game not found')
  @Response('500', 'Server error')
  public async resignGame(
    @Path() gameId: string,
    @Request() request: AuthenticatedRequest,
  ): Promise<DTOGameWithMetadata> {
    try {
      const { userId } = request.user;
      const gameManager = GameManager.getInstance();
      const gameWithMetadata = gameManager.getActiveGameOfPlayer(gameId, userId);

      gameWithMetadata.game.resign(userId);

      return await this.toDTOGameWithMetadata(gameWithMetadata, userId);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return this.throwHttpError(`Game ${gameId} not found`, 404);
      }
      if (error instanceof Error) {
        return this.throwHttpError(error.message, 400);
      }
      return this.throwHttpError('Failed to resign', 500);
    }
  }

  @Get('history/{userId}')
  @SuccessResponse('200', 'Match history')
  @Response('500', 'Server error')
  public async getGameHistory(
    @Path() userId: string,
    @QueryParam() page?: number,
    @QueryParam() limit?: number,
  ): Promise<DTOGameHistoryPage> {
    try {
      const p = page ?? 0;
      const l = Math.min(limit ?? 10, 50);
      const { content, total } = await gameService.getGameHistory(userId, p, l);

      const opponentIds = [
        ...new Set(content.map((g) => (g.player1_id === userId ? g.player2_id : g.player1_id))),
      ];
      const opponentUsers = await Promise.all(
        opponentIds.map((id) => getRepositories().users.findById(id)),
      );
      const opponentMap: Record<string, string> = {};
      opponentIds.forEach((id, i) => {
        opponentMap[id] = opponentUsers[i]?.username ?? id;
      });

      const entries: DTOGameHistoryEntry[] = content.map((g) => {
        const opponentId = g.player1_id === userId ? g.player2_id : g.player1_id;
        let result: DTOGameHistoryResult;
        if (g.status === 'ABANDONED') {
          result = 'ABANDONED';
        } else if (!g.winner_id) {
          result = 'DRAW';
        } else if (g.winner_id === userId) {
          result = 'WIN';
        } else {
          result = 'LOSS';
        }
        return {
          _id: g._id?.toString() ?? '',
          opponent_id: opponentId,
          opponent_username: opponentMap[opponentId] ?? opponentId,
          result,
          status: g.status,
          created_at: g.created_at?.toISOString(),
        };
      });

      return { content: entries, total, page: p, limit: l };
    } catch {
      return this.throwHttpError('Failed to fetch match history', 500);
    }
  }

  private toDto(game: DBGame): DTOGame {
    return {
      _id: game._id?.toString() || '',
      player1_id: game.player1_id,
      player2_id: game.player2_id,
      status: game.status,
      winner_id: game.winner_id ?? null,
      created_at: game.created_at?.toISOString(),
      updated_at: game.updated_at?.toISOString(),
    };
  }

  private async toDTOGameWithMetadata(
    gameWithMetadata: GameWithMetadata,
    viewerId: string,
  ): Promise<DTOGameWithMetadata> {
    const { metadata, game } = gameWithMetadata;

    // Fetch usernames
    const player1Id = game.getPlayer1().getUserId();
    const player2Id = game.getPlayer2().getUserId();

    const [player1User, player2User] = await Promise.all([
      getRepositories().users.findById(player1Id),
      getRepositories().users.findById(player2Id),
    ]);

    const usernames: Record<string, string> = {
      [player1Id]: player1User?.username || player1Id,
      [player2Id]: player2User?.username || player2Id,
    };

    return {
      metadata: this.toDto(metadata),
      game: {
        ...GameMapper.toDTO(game, viewerId),
        lastRoundResult: GameMapper.toRoundEndResult(game),
        gameEndResult: game.isGameEnded() ? await this.toGameEndResult(gameWithMetadata) : null,
      },
      usernames,
    };
  }

  private async toGameEndResult(endedGame: GameWithMetadata): Promise<DTOGameEndResult> {
    const { game } = endedGame;
    const player1Id = game.getPlayer1().getUserId();
    const player2Id = game.getPlayer2().getUserId();
    const eloByUserId = await gameResultService.saveOnce(endedGame);

    return {
      player1_id: player1Id,
      player2_id: player2Id,
      player1_result: game.getGameResult(player1Id) ?? GameResult.DRAW,
      player2_result: game.getGameResult(player2Id) ?? GameResult.DRAW,
      player1_gems_lost: INITIAL_GEMS - game.getPlayer1().getGems(),
      player2_gems_lost: INITIAL_GEMS - game.getPlayer2().getGems(),
      winner_id: game.getWinnerId() ?? '',
      player1_elo_change: eloByUserId[player1Id].change,
      player2_elo_change: eloByUserId[player2Id].change,
      player1_elo: eloByUserId[player1Id].elo,
      player2_elo: eloByUserId[player2Id].elo,
    };
  }

  private throwHttpError(message: string, status: number): never {
    this.setStatus(status);
    const httpError = new Error(message) as Error & { status?: number };
    httpError.status = status;
    throw httpError;
  }
}
