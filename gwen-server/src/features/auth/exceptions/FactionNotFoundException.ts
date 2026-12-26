import { HttpError } from '../../../http/HttpError.js';

export class FactionNotFoundException extends HttpError {
  constructor(factionId: string) {
    super(404, `Faction ${factionId} not found`);
  }
}
