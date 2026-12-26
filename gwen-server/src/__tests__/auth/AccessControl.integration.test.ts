import os from 'node:os';
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Server } from 'socket.io';
import { io as connect, type Socket } from 'socket.io-client';
import {
  Datapack,
  GAMEPLAY_EVENTS,
  THE_WITCHER_DATAPACK,
  UnitCard,
  type PlayCardResponse,
} from 'gwen-common';
import { authenticateSocket } from '../../config/authentication';
import type { DTOLoginResponse } from '../../features/auth/dtos/DTOLoginResponse';
import { UserFactionDeckService } from '../../features/auth/services/UserFactionDeckService';
import type { DTOGameWithMetadata } from '../../features/game/dtos/DTOGame';
import { GameplayGateway } from '../../features/game/gateways/GameplayGateway';
import { GameManager } from '../../features/game/services/GameManager';
import { GameService } from '../../features/game/services/GameService';
import { RegisterRoutes } from '../../generated/routes';

const FACTION_ID = 'monsters';
const faction = new Datapack(THE_WITCHER_DATAPACK)
  .getFactions()
  .find((candidate) => candidate.getId() === FACTION_ID)!;
const meleeUnits = faction
  .getPlayableCards()
  .filter((card): card is UnitCard => card instanceof UnitCard && card.hasRange('MELEE'));

type Account = DTOLoginResponse;

