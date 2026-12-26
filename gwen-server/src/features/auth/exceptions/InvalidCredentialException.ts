import { HttpError } from '../../../http/HttpError.js';

export class InvalidCredentialException extends HttpError {
  constructor(email: string) {
    super(401, `Invalid username or password for username ${email}`);
  }
}
