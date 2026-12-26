import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Deck, GwenConfig, Player } from 'gwen-common';
import { createApp } from '../../app';
import { jwtService } from '../../config/jwt';
import { GameManager } from '../../features/game/services/GameManager';
import { GameService } from '../../features/game/services/GameService';
import { getRepositories, switchToInMemoryRepositories } from '../../persistence/repositories';

const UNKNOWN_ID = '000000000000000000000000';
const [faction] = GwenConfig.getCurrentDatapack().getFactions();
const aCard = { cardId: 'unknown', rowType: 'MELEE' };

describe('HTTP errors', () => {
  let server: Server;
  let baseUrl: string;
  let token: string;
  let userId: string;
  let gameId: string;

  const createUser = async (username: string) => {
    const email = `${username}@example.com`;
    const user = { username, email, password: 'hash', bio: '', elo: 1200 };
    return getRepositories().users.save(user);
  };

  const createPlayer = (id: string) => {
    const deck = new Deck(faction.getId(), faction.getLeaders()[0]);
    deck.setDrawPile(faction.getUnits());
    deck.drawCards(10);
    return new Player(id, deck);
  };

  const send = async (method: string, path: string, body?: unknown, headers = {}) => {
    const url = path.replace('GAME', gameId).replace('USER', userId);
    const response = await fetch(`${baseUrl}/api${url}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, text, body: JSON.parse(text) };
  };

  beforeAll(async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    switchToInMemoryRepositories();

    const alice = await createUser('alice');
    userId = alice._id!.toString();
    token = jwtService.generateToken(alice);
    const bobId = (await createUser('bob'))._id!.toString();

    const game = await new GameService().createGame(userId, 'deck', bobId, 'deck');
    gameId = game._id!.toString();
    const players = [createPlayer(userId), createPlayer(bobId)] as const;
    const activeGame = await GameManager.getInstance().activateGame(game, ...players);
    activeGame.game.startRound();

    server = createServer(createApp('http://localhost'));
    await new Promise<void>((resolve) => server.listen(0, resolve));
    baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    jest.restoreAllMocks();
  });

  it.each([
    ['an unknown route', 404, 'GET', '/unknown', undefined],
    ['an unknown game', 404, 'GET', `/games/${UNKNOWN_ID}`, undefined],
    ['an unknown active game', 404, 'POST', `/games/${UNKNOWN_ID}/pass-turn`, undefined],
    ['a card that is not in the hand', 400, 'POST', '/games/GAME/place-card', aCard],
    ['a round ended too early', 400, 'POST', '/games/GAME/end-round', undefined],
    ['an unknown user', 404, 'GET', `/auth/users/${UNKNOWN_ID}`, undefined],
    ['an unknown deck', 404, 'DELETE', '/user/USER/decks/unknown', undefined],
    [
      'a card forbidden in a deck',
      400,
      'PUT',
      `/user/USER/decks/${faction.getId()}`,
      { unitCardIds: ['fake'] },
    ],
    ['a login without a password', 400, 'POST', '/auth/login', { username: 'alice' }],
    ['an invalid JSON body', 400, 'POST', '/auth/login', '{oops'],
    ['an empty history page', 400, 'GET', '/games/history/USER?limit=0', undefined],
    ['a negative history page', 400, 'GET', '/games/history/USER?page=-1', undefined],
    ['a decimal history limit', 400, 'GET', '/games/history/USER?limit=1.5', undefined],
  ])('should answer %s with a %i in JSON', async (_case, status, method, path, body) => {
    const response = await send(method, path, body);

    expect(response.status).toBe(status);
    expect(response.body.error).toEqual(expect.any(String));
    expect(response.text).not.toContain('node_modules');
  });

  it('should answer a request without a token with a 401 in JSON', async () => {
    const response = await send('GET', '/auth/me', undefined, { Authorization: '' });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: 'Missing or invalid Authorization header' });
  });

  it('should hide the details of an unexpected error', async () => {
    const databaseError = new Error('connect ECONNREFUSED database:27017');
    jest.spyOn(getRepositories().users, 'findById').mockRejectedValueOnce(databaseError);

    const response = await send('GET', '/auth/me');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: 'Internal server error' });
  });

  it('should limit the size of a history page', async () => {
    const { status, body } = await send('GET', '/games/history/USER?limit=1000');

    expect(status).toBe(200);
    expect(body).toMatchObject({ page: 0, limit: 50 });
  });
});
