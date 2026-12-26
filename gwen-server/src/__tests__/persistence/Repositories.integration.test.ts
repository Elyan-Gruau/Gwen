import os from 'node:os';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Deck, Game, GwenConfig, Player } from 'gwen-common';
import type { DBUser } from '../../features/auth/model/DBUser';
import type { DBUserFactionDeck } from '../../features/auth/model/DBUserFactionDeck';
import type { DBGame } from '../../features/game/model/DBGame';
import {
  createInMemoryRepositories,
  createMongoRepositories,
} from '../../persistence/repositories';

const UNKNOWN_ID = '000000000000000000000000';

const aUser = (username: string): DBUser => ({
  username,
  email: `${username}@example.com`,
  password: 'hash',
  bio: '',
  elo: 1200,
});

const aDeck = (faction_id: string): DBUserFactionDeck => ({
  user_id: 'alice',
  faction_id,
  leader_card_id: null,
  unit_card_ids: [],
  special_card_ids: [],
  is_valid: false,
});

const aGame = (createdAt: string, changes: Partial<DBGame> = {}): DBGame => ({
  player1_id: 'alice',
  player1_selected_deck_id: 'deck',
  player2_id: 'bob',
  player2_selected_deck_id: 'deck',
  status: 'FINISHED',
  created_at: new Date(createdAt),
  ...changes,
});

const createPlayer = (userId: string) => {
  const [faction] = GwenConfig.getCurrentDatapack().getFactions();
  const deck = new Deck(faction.getId(), faction.getLeaders()[0]);
  deck.setDrawPile(faction.getUnits());
  deck.drawCards(10);
  return new Player(userId, deck);
};

const idOf = (document: { _id?: { toString(): string } }) => document._id!.toString();

