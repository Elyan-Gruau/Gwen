import type { GameSnapshot } from 'gwen-common';
import { ObjectId } from 'mongodb';

export type PlayerElo = { elo: number; change: number };
export type EloByUserId = Record<string, PlayerElo>;

export interface DBGame {
  _id?: ObjectId;
  player1_id: string;
  player1_selected_deck_id: string;
  player2_id: string;
  player2_selected_deck_id: string;
  status: 'ACTIVE' | 'FINISHED' | 'ABANDONED';
  winner_id?: string | null;
  elo_by_user_id?: EloByUserId;
  elo_applied?: boolean; // Track if ELO changes have been applied to avoid recalculation
  state?: GameSnapshot;
  created_at?: Date;
  updated_at?: Date;
}
