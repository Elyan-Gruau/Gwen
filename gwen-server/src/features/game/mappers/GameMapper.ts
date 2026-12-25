import type { Game } from 'gwen-common';

import { PlayerMapper } from './PlayerMapper';
import { PlayerRowMapper } from './PlayerRowMapper';
import type { DTOGameWithMetadata, DTORoundEndResult } from '../dtos/DTOGame';

export class GameMapper {
  static toDTO(game: Game, viewerId: string): DTOGameWithMetadata['game'] {
    return {
      phase: game.getPhase(),
      currentRound: game.getCurrentRound(),
      currentPlayerTurnUserId: game.getCurrentPlayerTurnUserId(),
      turnStartedAt: game.getTurnStartedAt()?.toISOString() ?? null,
      player1: PlayerMapper.toDTO(game.getPlayer1(), viewerId),
      player2: PlayerMapper.toDTO(game.getPlayer2(), viewerId),
      player1Rows: PlayerRowMapper.toDTO(game.getPlayer1Rows()),
      player2Rows: PlayerRowMapper.toDTO(game.getPlayer2Rows()),
    };
  }

  static toRoundEndResult(game: Game): DTORoundEndResult | null {
    const player1 = game.getPlayer1();
    const player2 = game.getPlayer2();
    const round = game.getLastRoundNumber();
    const player1Result = game.getLastRoundResult(player1.getUserId());
    const player2Result = game.getLastRoundResult(player2.getUserId());
    if (!round || !player1Result || !player2Result) return null;

    return {
      round,
      player1_result: player1Result,
      player2_result: player2Result,
      player1_score: game.getLastRoundScore(player1.getUserId()),
      player2_score: game.getLastRoundScore(player2.getUserId()),
      player1_gems: player1.getGems(),
      player2_gems: player2.getGems(),
    };
  }
}
