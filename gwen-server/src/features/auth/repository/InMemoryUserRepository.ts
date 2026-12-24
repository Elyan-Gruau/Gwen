import { InMemoryCollection } from '../../../persistence/InMemoryCollection.js';
import type { DBUser } from '../model/DBUser.js';
import type { UserRepository } from './UserRepository.js';

export class InMemoryUserRepository implements UserRepository {
  private readonly users = new InMemoryCollection<DBUser>();

  async findById(id: string): Promise<DBUser | null> {
    return this.users.findById(id);
  }

  async findByEmail(email: string): Promise<DBUser | null> {
    return this.users.find((user) => user.email === email);
  }

  async findByUsername(username: string): Promise<DBUser | null> {
    return this.users.find((user) => user.username === username);
  }

  async findByUsernameStartingWith(
    username: string,
    { page, limit }: { page: number; limit: number },
  ): Promise<{ content: DBUser[]; totalElements: number }> {
    const prefix = username.toLowerCase();
    const users = this.users.filter((user) => user.username.toLowerCase().startsWith(prefix));
    return {
      content: users.slice(page * limit, (page + 1) * limit),
      totalElements: users.length,
    };
  }

  async existsById(id: string): Promise<boolean> {
    return this.users.findById(id) !== null;
  }

  async existsByUsername(username: string): Promise<boolean> {
    return (await this.findByUsername(username)) !== null;
  }

  async existsByEmail(email: string): Promise<boolean> {
    return (await this.findByEmail(email)) !== null;
  }

  async save(user: DBUser): Promise<DBUser> {
    const isTaken = this.users.find(
      ({ username, email }) => username === user.username || email === user.email,
    );
    if (isTaken) {
      throw new Error('Username or email already exists');
    }
    return this.users.insert({ profilePictureUrl: null, favorite_deck: null, ...user });
  }

  async update(user: DBUser): Promise<DBUser> {
    return this.updateExisting(user._id?.toString() ?? '', user);
  }

  async updateElo(id: string, newElo: number): Promise<DBUser> {
    return this.updateExisting(id, { elo: newElo });
  }

  async deleteById(id: string): Promise<void> {
    this.users.delete(id);
  }

  private updateExisting(id: string, changes: Partial<DBUser>): DBUser {
    const updatedUser = this.users.update(id, changes);
    if (!updatedUser) {
      throw new Error('User not found');
    }
    return updatedUser;
  }
}
