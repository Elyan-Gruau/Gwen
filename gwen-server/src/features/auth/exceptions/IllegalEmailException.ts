import { HttpError } from '../../../http/HttpError.js';

export class IllegalEmailException extends HttpError {
  constructor(email: string) {
    super(400, `Illegal email: ${email}. Email must be a valid email address format.`);
  }
}
