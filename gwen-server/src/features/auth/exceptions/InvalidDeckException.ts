import { HttpError } from '../../../http/HttpError.js';

export class InvalidDeckException extends HttpError {
  constructor(cardId: string) {
    super(400, `Card ${cardId} cannot be added to this deck`);
  }
}
