import { HttpError } from '../../../http/HttpError.js';

export class GameNotFoundException extends HttpError {
  constructor(gameId: string) {
    super(404, `Game ${gameId} not found`);
  }
}
