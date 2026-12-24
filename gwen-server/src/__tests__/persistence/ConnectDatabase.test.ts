import mongoose from 'mongoose';
import { InMemoryUserRepository } from '../../features/auth/repository/InMemoryUserRepository';
import { connectDatabase } from '../../persistence/connectDatabase';
import { getRepositories } from '../../persistence/repositories';

const mongoUri = 'mongodb://database/gwen';
const unreachable = new mongoose.Error.MongooseServerSelectionError('No server found');
const wrongPassword = new Error('Authentication failed');

describe('connectDatabase', () => {
  let connect: jest.SpyInstance;

  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    connect = jest.spyOn(mongoose, 'connect').mockResolvedValue(mongoose);
  });

  afterEach(() => jest.restoreAllMocks());

  it('should keep using the database when it answers', async () => {
    const repositories = getRepositories();

    await connectDatabase({ mongoUri, isDatabaseRequired: false });

    expect(getRepositories()).toBe(repositories);
  });

  it.each([
    ['a required database is unreachable', unreachable, true],
    ['the database refuses the password', wrongPassword, false],
  ])('should fail when %s', async (_case, error, isDatabaseRequired) => {
    const repositories = getRepositories();
    connect.mockRejectedValue(error);

    await expect(connectDatabase({ mongoUri, isDatabaseRequired })).rejects.toBe(error);

    expect(getRepositories()).toBe(repositories);
  });

  it.each([
    ['no database is configured', { mongoUri: undefined, isDatabaseRequired: true }],
    ['an optional database is unreachable', { mongoUri, isDatabaseRequired: false }],
  ])('should keep data in memory when %s', async (_case, settings) => {
    const repositories = getRepositories();
    connect.mockRejectedValue(unreachable);

    await connectDatabase(settings);

    expect(getRepositories()).not.toBe(repositories);
    expect(getRepositories().users).toBeInstanceOf(InMemoryUserRepository);
  });
});
