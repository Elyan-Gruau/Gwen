import { Datapack, Deck, Game, Player, THE_WITCHER_DATAPACK } from 'gwen-common';
import type { DBGame } from '../../features/game/model/DBGame';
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
  let endedGame: { metadata: DBGame; game: Game };

  const savedElo = async () => {
    const { users } = getRepositories();
    return [(await users.findById(winnerId))?.elo, (await users.findById(loserId))?.elo];
  };

  const reloadAfterRestart = async () => {
    service = new GameResultService(gameService);
    const metadata = await gameService.getGame(endedGame.metadata._id!.toString());
    endedGame = { ...endedGame, metadata: metadata! };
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

  it('should give the same ELO after a restart without counting the game again', async () => {
    const result = await service.saveOnce(endedGame);
    await getRepositories().users.updateElo(winnerId, 1300);

    await reloadAfterRestart();

    expect(await service.saveOnce(endedGame)).toEqual(result);
    expect(await savedElo()).toEqual([1300, 1184]);
  });

  it('should finish counting a game when the server stopped halfway', async () => {
    const { users } = getRepositories();
    const updateElo = users.updateElo.bind(users);
    jest
      .spyOn(users, 'updateElo')
      .mockImplementationOnce(updateElo)
      .mockRejectedValueOnce(databaseError);
    await expect(service.saveOnce(endedGame)).rejects.toBe(databaseError);

    await reloadAfterRestart();
    await service.saveOnce(endedGame);

    expect(await savedElo()).toEqual([1216, 1184]);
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
