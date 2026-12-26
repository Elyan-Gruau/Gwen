import { HttpError } from '../../../http/HttpError.js';

export class IllegalMoveException extends HttpError {
  constructor(reason: string) {
    super(400, reason);
  }
}
