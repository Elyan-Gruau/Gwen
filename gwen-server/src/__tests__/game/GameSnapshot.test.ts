import { Deck, Game, GwenConfig, Player, type RangeType, type UnitCard } from 'gwen-common';

const RANGES: RangeType[] = ['MELEE', 'RANGED', 'SIEGE'];
const cardIndex = GwenConfig.getCurrentDatapackCardIndex();
const factions = GwenConfig.getCurrentDatapack().getFactions();

const createPlayer = (userId: string, faction: (typeof factions)[number]) => {
  const deck = new Deck(faction.getId(), faction.getLeaders()[0]);
  deck.setDrawPile(faction.getUnits());
  deck.drawCards(10);
  return new Player(userId, deck);
};

const saveAndRestore = (game: Game) =>
  Game.fromSnapshot(JSON.parse(JSON.stringify(game.toSnapshot())), cardIndex);

const placeFirstCard = (game: Game, userId: string) => {
  const player = game.getPlayers().find((candidate) => candidate.getUserId() === userId)!;
  const card = player.getDeck().getHand()[0] as UnitCard;
  const range = RANGES.find((candidate) => card.canBePlacedOn(candidate))!;
  game.placeCard(userId, card.getId(), range);
  game.autoPassIfNoCards(userId);
};

const playNextMove = (game: Game, moveNumber: number) => {
  const userId = game.getCurrentPlayerTurnUserId();
  if (game.getPhase() !== 'PLAY_CARDS' || !userId) {
    game.startRound();
  } else if (moveNumber % 7 === 6) {
    game.passTurn(userId);
  } else {
    placeFirstCard(game, userId);
  }
};

describe('Game snapshot', () => {
  let game: Game;

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-01-01T12:00:00Z') });
    game = new Game(createPlayer('alice', factions[0]), createPlayer('bob', factions[1]));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('should restore the same game after every move until the end', () => {
    const seenPhases = new Set<string>();

    for (let moveNumber = 0; !game.isGameEnded(); moveNumber++) {
      playNextMove(game, moveNumber);
      seenPhases.add(game.getPhase());
      game.getAllPlayerRows().forEach((rows) => rows.updateScore());

      expect({ ...saveAndRestore(game), turnStartedAt: null }).toEqual({
        ...game,
        turnStartedAt: null,
      });
    }

    expect([...seenPhases]).toEqual(['PLAY_CARDS', 'REDRAW', 'END']);
  });

  it('should restore a game that ended with a resignation', () => {
    game.startRound();
    game.resign('bob');

    const restoredGame = saveAndRestore(game);

    expect(restoredGame.getPhase()).toBe('END');
    expect(restoredGame.getWinnerId()).toBe('alice');
  });

  it('should give a full turn to the current player', () => {
    game.startRound();
    const snapshot = game.toSnapshot();
    jest.setSystemTime(new Date('2026-01-01T13:00:00Z'));

    const restoredGame = Game.fromSnapshot(snapshot, cardIndex);

    expect(restoredGame.getCurrentPlayerTurnUserId()).toBe('alice');
    expect(restoredGame.getTurnStartedAt()).toEqual(new Date('2026-01-01T13:00:00Z'));
  });

  it('should not change when the game goes on', () => {
    game.startRound();
    const snapshot = game.toSnapshot();
    const savedSnapshot = JSON.stringify(snapshot);

    placeFirstCard(game, 'alice');

    expect(JSON.stringify(snapshot)).toBe(savedSnapshot);
  });
});
