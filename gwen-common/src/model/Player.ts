import { Deck } from './Deck';
import { INITIAL_GEMS } from '../constants';
import type { PlayerSnapshot } from '../types/game/GameSnapshot';
import type { DatapackCardIndex } from './DatapackCardIndex';

export class Player {
  private readonly userId: string;
  private gems: number;
  private passed: boolean;
  private deck: Deck;

  constructor(id: string, deck: Deck) {
    this.userId = id;
    this.deck = deck;
    this.gems = INITIAL_GEMS;
    this.passed = false;
  }

  static fromSnapshot(snapshot: PlayerSnapshot, cardIndex: DatapackCardIndex): Player {
    const player = new Player(snapshot.userId, Deck.fromSnapshot(snapshot.deck, cardIndex));
    player.gems = snapshot.gems;
    player.passed = snapshot.hasPassed;
    return player;
  }

  toSnapshot(): PlayerSnapshot {
    return {
      userId: this.userId,
      gems: this.gems,
      hasPassed: this.passed,
      deck: this.deck.toSnapshot(),
    };
  }

  getUserId(): string {
    return this.userId;
  }

  hasGems(): boolean {
    return this.gems > 0;
  }

  getGems(): number {
    return this.gems;
  }

  loseGem(): void {
    if (this.gems > 0) {
      this.gems--;
    }
  }

  setGems(gems: number): void {
    this.gems = Math.max(0, gems);
  }

  getDeck(): Deck {
    return this.deck;
  }

  pass() {
    this.passed = true;
  }

  hasPassed(): boolean {
    return this.passed;
  }

  resetPass(): void {
    this.passed = false;
  }

  setDeck(newDeck: Deck) {
    this.deck = newDeck;
  }

  toJSON() {
    return {
      userId: this.userId,
      gems: this.gems,
      passed: this.passed,
      deck: this.deck,
    };
  }
}
