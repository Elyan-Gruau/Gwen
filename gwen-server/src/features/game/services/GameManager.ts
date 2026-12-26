import { Game, Player, Deck, GwenConfig, shuffle } from 'gwen-common';
import type { DBGame } from '../model/DBGame';
import { GameNotFoundException } from '../exceptions/GameNotFoundException.js';
import type { UserFactionDeckService } from '../../auth/services/UserFactionDeckService.js';
import { ActiveGame } from './ActiveGame.js';
import { ActiveGameStore } from './ActiveGameStore.js';

export class GameManager {
  private static instance: GameManager;
  private readonly activeGames = new ActiveGameStore();
  private userFactionDeckService: UserFactionDeckService | null = null;

  private constructor() {}

  public static getInstance(): GameManager {
    if (!GameManager.instance) {
      GameManager.instance = new GameManager();
    }
    return GameManager.instance;
  }

  public setUserFactionDeckService(service: UserFactionDeckService): void {
    this.userFactionDeckService = service;
  }

  getUserFactionDeckService() {
    const maybeFactionDeckService = this.userFactionDeckService;
    if (!maybeFactionDeckService) {
      throw new Error('UserFactionDeckService not set on GameManager');
    }
    return maybeFactionDeckService;
  }

  public async findActiveGameOfPlayer(
    gameId: string,
    userId: string,
  ): Promise<ActiveGame | undefined> {
    const activeGame = await this.activeGames.find(gameId);
    return activeGame?.hasPlayer(userId) ? activeGame : undefined;
  }

  public async getActiveGameOfPlayer(gameId: string, userId: string): Promise<ActiveGame> {
    const activeGame = await this.findActiveGameOfPlayer(gameId, userId);
    if (!activeGame) {
      throw new GameNotFoundException(gameId);
    }
    return activeGame;
  }

  public async activateGame(game: DBGame, player1: Player, player2: Player): Promise<ActiveGame> {
    if (!game._id) {
      throw new Error('Game must have an _id to be activated');
    }

    const activeGame = new ActiveGame(game, new Game(player1, player2));
    this.activeGames.add(game._id.toString(), activeGame);
    await activeGame.save();
    return activeGame;
  }

  async initializePlayer(playerId: string, selected_faction_id: string): Promise<Player> {
    // Fetch the player's selected deck from the database
    const selected_deck = await this.getUserFactionDeckService().getUserFactionDeck(
      playerId,
      selected_faction_id,
    );

    if (!selected_deck) {
      throw new Error(
        'Unable to fetch selected deck for user ' +
          playerId +
          ' with faction id ' +
          selected_faction_id,
      );
    }
    const datapackCardIndex = GwenConfig.getCurrentDatapackCardIndex();

    const cards = selected_deck.unit_card_ids.map((id) => {
      return datapackCardIndex.findPlayableCardById(id);
    });

    if (!selected_deck.leader_card_id) {
      throw new Error('Leader id not defined ');
    }

    const leaderId = selected_deck.leader_card_id;
    const leaderCard = datapackCardIndex.findLeaderCardById(leaderId);

    if (!leaderCard) {
      throw new Error(`Leader card with id ${leaderId} not found.`);
    }

    // Shuffle the cards
    shuffle(cards);

    const deck = new Deck(selected_deck.faction_id, leaderCard);
    deck.setDrawPile(cards);

    const player = new Player(playerId, deck);
    player.setDeck(deck);

    // Draw 10 cards to fill the initial cards
    deck.drawCards(10);

    return player;
  }
}
