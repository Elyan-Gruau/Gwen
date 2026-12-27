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
import type { ActiveGame } from '../services/ActiveGame.js';
import { GameManager } from '../services/GameManager.js';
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
import { type Game, GameResult, INITIAL_GEMS, TURN_DURATION_SECONDS } from 'gwen-common';
import type { DBGame } from '../model/DBGame.js';
import type { AuthenticatedRequest } from '../../../config/authentication.js';
import { GameNotFoundException } from '../exceptions/GameNotFoundException.js';
import { IllegalMoveException } from '../exceptions/IllegalMoveException.js';
import { GameMapper } from '../mappers/GameMapper';

const DEFAULT_HISTORY_LIMIT = 10;
const MAX_HISTORY_LIMIT = 50;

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
    return this.play(gameId, request, (game) => this.skipTurnIfTooLong(game));
  }

  @Get('{gameId}')
  @SuccessResponse('200', 'Game details')
  @Response('404', 'Game not found')
  @Response('500', 'Server error')
  public async getGame(@Path() gameId: string): Promise<DTOGame> {
    const game = await gameService.getGame(gameId);
    if (!game) {
      throw new GameNotFoundException(gameId);
    }
    return this.toDto(game);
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
    return this.play(gameId, request, (game) => game.endRound());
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
    return this.play(gameId, request, (game) => game.startRound());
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
    return this.play(gameId, request, (game) => {
      game.placeCard(request.user.userId, body.cardId, body.rowType);
      this.passPlayersWithoutCards(game);
    });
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
    return this.play(gameId, request, (game) => {
      game.passTurn(request.user.userId);
      this.passPlayersWithoutCards(game);
    });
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
    return this.play(gameId, request, (game) => game.resign(request.user.userId));
  }

  /**
   * @isInt page must be an integer
   * @minimum page 0
   * @isInt limit must be an integer
   * @minimum limit 1
   */
  @Get('history/{userId}')
  @SuccessResponse('200', 'Match history')
  @Response('400', 'Invalid page or limit')
  @Response('500', 'Server error')
  public async getGameHistory(
    @Path() userId: string,
    @QueryParam() page: number = 0,
    @QueryParam() limit: number = DEFAULT_HISTORY_LIMIT,
  ): Promise<DTOGameHistoryPage> {
    const pageSize = Math.min(limit, MAX_HISTORY_LIMIT);
    const { content, total } = await gameService.getGameHistory(userId, page, pageSize);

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

    return { content: entries, total, page, limit: pageSize };
  }

  private async play(
    gameId: string,
    { user }: AuthenticatedRequest,
    action: (game: Game) => void,
  ): Promise<DTOGameWithMetadata> {
    const activeGame = await GameManager.getInstance().getActiveGameOfPlayer(gameId, user.userId);
    try {
      action(activeGame.game);
    } catch (error) {
      throw new IllegalMoveException(error instanceof Error ? error.message : 'Illegal move');
    }
    await activeGame.save();
    return this.toDTOGameWithMetadata(activeGame, user.userId);
  }

  private skipTurnIfTooLong(game: Game) {
    const turnStartedAt = game.getTurnStartedAt();
    const currentPlayerId = game.getCurrentPlayerTurnUserId();
    if (!turnStartedAt || !currentPlayerId || game.getPhase() !== 'PLAY_CARDS') return;
    if (game.hasPlayerPassed(currentPlayerId)) return;

    const elapsedSeconds = (Date.now() - turnStartedAt.getTime()) / 1000;
    if (elapsedSeconds >= TURN_DURATION_SECONDS) {
      game.skipTurn(currentPlayerId);
      this.passPlayersWithoutCards(game);
    }
  }

  private passPlayersWithoutCards(game: Game) {
    game.getPlayers().forEach((player) => game.autoPassIfNoCards(player.getUserId()));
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
    activeGame: ActiveGame,
    viewerId: string,
  ): Promise<DTOGameWithMetadata> {
    const { metadata, game } = activeGame;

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
        gameEndResult: game.isGameEnded() ? await this.toGameEndResult(activeGame) : null,
      },
      usernames,
    };
  }

  private async toGameEndResult(endedGame: ActiveGame): Promise<DTOGameEndResult> {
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
}
