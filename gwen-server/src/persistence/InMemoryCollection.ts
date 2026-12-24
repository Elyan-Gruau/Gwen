import mongoose from 'mongoose';
import type { ObjectId } from 'mongodb';

export class InMemoryCollection<T extends { _id?: ObjectId }> {
  private readonly documents = new Map<string, T>();

  insert(document: T): T {
    const _id = document._id ?? new mongoose.Types.ObjectId();
    this.documents.set(_id.toString(), { ...document, _id });
    return { ...document, _id };
  }

  findById(id: string): T | null {
    const document = this.documents.get(id);
    return document ? { ...document } : null;
  }

  find(matches: (document: T) => boolean): T | null {
    return this.filter(matches)[0] ?? null;
  }

  filter(matches: (document: T) => boolean): T[] {
    return [...this.documents.values()].filter(matches).map((document) => ({ ...document }));
  }

  update(id: string, changes: Partial<T>): T | null {
    const document = this.documents.get(id);
    if (!document) return null;

    this.documents.set(id, { ...document, ...changes, _id: document._id });
    return this.findById(id);
  }

  delete(id: string): boolean {
    return this.documents.delete(id);
  }
}