describe.each([
  ['MongoDB', createMongoRepositories],
  ['memory', createInMemoryRepositories],
])('Repositories in %s', (storage, createRepositories) => {
  let mongoServer: MongoMemoryServer | undefined;
  let repositories: ReturnType<typeof createRepositories>;

  beforeAll(async () => {
    if (storage !== 'MongoDB') return;
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri(), { runtimeAdapters: { os } });
    await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  });

  beforeEach(async () => {
    repositories = createRepositories();
    if (mongoServer) {
      await Promise.all(Object.values(mongoose.models).map((model) => model.deleteMany({})));
    }
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer?.stop();
  });

  describe('users', () => {
    it('should find a saved user in every way', async () => {
      const { users } = repositories;
      const id = idOf(await users.save(aUser('alice')));

      expect(await users.findById(id)).toMatchObject({ username: 'alice', favorite_deck: null });
      expect(await users.findByEmail('alice@example.com')).toMatchObject({ username: 'alice' });
      expect(await users.findByUsername('alice')).toMatchObject({ elo: 1200 });
      expect(await users.existsById(id)).toBe(true);
      expect(await users.existsByUsername('alice')).toBe(true);
      expect(await users.existsByEmail('alice@example.com')).toBe(true);
    });

    it('should find nothing for an unknown user', async () => {
      const { users } = repositories;

      expect(await users.findById(UNKNOWN_ID)).toBeNull();
      expect(await users.findById('not-an-id')).toBeNull();
      expect(await users.findByUsername('nobody')).toBeNull();
      expect(await users.existsById(UNKNOWN_ID)).toBe(false);
      await expect(users.updateElo(UNKNOWN_ID, 1300)).rejects.toThrow('User not found');
    });

    it('should refuse a username or an email that is already used', async () => {
      const { users } = repositories;
      await users.save(aUser('alice'));

      await expect(users.save({ ...aUser('alice'), email: 'new@example.com' })).rejects.toThrow();
      await expect(users.save({ ...aUser('alice'), username: 'new' })).rejects.toThrow();
    });

    it('should update a user without changing the objects already read', async () => {
      const { users } = repositories;
      const savedUser = await users.save(aUser('alice'));

      await users.update({ ...savedUser, favorite_deck: 'nilfgaard' });
      const updatedUser = await users.updateElo(idOf(savedUser), 1300);

      expect(updatedUser).toMatchObject({ favorite_deck: 'nilfgaard', elo: 1300 });
      expect(savedUser).toMatchObject({ favorite_deck: null, elo: 1200 });
    });

    it('should search users by prefix, page by page', async () => {
      const { users } = repositories;
      for (const username of ['alice', 'Alicia', 'bob', 'alina']) {
        await users.save(aUser(username));
      }

      const page = await users.findByUsernameStartingWith('ALI', { page: 1, limit: 2 });

      expect(page.totalElements).toBe(3);
      expect(page.content.map(({ username }) => username)).toEqual(['alina']);
    });

    it('should delete a user', async () => {
      const { users } = repositories;
      const id = idOf(await users.save(aUser('alice')));

      await users.deleteById(id);

      expect(await users.findById(id)).toBeNull();
    });
  });

  describe('decks', () => {
    it('should store one deck per faction', async () => {
      const { decks } = repositories;
      await decks.create(aDeck('scoiatael'));
      await decks.create(aDeck('nilfgaard'));

      await expect(decks.create(aDeck('nilfgaard'))).rejects.toThrow();
      const factions = (await decks.findAllByUserId('alice')).map((deck) => deck.faction_id);
      expect(factions).toEqual(['nilfgaard', 'scoiatael']);
      expect(await decks.findAllByUserId('bob')).toEqual([]);
    });

    it('should update a deck', async () => {
      const { decks } = repositories;
      const deck = await decks.create(aDeck('nilfgaard'));

      await decks.update({ ...deck, leader_card_id: 'emhyr', unit_card_ids: ['a', 'a', 'b'] });

      expect(await decks.findByUserIdAndFactionId('alice', 'nilfgaard')).toMatchObject({
        leader_card_id: 'emhyr',
        unit_card_ids: ['a', 'a', 'b'],
      });
      await expect(decks.update(aDeck('unknown'))).rejects.toThrow('Failed to update deck');
    });

    it('should delete decks', async () => {
      const { decks } = repositories;
      await decks.create(aDeck('nilfgaard'));
      await decks.create(aDeck('scoiatael'));
      await decks.create(aDeck('monsters'));

      expect(await decks.delete('alice', 'nilfgaard')).toBe(true);
      expect(await decks.delete('alice', 'nilfgaard')).toBe(false);
      expect(await decks.deleteAllByUserId('alice')).toBe(2);
    });
  });

  describe('games', () => {
    it('should list the finished games of a player, latest first', async () => {
      const { games } = repositories;
      await games.save(aGame('2026-01-01', { winner_id: 'first' }));
      await games.save(aGame('2026-01-03', { winner_id: 'third' }));
      await games.save(aGame('2026-01-02', { winner_id: 'second', status: 'ABANDONED' }));
      await games.save(aGame('2026-01-04', { status: 'ACTIVE' }));
      await games.save(aGame('2026-01-05', { player1_id: 'carol' }));

      const firstPage = await games.findByPlayerId('alice', { page: 0, limit: 2 });
      const secondPage = await games.findByPlayerId('alice', { page: 1, limit: 2 });

      expect(firstPage.total).toBe(3);
      expect(firstPage.content.map((game) => game.winner_id)).toEqual(['third', 'second']);
      expect(secondPage.content.map((game) => game.winner_id)).toEqual(['first']);
    });

    it('should find nothing for an unknown game', async () => {
      const { games } = repositories;

      expect(await games.findById(UNKNOWN_ID)).toBeNull();
      expect(await games.findById('not-an-id')).toBeNull();
    });

    it('should keep the state and the ELO of a game', async () => {
      const { games } = repositories;
      const id = idOf(await games.save(aGame('2026-01-01', { status: 'ACTIVE' })));
      const players = [createPlayer('alice'), createPlayer('bob')] as const;
      const state = new Game(...players).toSnapshot();
      const elo_by_user_id = { alice: { elo: 1216, change: 16 }, bob: { elo: 1184, change: -16 } };

      await games.update(id, { state });
      await games.update(id, { elo_by_user_id });

      const game = await games.findById(id);
      expect(game?.state).toEqual(state);
      expect(game?.elo_by_user_id).toEqual(elo_by_user_id);
    });

    it('should update a game', async () => {
      const { games } = repositories;
      const id = idOf(await games.save(aGame('2026-01-01', { status: 'ACTIVE' })));

      expect(await games.findById(id)).toMatchObject({ winner_id: null, elo_applied: false });
      const result = { status: 'FINISHED', winner_id: 'alice', elo_applied: true } as const;
      await games.update(id, result);

      expect(await games.findById(id)).toMatchObject(result);
      expect(await games.update(UNKNOWN_ID, { status: 'FINISHED' })).toBeNull();
    });
  });
});
