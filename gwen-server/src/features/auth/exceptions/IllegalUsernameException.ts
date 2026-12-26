import { HttpError } from '../../../http/HttpError.js';

export class IllegalUsernameException extends HttpError {
  constructor(username: string) {
    super(
      400,
      `Illegal username: ${username}. Username must be alphanumeric and can contain underscores.`,
    );
  }
}
