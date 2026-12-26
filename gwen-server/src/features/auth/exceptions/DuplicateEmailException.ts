import { HttpError } from '../../../http/HttpError.js';

export class DuplicateEmailException extends HttpError {
  constructor(email: string) {
    super(409, `Email '${email}' is already in use`);
  }
}
