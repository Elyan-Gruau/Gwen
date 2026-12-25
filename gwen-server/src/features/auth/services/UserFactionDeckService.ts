import { GwenConfig, UserFactionDeck, type Faction } from 'gwen-common';
import { getRepositories } from '../../../persistence/repositories.js';
import type { UserFactionDeckRepository } from '../repository/UserFactionDeckRepository.js';
import type { DBUserFactionDeck } from '../model/DBUserFactionDeck.js';
import { FactionNotFoundException } from '../exceptions/FactionNotFoundException.js';
import { InvalidDeckException } from '../exceptions/InvalidDeckException.js';

const findFaction = (factionId: string): Faction => {
  const factions = GwenConfig.getCurrentDatapack().getFactions();
  const faction = factions.find((candidate) => candidate.getId() === factionId);
  if (!faction) {
    throw new FactionNotFoundException(factionId);
  }
  return faction;
};

const findCard = <T extends { getId(): string }>(cards: T[], cardId: string): T => {
  const card = cards.find((candidate) => candidate.getId() === cardId);
  if (!card) {
    throw new InvalidDeckException(cardId);
  }
  return card;
};

const buildDeck = (savedDeck: DBUserFactionDeck): UserFactionDeck => {
  const faction = findFaction(savedDeck.faction_id);
  const deck = new UserFactionDeck(faction);

  if (savedDeck.leader_card_id !== null) {
    deck.setLeader(findCard(faction.getLeaders(), savedDeck.leader_card_id));
  }
  for (const cardId of savedDeck.unit_card_ids) {
    const result = deck.addUnitCard(findCard(faction.getUnits(), cardId));
    if (result !== 'ADDED') throw new InvalidDeckException(cardId);
  }
  for (const cardId of savedDeck.special_card_ids) {
    const result = deck.addSpecialCard(findCard(faction.getNeutrals(), cardId));
    if (result !== 'ADDED') throw new InvalidDeckException(cardId);
  }
  return deck;
};

const isPlayable = (savedDeck: DBUserFactionDeck): boolean => {
  try {
    return buildDeck(savedDeck).isValid();
  } catch {
    return false;
  }
};

export class UserFactionDeckService {
  private get repository(): UserFactionDeckRepository {
    return getRepositories().decks;
  }

  async getUserFactionDeck(userId: string, factionId: string): Promise<DBUserFactionDeck | null> {
    return this.repository.findByUserIdAndFactionId(userId, factionId);
  }

  async getOrCreateUserFactionDeck(userId: string, factionId: string): Promise<DBUserFactionDeck> {
    const existingDeck = await this.repository.findByUserIdAndFactionId(userId, factionId);

    if (existingDeck) {
      return existingDeck;
    }

    findFaction(factionId);

    // Create empty deck if it doesn't exist
    const newDeck: DBUserFactionDeck = {
      user_id: userId,
      faction_id: factionId,
      leader_card_id: null,
      unit_card_ids: [],
      special_card_ids: [],
      is_valid: false,
    };
    return this.repository.create(newDeck);
  }

  async getUserFactionDecks(userId: string): Promise<DBUserFactionDeck[]> {
    return this.repository.findAllByUserId(userId);
  }

  async updateUserFactionDeck(deck: DBUserFactionDeck): Promise<DBUserFactionDeck> {
    return this.repository.update({ ...deck, is_valid: buildDeck(deck).isValid() });
  }

  async deleteUserFactionDeck(userId: string, factionId: string): Promise<boolean> {
    return this.repository.delete(userId, factionId);
  }

  async deleteAllUserFactionDecks(userId: string): Promise<number> {
    return this.repository.deleteAllByUserId(userId);
  }

  async hasValidDeck(userId: string, factionId: string): Promise<boolean> {
    const deck = await this.repository.findByUserIdAndFactionId(userId, factionId);
    return deck !== null && isPlayable(deck);
  }
}
