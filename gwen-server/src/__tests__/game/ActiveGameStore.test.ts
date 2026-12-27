import { Deck, Game, GwenConfig, Player } from 'gwen-common';
import { ActiveGame } from '../../features/game/services/ActiveGame';
import { ActiveGameStore } from '../../features/game/services/ActiveGameStore';
import { GameService } from '../../features/game/services/GameService';
import { getRepositories, switchToInMemoryRepositories } from '../../persistence/repositories';

const [faction] = GwenConfig.getCurrentDatapack().getFactions();
const ELEVEN_MINUTES_MS = 11 * 60 * 1000;

const createPlayer = (userId: string) => {
  const deck = new Deck(faction.getId(), faction.getLeaders()[0]);
  deck.setDrawPile(faction.getUnits());
  deck.drawCards(10);
  return new Player(userId, deck);
};

describe('ActiveGameStore', () => {
  let store: ActiveGameStore;

  const startGame = async () => {
    const metadata = await new GameService().createGame('alice', 'deck', 'bob', 'deck');
    const gameId = metadata._id!.toString();
    const activeGame = new ActiveGame(
      metadata,
      new Game(createPlayer('alice'), createPlayer('bob')),
    );
    store.add(gameId, activeGame);
    activeGame.game.startRound();
    await activeGame.save();
    return { gameId, activeGame };
  };

  const letTimePass = (delayMs: number) => {
    const now = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(now + delayMs);
  };

  beforeEach(() => {
    switchToInMemoryRepositories();
    store = new ActiveGameStore();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should find a running game after a restart', async () => {
    const { gameId, activeGame } = await startGame();
    activeGame.game.passTurn('alice');
    await activeGame.save();

    const storeAfterRestart = new ActiveGameStore();
    const restoredGame = await storeAfterRestart.find(gameId);

    expect(restoredGame).not.toBe(activeGame);
    expect(restoredGame?.game.toSnapshot()).toEqual(activeGame.game.toSnapshot());
  });

  it('should give the same game to players who come back together', async () => {
    const { gameId } = await startGame();
    const storeAfterRestart = new ActiveGameStore();

    const restoredGames = await Promise.all([
      storeAfterRestart.find(gameId),
      storeAfterRestart.find(gameId),
    ]);

    expect(restoredGames[0]).toBeDefined();
    expect(restoredGames[0]).toBe(restoredGames[1]);
  });

  it('should find nothing for an unknown game or a game without a saved state', async () => {
    const { _id } = await new GameService().createGame('alice', 'deck', 'bob', 'deck');

    expect(await store.find('unknown')).toBeUndefined();
    expect(await store.find(_id!.toString())).toBeUndefined();
  });

  it('should release an idle game from memory and load it again on demand', async () => {
    const { gameId, activeGame } = await startGame();

    letTimePass(ELEVEN_MINUTES_MS);
    await startGame();
    const reloadedGame = await store.find(gameId);

    expect(reloadedGame).toBeDefined();
    expect(reloadedGame).not.toBe(activeGame);
  });

  it('should keep a game in memory while someone uses it', async () => {
    const { gameId, activeGame } = await startGame();

    letTimePass(ELEVEN_MINUTES_MS);
    await store.find(gameId);
    await startGame();

    expect(await store.find(gameId)).toBe(activeGame);
  });

  describe('when the database fails', () => {
    beforeEach(() => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
    });

    it('should keep the move and save it on the next request', async () => {
      const { gameId, activeGame } = await startGame();
      const { games } = getRepositories();
      jest.spyOn(games, 'update').mockRejectedValueOnce(new Error('Connection lost'));

      activeGame.game.passTurn('alice');
      await activeGame.save();
      expect(activeGame.isSaved()).toBe(false);

      await activeGame.save();
      expect((await games.findById(gameId))?.state?.player1.player.hasPassed).toBe(true);
    });

    it('should not release an idle game that is not saved', async () => {
      const { gameId, activeGame } = await startGame();
      jest.spyOn(getRepositories().games, 'update').mockRejectedValueOnce(new Error('Lost'));
      activeGame.game.passTurn('alice');
      await activeGame.save();

      letTimePass(ELEVEN_MINUTES_MS);
      await startGame();

      expect(await store.find(gameId)).toBe(activeGame);
    });
  });

  it('should only write to the database when the game changed', async () => {
    const { activeGame } = await startGame();
    const update = jest.spyOn(getRepositories().games, 'update');

    await Promise.all([activeGame.save(), activeGame.save()]);
    expect(update).not.toHaveBeenCalled();

    activeGame.game.passTurn('alice');
    await activeGame.save();
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('should keep the latest move when a slow save is still running', async () => {
    const { gameId, activeGame } = await startGame();
    const { games } = getRepositories();
    const update = games.update.bind(games);
    jest.spyOn(games, 'update').mockImplementationOnce(async (id, changes) => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return update(id, changes);
    });

    activeGame.game.passTurn('alice');
    const slowSave = activeGame.save();
    await Promise.resolve();
    activeGame.game.resign('bob');
    await Promise.all([slowSave, activeGame.save()]);

    expect((await games.findById(gameId))?.state?.phase).toBe('END');
  });
});
