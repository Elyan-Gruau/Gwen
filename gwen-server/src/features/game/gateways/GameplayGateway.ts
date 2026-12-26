import type { Server, Socket } from 'socket.io';
import type { Game, PlayCardRequest, PlayCardResponse } from 'gwen-common';
import { GAMEPLAY_EVENTS } from 'gwen-common';
import { GameManager } from '../services/GameManager.js';
import { GameMapper } from '../mappers/GameMapper';

export class GameplayGateway {
  private gameManager: GameManager;

  constructor(private io: Server) {
    this.gameManager = GameManager.getInstance();
    this.setupListeners();
  }

  private setupListeners() {
    // Hook into existing connections (from matchmaking)
    this.io.on('connection', (socket: Socket) => {
      console.log(`Socket connected for gameplay: ${socket.id}`);

      socket.on('gameplay:join-game', async (data?: { gameId?: unknown }) => {
        await this.handleJoinGame(socket, data?.gameId);
      });

      // Handle play card action
      socket.on(GAMEPLAY_EVENTS.PLAY_CARD, async (request: PlayCardRequest) => {
        await this.handlePlayCard(socket, request);
      });

      // Handle disconnect
      socket.on('disconnect', () => {
        console.log(`Gameplay socket disconnected: ${socket.id}`);
      });
    });
  }

  private async handleJoinGame(socket: Socket, gameId: unknown) {
    if (typeof gameId !== 'string') return;

    try {
      const game = await this.gameManager.findActiveGameOfPlayer(gameId, socket.data.userId);
      if (!game || !socket.connected) return;

      await socket.join(`game:${gameId}`);
      console.log(`Socket ${socket.id} joined game ${gameId}`);
    } catch (error) {
      console.error('Error joining game:', error);
    }
  }

  private async handlePlayCard(socket: Socket, request: PlayCardRequest) {
    try {
      const { gameId, cardId, rowType } = request;
      const { userId } = socket.data;
      const activeGame = await this.gameManager.getActiveGameOfPlayer(gameId, userId);
      const { game } = activeGame;

      game.placeCard(userId, cardId, rowType);
      game.getPlayers().forEach((player) => game.autoPassIfNoCards(player.getUserId()));
      await activeGame.save();

      this.respondToPlayCard(socket, { success: true, message: 'Card played successfully' });
      await this.broadcastGameState(gameId, game);
    } catch (error) {
      console.error('Error handling play card:', error);
      this.respondToPlayCard(socket, {
        success: false,
        message: error instanceof Error ? error.message : 'Server error',
      });
    }
  }

  private respondToPlayCard(socket: Socket, response: PlayCardResponse) {
    socket.emit(GAMEPLAY_EVENTS.PLAY_CARD_RESPONSE, response);
  }

  private async broadcastGameState(gameId: string, game: Game) {
    const playerSockets = await this.io.in(`game:${gameId}`).fetchSockets();
    for (const playerSocket of playerSockets) {
      playerSocket.emit(GAMEPLAY_EVENTS.GAME_STATE_UPDATED, {
        game: GameMapper.toDTO(game, playerSocket.data.userId),
      });
    }
  }
}
