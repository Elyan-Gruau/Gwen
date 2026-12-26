import { HttpError } from '../../../http/HttpError.js';

export class UserNotFoundException extends HttpError {
  constructor(identifier: string) {
    super(404, `User with identifier '${identifier}' not found`);
  }
}
