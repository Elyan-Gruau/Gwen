import { HttpError } from '../../../http/HttpError.js';

export class DuplicateUsernameException extends HttpError {
  constructor(username: string) {
    super(409, `Username '${username}' is already taken. Please choose a different username.`);
  }
}
