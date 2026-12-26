import type { Row } from 'gwen-common';
import { DTORow } from '../dtos/DTORow';

export class RowMapper {
  static toDTO(row: Row): DTORow {
    return {
      cardsIds: row.getCards().map((card) => ({ id: card.getId() })),
      score: row.getScore(),
      range: row.getRange(),
      // TODO add the modifier card
    };
  }
}
