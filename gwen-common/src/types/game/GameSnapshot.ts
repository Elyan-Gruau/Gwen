import type { GamePhase } from '../../model/Game';
import type { GameResult } from '../GameResultType';
import type { RangeType } from '../RangeType';

export type DeckSnapshot = {
  factionId: string;
  leaderId: string;
  hand: string[];
  drawPile: string[];
  discarded: string[];
};

export type PlayerSnapshot = {
  userId: string;
  gems: number;
  hasPassed: boolean;
  deck: DeckSnapshot;
};

export type PlayerProgressSnapshot = {
  player: PlayerSnapshot;
  rows: Record<RangeType, string[]>;
  cardsPlayedThisRound: string[];
  lastRoundResult: GameResult | null;
  lastRoundScore: number | null;
  gameResult: GameResult | null;
};

export type GameSnapshot = {
  phase: GamePhase;
  currentRound: number;
  currentPlayerTurnUserId: string | null;
  lastRoundNumber: number | null;
  lastRoundWinnerId: string | null;
  player1: PlayerProgressSnapshot;
  player2: PlayerProgressSnapshot;
};
