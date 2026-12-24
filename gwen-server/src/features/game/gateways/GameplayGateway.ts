import type { Server, Socket } from 'socket.io';
import type { Game, PlayCardRequest, PlayCardResponse } from 'gwen-common';
import { GAMEPLAY_EVENTS } from 'gwen-common';
import { GameManager } from '../services/GameManager.js';
import { GameMapper } from '../mappers/GameMapper';

export class GameplayGateway {
  private gameManager: GameManager;
  // Map: gameId → Set of socket.ids
  private gameRooms: Map<string, Set<string>> = new Map();

  constructor(private io: Server) {
    this.gameManager = GameManager.getInstance();
    this.setupListeners();
  }

  private setupListeners() {
    // Hook into existing connections (from matchmaking)
    this.io.on('connection', (socket: Socket) => {
      console.log(`Socket connected for gameplay: ${socket.id}`);

      // Join a game room
      socket.on('gameplay:join-game', (data?: { gameId?: unknown }) => {
        const gameId = data?.gameId;
        if (typeof gameId !== 'string') return;
        if (!this.gameManager.findActiveGameOfPlayer(gameId, socket.data.userId)) return;

        socket.join(`game:${gameId}`);

        // Track the socket in the game room
        if (!this.gameRooms.has(gameId)) {
          this.gameRooms.set(gameId, new Set());
        }
        this.gameRooms.get(gameId)!.add(socket.id);

        console.log(`Socket ${socket.id} joined game ${gameId}`);
      });

      // Handle play card action
      socket.on(GAMEPLAY_EVENTS.PLAY_CARD, async (request: PlayCardRequest) => {
        await this.handlePlayCard(socket, request);
      });

      // Handle disconnect
      socket.on('disconnect', () => {
        console.log(`Gameplay socket disconnected: ${socket.id}`);
        // Clean up from game rooms
        for (const [gameId, sockets] of this.gameRooms) {
          sockets.delete(socket.id);
          if (sockets.size === 0) {
            this.gameRooms.delete(gameId);
          }
        }
      });
    });
  }

  private async handlePlayCard(socket: Socket, request: PlayCardRequest) {
    try {
      const { gameId, cardId, rowType } = request;
      const { userId } = socket.data;
      const { game } = this.gameManager.getActiveGameOfPlayer(gameId, userId);

      game.placeCard(userId, cardId, rowType);
      game.getPlayers().forEach((player) => game.autoPassIfNoCards(player.getUserId()));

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