describe('Access control', () => {
  let mongoServer: MongoMemoryServer;
  let httpServer: HttpServer;
  let io: Server;
  let baseUrl: string;
  let alice: Account;
  let bob: Account;
  let mallory: Account;
  let gameId: string;

  const request = async (method: string, path: string, account?: Account, body?: object) => {
    const response = await fetch(`${baseUrl}/api${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(account && { Authorization: `Bearer ${account.token}` }),
      },
      body: body && JSON.stringify(body),
    });
    const isJson = response.headers.get('content-type')?.includes('json');
    return { status: response.status, body: isJson ? await response.json() : undefined };
  };

  const register = async (username: string): Promise<Account> => {
    const credentials = { username, email: `${username}@example.com`, password: 'Password123' };
    const { body } = await request('POST', '/auth/register', undefined, credentials);
    return body as Account;
  };

  const createPlayer = async ({ user }: Account) => {
    const deckService = new UserFactionDeckService();
    const deck = await deckService.getOrCreateUserFactionDeck(user.id, FACTION_ID);
    await deckService.updateUserFactionDeck({
      ...deck,
      leader_card_id: faction.getLeaders()[0].getId(),
      unit_card_ids: meleeUnits.slice(0, 25).map((card) => card.getId()),
    });
    return GameManager.getInstance().initializePlayer(user.id, FACTION_ID);
  };

  const startGame = async (): Promise<string> => {
    const game = await new GameService().createGame(
      alice.user.id,
      FACTION_ID,
      bob.user.id,
      FACTION_ID,
    );
    const players = [await createPlayer(alice), await createPlayer(bob)] as const;
    const activeGame = await GameManager.getInstance().activateGame(game, ...players);
    activeGame.game.startRound();
    return game._id!.toString();
  };

  const gameSeenBy = async (account: Account) => {
    const { body } = await request('GET', `/games/${gameId}/active`, account);
    return (body as DTOGameWithMetadata).game;
  };

  beforeAll(async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});

    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri(), { runtimeAdapters: { os } });
    GameManager.getInstance().setUserFactionDeckService(new UserFactionDeckService());

    const app = express();
    app.use(express.json());
    RegisterRoutes(app);
    httpServer = createServer(app);
    io = new Server(httpServer);
    io.use(authenticateSocket);
    new GameplayGateway(io);

    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    baseUrl = `http://localhost:${(httpServer.address() as AddressInfo).port}`;

    [alice, bob, mallory] = await Promise.all(['alice', 'bob', 'mallory'].map(register));
  });

  beforeEach(async () => {
    gameId = await startGame();
  });

  afterAll(async () => {
    await io.close();
    await mongoose.disconnect();
    await mongoServer.stop();
    jest.restoreAllMocks();
  });

  describe('without a token', () => {
    it.each([
      ['GET', '/games/GAME'],
      ['GET', '/games/GAME/active'],
      ['POST', '/games/GAME/start-round'],
      ['POST', '/games/GAME/end-round'],
      ['POST', '/games/GAME/place-card'],
      ['POST', '/games/GAME/pass-turn'],
      ['POST', '/games/GAME/resign'],
      ['GET', '/games/history/ALICE'],
      ['GET', '/user/ALICE/decks'],
      ['GET', '/user/ALICE/decks/FACTION'],
      ['PUT', '/user/ALICE/decks/FACTION'],
      ['DELETE', '/user/ALICE/decks/FACTION'],
      ['GET', '/user/ALICE/favorite'],
      ['PATCH', '/user/ALICE/favorite'],
      ['GET', '/auth/users/ALICE'],
      ['GET', '/auth/me'],
    ])('should refuse %s %s', async (method, path) => {
      const realPath = path
        .replace('GAME', gameId)
        .replace('ALICE', alice.user.id)
        .replace('FACTION', FACTION_ID);

      expect((await request(method, realPath)).status).toBe(401);
    });
  });

  describe('decks', () => {
    it.each([
      ['GET', 'decks', undefined],
      ['GET', `decks/${FACTION_ID}`, undefined],
      ['PUT', `decks/${FACTION_ID}`, { unitCardIds: [] }],
      ['DELETE', `decks/${FACTION_ID}`, undefined],
      ['GET', 'favorite', undefined],
      ['PATCH', 'favorite', { factionId: FACTION_ID }],
    ])('should only let the owner %s %s', async (method, resource, body) => {
      const path = `/user/${alice.user.id}/${resource}`;

      expect((await request(method, path, mallory, body)).status).toBe(403);
      expect((await request(method, path, alice, body)).status).toBeLessThan(300);
    });
  });

  describe('profiles', () => {
    it('should only show an email to its owner', async () => {
      const seenByMallory = await request('GET', `/auth/users/${alice.user.id}`, mallory);
      const seenByAlice = await request('GET', '/auth/me', alice);

      expect(seenByMallory.body).toMatchObject({ username: 'alice' });
      expect(seenByMallory.body).not.toHaveProperty('email');
      expect(seenByAlice.body).toMatchObject({ email: 'alice@example.com' });
    });
  });

  describe('games', () => {
    it('should hide a game from anyone who does not play it', async () => {
      expect((await request('GET', `/games/${gameId}/active`, mallory)).status).toBe(404);
      expect((await request('POST', `/games/${gameId}/resign`, mallory)).status).toBe(404);
      expect((await gameSeenBy(alice)).phase).toBe('PLAY_CARDS');
    });

    it('should ignore a player id sent by the client', async () => {
      const passForAlice = { playerId: alice.user.id };

      const { status } = await request('POST', `/games/${gameId}/pass-turn`, bob, passForAlice);

      expect(status).toBe(400);
      expect((await gameSeenBy(alice)).currentPlayerTurnUserId).toBe(alice.user.id);
    });

    it('should make the authenticated player resign', async () => {
      await request('POST', `/games/${gameId}/resign`, bob, { playerId: alice.user.id });

      const { gameEndResult } = await gameSeenBy(alice);

      expect(gameEndResult?.winner_id).toBe(alice.user.id);
    });

    it.each(['finish', 'abandon'])(
      'should not let a player %s a game by decree',
      async (action) => {
        const body = { winnerId: alice.user.id };

        expect((await request('POST', `/games/${gameId}/${action}`, alice, body)).status).toBe(404);
      },
    );

    it('should only count the cards hidden from the opponent', async () => {
      const { player1, player2 } = await gameSeenBy(alice);

      expect(player1.deck.hand).toHaveLength(10);
      expect(player1.deck.drawPile).toHaveLength(15);
      expect(player2.deck).toMatchObject({
        hand: [],
        handCount: 10,
        drawPile: [],
        drawPileCount: 15,
      });
    });
  });

  describe('sockets', () => {
    let sockets: Socket[] = [];

    const openSocket = (account?: Account): Socket => {
      const socket = connect(baseUrl, {
        auth: { token: account?.token },
        reconnection: false,
        forceNew: true,
      });
      sockets.push(socket);
      return socket;
    };

    const nextEvent = <T>(socket: Socket, event: string) =>
      new Promise<T>((resolve) => socket.once(event, resolve));

    const playFirstCardOfAlice = async (account: Account) => {
      const { player1 } = await gameSeenBy(alice);
      const socket = openSocket(account);
      const response = nextEvent<PlayCardResponse>(socket, GAMEPLAY_EVENTS.PLAY_CARD_RESPONSE);
      socket.emit(GAMEPLAY_EVENTS.PLAY_CARD, {
        gameId,
        cardId: player1.deck.hand[0].id,
        rowType: 'MELEE',
      });
      return response;
    };

    afterEach(() => {
      sockets.forEach((socket) => socket.disconnect());
      sockets = [];
    });

    it('should refuse a connection without a valid token', async () => {
      const error = await nextEvent<Error>(openSocket(), 'connect_error');

      expect(error.message).toBe('Invalid or expired token');
    });

    it('should only let a player play their own cards', async () => {
      expect((await playFirstCardOfAlice(mallory)).success).toBe(false);
      expect((await playFirstCardOfAlice(bob)).success).toBe(false);
      expect((await playFirstCardOfAlice(alice)).success).toBe(true);
    });

    it('should send each player the game without the cards of the opponent', async () => {
      const bobSocket = openSocket(bob);
      const update = nextEvent<Pick<DTOGameWithMetadata, 'game'>>(
        bobSocket,
        GAMEPLAY_EVENTS.GAME_STATE_UPDATED,
      );
      bobSocket.emit('gameplay:join-game', { gameId });
      await nextEvent(bobSocket, 'connect');

      await playFirstCardOfAlice(alice);
      const { player1, player2 } = (await update).game;

      expect(player1.deck).toMatchObject({ hand: [], handCount: 9 });
      expect(player2.deck.hand).toHaveLength(10);
    });
  });
});
