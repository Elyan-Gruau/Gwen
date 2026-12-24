import type { Server } from 'socket.io';
import {
  Datapack,
  MATCHMAKING_ERROR,
  MATCHMAKING_FOUND,
  MATCHMAKING_JOIN,
  MATCHMAKING_JOINED,
  MATCHMAKING_LEAVE,
  THE_WITCHER_DATAPACK,
  UnitCard,
} from 'gwen-common';
import type { UserFactionDeckService } from '../../features/auth/services/UserFactionDeckService';
import type { UserService } from '../../features/auth/services/UserService';
import { GameplayGateway } from '../../features/game/gateways/GameplayGateway';
import type { GameService } from '../../features/game/services/GameService';
import type { MatchmakingService } from '../../features/matchmaking/services/MatchmakingService';
import { initializeMatchmaking } from '../../features/matchmaking/utils/MatchmakingHelper';

type Handler = (data?: unknown) => unknown;

class FakeSocket {
  private readonly messagesToClient: { event: string; data: unknown }[] = [];
  private readonly handlers: { event: string; handler: Handler }[] = [];

  readonly data: { userId: string };

  constructor(
    readonly id: string,
    userId: string,
  ) {
    this.data = { userId };
  }

  on(event: string, handler: Handler) {
    this.handlers.push({ event, handler });
  }

  emit(event: string, data?: unknown) {
    this.messagesToClient.push({ event, data });
  }

  join() {}

  async clientSends(event: string, data?: unknown) {
    const matching = this.handlers.filter((h) => h.event === event);
    await Promise.all(matching.map(async ({ handler }) => handler(data)));
  }

  clientReceived(event: string) {
    return this.messagesToClient.some((message) => message.event === event);
  }
}

class FakeServer {
  private readonly sockets = new Map<string, FakeSocket>();
  private readonly onConnection: ((socket: FakeSocket) => void)[] = [];

  on(_event: string, handler: (socket: FakeSocket) => void) {
    this.onConnection.push(handler);
  }

  emit() {}

  to(socketId: string) {
    return {
      emit: (event: string, data: unknown) => this.sockets.get(socketId)?.emit(event, data),
    };
  }

  connect(id: string, userId: string): FakeSocket {
    const socket = new FakeSocket(id, userId);
    this.sockets.set(id, socket);
    this.onConnection.forEach((handler) => handler(socket));
    return socket;
  }
}

const [faction] = new Datapack(THE_WITCHER_DATAPACK).getFactions();
const FACTION_ID = faction.getId();
const UNFINISHED_DECK = 'unfinished-deck';

const validDeck = {
  faction_id: FACTION_ID,
  leader_card_id: faction.getLeaders()[0].getId(),
  unit_card_ids: faction
    .getPlayableCards()
    .filter((card) => card instanceof UnitCard)
    .map((card) => card.getId()),
  special_card_ids: [],
};

describe('Matchmaking', () => {
  let server: FakeServer;
  let matchmakingService: MatchmakingService;
  let createGame: jest.Mock;

  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});

    server = new FakeServer();
    createGame = jest.fn(async () => ({ _id: 'game-1' }));
    const io = server as unknown as Server;

    ({ matchmakingService } = initializeMatchmaking(
      io,
      { getUserById: async () => ({ elo: 1200 }) } as unknown as UserService,
      { createGame } as unknown as GameService,
      {
        hasValidDeck: async (_userId: string, factionId?: string) => factionId !== UNFINISHED_DECK,
        getUserFactionDeck: async () => validDeck,
      } as unknown as UserFactionDeckService,
    ));
    new GameplayGateway(io);
  });

  afterEach(() => {
    matchmakingService.stopMatchCheckInterval();
    jest.restoreAllMocks();
  });

  const join = (socket: FakeSocket, deckId = FACTION_ID) =>
    socket.clientSends(MATCHMAKING_JOIN, { deckId });

  it.each([MATCHMAKING_JOIN, MATCHMAKING_LEAVE, 'gameplay:join-game'])(
    'should survive a %s event with an invalid payload',
    async (event) => {
      const socket = server.connect('socket-a', 'alice');

      await expect(socket.clientSends(event)).resolves.toBeUndefined();
      await expect(socket.clientSends(event, null)).resolves.toBeUndefined();
      await expect(socket.clientSends(event, { deckId: { $ne: null } })).resolves.toBeUndefined();
      expect(matchmakingService.getPoolSize()).toBe(0);
    },
  );

  it('should match two players and tell both of them', async () => {
    const alice = server.connect('socket-a', 'alice');
    const bob = server.connect('socket-b', 'bob');

    await join(alice);
    await join(bob);

    expect(alice.clientReceived(MATCHMAKING_JOINED)).toBe(true);
    expect(alice.clientReceived(MATCHMAKING_FOUND)).toBe(true);
    expect(bob.clientReceived(MATCHMAKING_FOUND)).toBe(true);
    expect(matchmakingService.getPoolSize()).toBe(0);
  });

  it('should queue the authenticated user whatever user id the client sends', async () => {
    const mallory = server.connect('socket-a', 'mallory');

    await mallory.clientSends(MATCHMAKING_JOIN, { userId: 'alice', deckId: FACTION_ID });

    expect(matchmakingService.getSearchRange('mallory')).not.toBeNull();
    expect(matchmakingService.getSearchRange('alice')).toBeNull();
  });

  it.each([MATCHMAKING_LEAVE, 'disconnect'])(
    'should not queue a player when a %s event arrives before the end of the join',
    async (event) => {
      const alice = server.connect('socket-a', 'alice');

      const joining = join(alice);
      await alice.clientSends(event);
      await joining;

      expect(matchmakingService.getPoolSize()).toBe(0);
    },
  );

  it('should keep a player queued when one of their previous tabs leaves', async () => {
    const alice = server.connect('socket-a', 'alice');
    const previousTab = server.connect('socket-b', 'alice');
    await join(alice);

    await previousTab.clientSends(MATCHMAKING_LEAVE);

    expect(matchmakingService.getPoolSize()).toBe(1);
  });

  it('should refuse a player whose selected deck is not valid', async () => {
    const alice = server.connect('socket-a', 'alice');

    await join(alice, UNFINISHED_DECK);

    expect(alice.clientReceived(MATCHMAKING_ERROR)).toBe(true);
    expect(alice.clientReceived(MATCHMAKING_JOINED)).toBe(false);
    expect(matchmakingService.getPoolSize()).toBe(0);
  });

  it('should tell both players and stop when the game cannot be created', async () => {
    createGame.mockRejectedValue(new Error('database down'));
    const alice = server.connect('socket-a', 'alice');
    const bob = server.connect('socket-b', 'bob');

    await join(alice);
    await join(bob);

    expect(alice.clientReceived(MATCHMAKING_ERROR)).toBe(true);
    expect(bob.clientReceived(MATCHMAKING_ERROR)).toBe(true);
    expect(matchmakingService.getPoolSize()).toBe(0);
    expect(createGame).toHaveBeenCalledTimes(1);
  });
});
