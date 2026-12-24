import type { DBUser } from '../model/DBUser.js';

export interface UserRepository {
  findById(id: string): Promise<DBUser | null>;
  findByEmail(email: string): Promise<DBUser | null>;
  findByUsername(username: string): Promise<DBUser | null>;
  findByUsernameStartingWith(
    username: string,
    options: { page: number; limit: number },
  ): Promise<{ content: DBUser[]; totalElements: number }>;
  existsById(id: string): Promise<boolean>;
  existsByUsername(username: string): Promise<boolean>;
  existsByEmail(email: string): Promise<boolean>;
  save(user: DBUser): Promise<DBUser>;
  update(user: DBUser): Promise<DBUser>;
  updateElo(id: string, newElo: number): Promise<DBUser>;
  deleteById(id: string): Promise<void>;
}
