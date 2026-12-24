import { InMemoryCollection } from '../../../persistence/InMemoryCollection.js';
import type { DBUserFactionDeck } from '../model/DBUserFactionDeck.js';
import type { UserFactionDeckRepository } from './UserFactionDeckRepository.js';

export class InMemoryUserFactionDeckRepository implements UserFactionDeckRepository {
  private readonly decks = new InMemoryCollection<DBUserFactionDeck>();

  async findByUserIdAndFactionId(
    userId: string,
    factionId: string,
  ): Promise<DBUserFactionDeck | null> {
    return this.findDeck(userId, factionId);
  }

  async findAllByUserId(userId: string): Promise<DBUserFactionDeck[]> {
    return this.decks
      .filter((deck) => deck.user_id === userId)
      .sort((a, b) => a.faction_id.localeCompare(b.faction_id));
  }

  async create(deck: DBUserFactionDeck): Promise<DBUserFactionDeck> {
    if (this.findDeck(deck.user_id, deck.faction_id)) {
      throw new Error('Deck already exists');
    }
    return this.decks.insert({ created_at: new Date(), updated_at: new Date(), ...deck });
  }

  async update(deck: DBUserFactionDeck): Promise<DBUserFactionDeck> {
    const existingDeck = this.findDeck(deck.user_id, deck.faction_id);
    const updatedDeck = this.decks.update(existingDeck?._id?.toString() ?? '', {
      leader_card_id: deck.leader_card_id,
      unit_card_ids: deck.unit_card_ids,
      special_card_ids: deck.special_card_ids,
      is_valid: deck.is_valid,
      updated_at: new Date(),
    });
    if (!updatedDeck) {
      throw new Error('Failed to update deck');
    }
    return updatedDeck;
  }

  async delete(userId: string, factionId: string): Promise<boolean> {
    const deck = this.findDeck(userId, factionId);
    return this.decks.delete(deck?._id?.toString() ?? '');
  }

  async deleteAllByUserId(userId: string): Promise<number> {
    const decks = await this.findAllByUserId(userId);
    return decks.filter((deck) => this.decks.delete(deck._id?.toString() ?? '')).length;
  }

  private findDeck(userId: string, factionId: string): DBUserFactionDeck | null {
    return this.decks.find((deck) => deck.user_id === userId && deck.faction_id === factionId);
  }
}
