import type { DBUserFactionDeck } from '../model/DBUserFactionDeck.js';

export interface UserFactionDeckRepository {
  findByUserIdAndFactionId(userId: string, factionId: string): Promise<DBUserFactionDeck | null>;
  findAllByUserId(userId: string): Promise<DBUserFactionDeck[]>;
  create(deck: DBUserFactionDeck): Promise<DBUserFactionDeck>;
  update(deck: DBUserFactionDeck): Promise<DBUserFactionDeck>;
  delete(userId: string, factionId: string): Promise<boolean>;
  deleteAllByUserId(userId: string): Promise<number>;
}
