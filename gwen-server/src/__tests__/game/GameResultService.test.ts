import { Datapack, Deck, Game, Player, THE_WITCHER_DATAPACK } from 'gwen-common';
import type { GameWithMetadata } from '../../features/game/services/GameManager';
import { GameResultService } from '../../features/game/services/GameResultService';
import { GameService } from '../../features/game/services/GameService';
import { getRepositories, switchToInMemoryRepositories } from '../../persistence/repositories';

const createPlayer = (userId: string) => {
  const [faction] = new Datapack(THE_WITCHER_DATAPACK).getFactions();
  return new Player(userId, new Deck(faction.getId(), faction.getLeaders()[0]));
};

const createUser = async (username: string) => {
  const email = `${username}@example.com`;
  const user = { username, email, password: 'hash', bio: '', elo: 1200 };
  return (await getRepositories().users.save(user))._id!.toString();
};

const databaseError = new Error('Connection lost');

describe('GameResultService', () => {
  const gameService = new GameService();
  let service: GameResultService;
  let winnerId: string;
  let loserId: string;
  let endedGame: GameWithMetadata;

  const savedElo = async () => {
    const { users } = getRepositories();
    return [(await users.findById(winnerId))?.elo, (await users.findById(loserId))?.elo];
  };

  beforeEach(async () => {
    switchToInMemoryRepositories();
    service = new GameResultService(gameService);
    winnerId = await createUser('winner');
    loserId = await createUser('loser');

    const metadata = await gameService.createGame(winnerId, 'deck', loserId, 'deck');
    const game = new Game(createPlayer(winnerId), createPlayer(loserId));
    game.resign(loserId);
    endedGame = { metadata, game };
  });

  it('should count a game once when both players ask for the result together', async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, () => service.saveOnce(endedGame)),
    );

    expect(await savedElo()).toEqual([1216, 1184]);
    expect(new Set(results).size).toBe(1);
  });

  it('should always give the same ELO for a game', async () => {
    const expected = {
      [winnerId]: { elo: 1216, change: 16 },
      [loserId]: { elo: 1184, change: -16 },
    };

    expect(await service.saveOnce(endedGame)).toEqual(expected);
    expect(await service.saveOnce(endedGame)).toEqual(expected);
  });

  it('should save the winner', async () => {
    await service.saveOnce(endedGame);

    expect(await gameService.getGame(endedGame.metadata._id!.toString())).toMatchObject({
      status: 'FINISHED',
      winner_id: winnerId,
      elo_applied: true,
    });
  });

  it('should not count a game twice when the database fails halfway', async () => {
    const { users } = getRepositories();
    const updateElo = users.updateElo.bind(users);
    jest
      .spyOn(users, 'updateElo')
      .mockImplementationOnce(updateElo)
      .mockRejectedValueOnce(databaseError);

    await expect(service.saveOnce(endedGame)).rejects.toBe(databaseError);
    expect(await savedElo()).toEqual([1216, 1200]);

    await service.saveOnce(endedGame);
    expect(await savedElo()).toEqual([1216, 1184]);
  });
});
