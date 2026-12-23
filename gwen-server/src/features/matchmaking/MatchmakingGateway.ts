import type { Server, Socket } from 'socket.io';
import type { Match, MatchmakingService } from './services/MatchmakingService.js';
import type { UserService } from '../auth/services/UserService.js';
import type { UserFactionDeckService } from '../auth/services/UserFactionDeckService.js';
import { GameManager } from '../game/services/GameManager.js';
import {
  MATCHMAKING_ERROR,
  MATCHMAKING_FOUND,
  MATCHMAKING_JOIN,
  MATCHMAKING_JOINED,
  MATCHMAKING_LEAVE,
  MATCHMAKING_LEFT,
  MATCHMAKING_POOL_SIZE,
} from 'gwen-common';

type JoinRequest = { userId: string; socketId: string };

type MatchmakingError = { message: string; code?: string };

export class MatchmakingGateway {
  private latestJoinRequests: Map<string, JoinRequest> = new Map();
  private gameManager: GameManager;

  constructor(
    private io: Server,
    private matchmakingService: MatchmakingService,
    private userService: UserService,
    private userFactionDeckService: UserFactionDeckService,
  ) {
    this.gameManager = GameManager.getInstance();
    this.matchmakingService.setOnMatchFoundCallback((match) => this.notifyMatch(match));
    this.matchmakingService.setOnMatchFailedCallback((userIds) => this.notifyFailure(userIds));
    this.setupListeners();
  }

  private setupListeners() {
    this.io.on('connection', (socket: Socket) => {
      console.log(`User connected: ${socket.id}`);

      socket.on(MATCHMAKING_JOIN, (data) => this.handleJoin(socket, data));
      socket.on(MATCHMAKING_LEAVE, () => this.handleLeave(socket));
      socket.on('disconnect', () => this.cancelJoinRequestsFrom(socket));
    });
  }

  private async handleJoin(socket: Socket, data?: { userId?: unknown; deckId?: unknown }) {
    const userId = data?.userId;
    const deckId = data?.deckId;
    if (typeof userId !== 'string' || typeof deckId !== 'string') {
      socket.emit(MATCHMAKING_ERROR, { message: 'A user and a deck are required' });
      return;
    }

    const joinRequest: JoinRequest = { userId, socketId: socket.id };
    this.latestJoinRequests.set(userId, joinRequest);

    try {
      await this.matchmakingService.leavePool(userId);

      const user = await this.userService.getUserById(userId);
      const hasValidDeck = await this.userFactionDeckService.hasValidDeck(userId, deckId);
      if (!hasValidDeck) {
        this.rejectJoinRequest(joinRequest, {
          message: 'This deck is not valid, complete it before playing',
          code: 'NO_VALID_DECK',
        });
        return;
      }

      const player = await this.gameManager.initializePlayer(userId, deckId);
      if (this.isCancelled(joinRequest)) return;

      this.matchmakingService.joinPool(player, user.elo);
      socket.emit(MATCHMAKING_JOINED, {
        message: 'You are now in the queue',
        position: this.matchmakingService.getPoolSize(),
        searchRange: this.matchmakingService.getSearchRange(userId),
      });

      await this.matchmakingService.findMatch(userId);
      this.broadcastPoolSize();
    } catch (error) {
      console.error('Error joining matchmaking pool:', error);
      this.rejectJoinRequest(joinRequest, { message: 'Failed to join matchmaking pool' });
    }
  }

  private async handleLeave(socket: Socket) {
    await this.cancelJoinRequestsFrom(socket);
    socket.emit(MATCHMAKING_LEFT, { message: 'You have left the queue' });
    this.broadcastPoolSize();
  }

  private async cancelJoinRequestsFrom(socket: Socket) {
    const joinRequests = [...this.latestJoinRequests.values()].filter(
      ({ socketId }) => socketId === socket.id,
    );
    for (const { userId } of joinRequests) {
      this.latestJoinRequests.delete(userId);
      await this.matchmakingService.leavePool(userId);
    }
  }

  private isCancelled(joinRequest: JoinRequest): boolean {
    return this.latestJoinRequests.get(joinRequest.userId) !== joinRequest;
  }

  private rejectJoinRequest(joinRequest: JoinRequest, error: MatchmakingError) {
    if (this.isCancelled(joinRequest)) return;

    this.latestJoinRequests.delete(joinRequest.userId);
    this.io.to(joinRequest.socketId).emit(MATCHMAKING_ERROR, error);
  }

  private broadcastPoolSize() {
    this.io.emit(MATCHMAKING_POOL_SIZE, { size: this.matchmakingService.getPoolSize() });
  }

  private notifyFailure(userIds: string[]) {
    for (const userId of userIds) {
      const joinRequest = this.latestJoinRequests.get(userId);
      if (joinRequest) {
        this.rejectJoinRequest(joinRequest, {
          message: 'The game could not be started, please try again',
        });
      }
    }
  }

  private notifyMatch(match: Match) {
    const socketId1 = this.latestJoinRequests.get(match.player1)?.socketId;
    const socketId2 = this.latestJoinRequests.get(match.player2)?.socketId;

    if (socketId1) {
      this.io.to(socketId1).emit(MATCHMAKING_FOUND, {
        opponentId: match.player2,
        gameId: match.gameId,
        message: 'Match found! An opponent is waiting for you...',
      });
    }

    if (socketId2) {
      this.io.to(socketId2).emit(MATCHMAKING_FOUND, {
        opponentId: match.player1,
        gameId: match.gameId,
        message: 'Match found! An opponent is waiting for you...',
      });
    }
  }
}
