import { GwenConfig } from 'gwen-common';
import { FactionNotFoundException } from '../../features/auth/exceptions/FactionNotFoundException';
import { InvalidDeckException } from '../../features/auth/exceptions/InvalidDeckException';
import type { DBUserFactionDeck } from '../../features/auth/model/DBUserFactionDeck';
import { UserFactionDeckService } from '../../features/auth/services/UserFactionDeckService';
import { getRepositories, switchToInMemoryRepositories } from '../../persistence/repositories';

const USER_ID = 'alice';
const [faction, otherFaction] = GwenConfig.getCurrentDatapack().getFactions();
const FACTION_ID = faction.getId();

const idsOf = (cards: { getId(): string }[]) => cards.map((card) => card.getId());
const unitIds = idsOf(faction.getUnits());
const specialIds = idsOf(faction.getNeutrals());
const cardOfAnotherFaction = idsOf(otherFaction.getUnits()).find((id) => !unitIds.includes(id))!;

const validDeck: DBUserFactionDeck = {
  user_id: USER_ID,
  faction_id: FACTION_ID,
  leader_card_id: faction.getLeaders()[0].getId(),
  unit_card_ids: unitIds.slice(0, 25),
  special_card_ids: specialIds.slice(0, 10),
  is_valid: false,
};

const forbiddenChanges: [string, Partial<DBUserFactionDeck>][] = [
  ['an unknown unit', { unit_card_ids: ['fake'] }],
  ['the same unit twice', { unit_card_ids: [unitIds[0], unitIds[0]] }],
  ['a unit of another faction', { unit_card_ids: [cardOfAnotherFaction] }],
  ['a special card among the units', { unit_card_ids: [specialIds[0]] }],
  ['an unknown special card', { special_card_ids: ['fake'] }],
  ['the same special card twice', { special_card_ids: [specialIds[0], specialIds[0]] }],
  ['too many special cards', { special_card_ids: specialIds.slice(0, 11) }],
  ['an unknown leader', { leader_card_id: 'fake' }],
  ['the leader of another faction', { leader_card_id: otherFaction.getLeaders()[0].getId() }],
];

describe('UserFactionDeckService', () => {
  const service = new UserFactionDeckService();

  beforeEach(async () => {
    switchToInMemoryRepositories();
    await service.getOrCreateUserFactionDeck(USER_ID, FACTION_ID);
  });

  it('should save a deck that can be played', async () => {
    const savedDeck = await service.updateUserFactionDeck(validDeck);

    expect(savedDeck.is_valid).toBe(true);
    expect(await service.hasValidDeck(USER_ID, FACTION_ID)).toBe(true);
  });

  it.each([
    ['without a leader', { leader_card_id: null }],
    ['with too few units', { unit_card_ids: unitIds.slice(0, 24) }],
  ])('should save a deck %s but not let it play', async (_case, changes) => {
    const savedDeck = await service.updateUserFactionDeck({ ...validDeck, ...changes });

    expect(savedDeck.is_valid).toBe(false);
    expect(await service.hasValidDeck(USER_ID, FACTION_ID)).toBe(false);
  });

  it.each(forbiddenChanges)('should refuse %s', async (_case, changes) => {
    await service.updateUserFactionDeck(validDeck);

    await expect(service.updateUserFactionDeck({ ...validDeck, ...changes })).rejects.toThrow(
      InvalidDeckException,
    );

    expect(await service.getUserFactionDeck(USER_ID, FACTION_ID)).toMatchObject({
      unit_card_ids: validDeck.unit_card_ids,
      special_card_ids: validDeck.special_card_ids,
      leader_card_id: validDeck.leader_card_id,
    });
  });

  it('should not let a forbidden deck saved earlier play', async () => {
    const unit_card_ids = Array<string>(25).fill(unitIds[0]);
    await getRepositories().decks.update({ ...validDeck, unit_card_ids, is_valid: true });

    expect(await service.hasValidDeck(USER_ID, FACTION_ID)).toBe(false);
  });

  it('should not create a deck for an unknown faction', async () => {
    await expect(service.getOrCreateUserFactionDeck(USER_ID, 'fake')).rejects.toThrow(
      FactionNotFoundException,
    );

    expect(await service.getUserFactionDecks(USER_ID)).toHaveLength(1);
  });
});
