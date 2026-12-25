export class InvalidDeckException extends Error {
  constructor(cardId: string) {
    super(`Card ${cardId} cannot be added to this deck`);
    this.name = 'InvalidDeckException';
  }
}
