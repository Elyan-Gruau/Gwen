import type { Game } from 'gwen-common';

import { PlayerMapper } from './PlayerMapper';
import { PlayerRowMapper } from './PlayerRowMapper';
import type { DTOGameWithMetadata } from '../dtos/DTOGame';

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
}
