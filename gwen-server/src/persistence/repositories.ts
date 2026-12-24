import { InMemoryUserFactionDeckRepository } from '../features/auth/repository/InMemoryUserFactionDeckRepository.js';
import { InMemoryUserRepository } from '../features/auth/repository/InMemoryUserRepository.js';
import { MongoUserFactionDeckRepository } from '../features/auth/repository/MongoUserFactionDeckRepository.js';
import { MongoUserRepository } from '../features/auth/repository/MongoUserRepository.js';
import type { UserFactionDeckRepository } from '../features/auth/repository/UserFactionDeckRepository.js';
import type { UserRepository } from '../features/auth/repository/UserRepository.js';
import type { GameRepository } from '../features/game/repository/GameRepository.js';
import { InMemoryGameRepository } from '../features/game/repository/InMemoryGameRepository.js';
import { MongoGameRepository } from '../features/game/repository/MongoGameRepository.js';

type Repositories = {
  users: UserRepository;
  decks: UserFactionDeckRepository;
  games: GameRepository;
};

export const createMongoRepositories = (): Repositories => ({
  users: new MongoUserRepository(),
  decks: new MongoUserFactionDeckRepository(),
  games: new MongoGameRepository(),
});

export const createInMemoryRepositories = (): Repositories => ({
  users: new InMemoryUserRepository(),
  decks: new InMemoryUserFactionDeckRepository(),
  games: new InMemoryGameRepository(),
});

let currentRepositories = createMongoRepositories();

export const getRepositories = () => currentRepositories;

export const switchToInMemoryRepositories = () => {
  currentRepositories = createInMemoryRepositories();
};
