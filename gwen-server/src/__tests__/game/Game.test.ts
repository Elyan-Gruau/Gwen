import {
  Datapack,
  Deck,
  Game,
  GameResult,
  Player,
  THE_WITCHER_DATAPACK,
  UnitCard,
} from 'gwen-common';

const PLAYER_1 = 'player-1';
const PLAYER_2 = 'player-2';

const createPlayer = (userId: string): Player => {
  const [faction] = new Datapack(THE_WITCHER_DATAPACK).getFactions();
  const deck = new Deck(faction.getId(), faction.getLeaders()[0]);
  deck.setDrawPile(faction.getPlayableCards().filter((card) => card instanceof UnitCard));
  deck.drawCards(10);
  return new Player(userId, deck);
};

const playAnyCard = (game: Game, userId: string) => {
  const player = game.getPlayers().find((p) => p.getUserId() === userId)!;
  const card = player.getDeck().getHand()[0] as UnitCard;
  const range = card.getRanges()[0];
  game.placeCard(userId, card.getId(), range === 'AGILE' ? 'MELEE' : range);
};

describe('Game', () => {
  let game: Game;

  beforeEach(() => {
    game = new Game(createPlayer(PLAYER_1), createPlayer(PLAYER_2));
    game.startRound();
  });

  describe('skipTurn', () => {
    it('should give the turn to the opponent without passing the round', () => {
      game.skipTurn(PLAYER_1);

      expect(game.getCurrentPlayerTurnUserId()).toBe(PLAYER_2);
      expect(game.hasPlayerPassed(PLAYER_1)).toBe(false);
      expect(game.getPhase()).toBe('PLAY_CARDS');
    });

    it('should end the round when the opponent has already passed', () => {
      game.passTurn(PLAYER_1);

      game.skipTurn(PLAYER_2);

      expect(game.getPhase()).toBe('REDRAW');
      expect(game.getCurrentRound()).toBe(2);
    });

    it('should do nothing when it is not the turn of the player', () => {
      game.skipTurn(PLAYER_2);

      expect(game.getCurrentPlayerTurnUserId()).toBe(PLAYER_1);
    });
  });

  describe('startRound', () => {
    it('should keep the turn and the passes when the round is already running', () => {
      game.passTurn(PLAYER_1);
      const turnStartedAt = game.getTurnStartedAt();

      game.startRound();

      expect(game.getCurrentPlayerTurnUserId()).toBe(PLAYER_2);
      expect(game.hasPlayerPassed(PLAYER_1)).toBe(true);
      expect(game.getTurnStartedAt()).toBe(turnStartedAt);
    });

    it('should let the winner of the last round start the next one', () => {
      game.skipTurn(PLAYER_1);
      playAnyCard(game, PLAYER_2);
      game.passTurn(PLAYER_1);
      game.passTurn(PLAYER_2);

      game.startRound();

      expect(game.getPhase()).toBe('PLAY_CARDS');
      expect(game.getCurrentPlayerTurnUserId()).toBe(PLAYER_2);
      expect(game.hasPlayerPassed(PLAYER_1)).toBe(false);
      expect(game.hasPlayerPassed(PLAYER_2)).toBe(false);
    });

    it('should be refused once the game is over', () => {
      game.resign(PLAYER_1);

      expect(() => game.startRound()).toThrow('Cannot start round during phase: END');
    });
  });

  describe('a player without cards', () => {
    const playWholeHand = (userId: string) => {
      while (game.getPhase() === 'PLAY_CARDS') {
        playAnyCard(game, userId);
        game.autoPassIfNoCards(userId);
      }
    };

    it('should pass as soon as the next round starts', () => {
      game.passTurn(PLAYER_1);
      playWholeHand(PLAYER_2);

      game.startRound();

      expect(game.hasPlayerPassed(PLAYER_2)).toBe(true);
      expect(game.hasPlayerPassed(PLAYER_1)).toBe(false);
      expect(game.getCurrentPlayerTurnUserId()).toBe(PLAYER_1);
    });

    it('should end the game when the opponent has no cards either', () => {
      while (game.getPhase() === 'PLAY_CARDS') {
        playAnyCard(game, game.getCurrentPlayerTurnUserId()!);
        game.getPlayers().forEach((player) => game.autoPassIfNoCards(player.getUserId()));
      }

      game.startRound();

      expect(game.getPhase()).toBe('END');
    });
  });

  describe('last round', () => {
    it('should be empty before the end of the first round', () => {
      expect(game.getLastRoundNumber()).toBeNull();
    });

    it('should keep its number and scores once the board is cleared', () => {
      playAnyCard(game, PLAYER_1);
      const score = game.getPlayer1Rows().getScore();
      game.passTurn(PLAYER_2);
      game.passTurn(PLAYER_1);

      expect(score).toBeGreaterThan(0);
      expect(game.getPlayer1Rows().getScore()).toBe(0);
      expect(game.getLastRoundNumber()).toBe(1);
      expect(game.getLastRoundScore(PLAYER_1)).toBe(score);
      expect(game.getLastRoundScore(PLAYER_2)).toBe(0);
    });
  });

  describe('getWinnerId', () => {
    it('should be empty until a player wins', () => {
      expect(game.getWinnerId()).toBeNull();

      game.resign(PLAYER_1);

      expect(game.getWinnerId()).toBe(PLAYER_2);
    });

    it('should be empty after a draw', () => {
      for (const player of [PLAYER_1, PLAYER_2, PLAYER_1, PLAYER_2]) {
        game.startRound();
        game.passTurn(player);
      }

      expect(game.getPhase()).toBe('END');
      expect(game.getWinnerId()).toBeNull();
    });
  });

  describe('endRound', () => {
    it('should be refused while a player can still play', () => {
      game.passTurn(PLAYER_1);

      expect(() => game.endRound()).toThrow('Cannot end round before both players have passed');
      expect(game.getPhase()).toBe('PLAY_CARDS');
    });

    it('should be refused between two rounds', () => {
      game.passTurn(PLAYER_1);
      game.passTurn(PLAYER_2);

      expect(() => game.endRound()).toThrow();
      expect(game.getPlayer1().getGems()).toBe(1);
      expect(game.getPlayer2().getGems()).toBe(1);
    });
  });

  describe('resign', () => {
    it('should make the opponent win', () => {
      game.resign(PLAYER_1);

      expect(game.getPhase()).toBe('END');
      expect(game.getGameResult(PLAYER_1)).toBe(GameResult.LOSS);
      expect(game.getGameResult(PLAYER_2)).toBe(GameResult.WIN);
    });

    it('should not change the result of a finished game', () => {
      game.resign(PLAYER_1);

      expect(() => game.resign(PLAYER_2)).toThrow('Cannot resign: the game is already over');
      expect(game.getGameResult(PLAYER_1)).toBe(GameResult.LOSS);
      expect(game.getGameResult(PLAYER_2)).toBe(GameResult.WIN);
    });
  });
});
