import type { Deck, PlayableCard } from 'gwen-common';
import type { DTODeck, DTOPlayableCard } from '../dtos/DTODeck';

export abstract class DeckMapper {
  static toDTO(deck: Deck, isViewedByOwner: boolean): DTODeck {
    const serialize = (cards: PlayableCard[]): DTOPlayableCard[] =>
      cards.map((card) => ({ id: card.getId() }));
    const serializeForOwner = (cards: PlayableCard[]) => (isViewedByOwner ? serialize(cards) : []);
    return {
      drawPile: serializeForOwner(deck.getDrawPile()),
      drawPileCount: deck.getDrawPile().length,
      hand: serializeForOwner(deck.getHand()),
      handCount: deck.getHand().length,
      discardPile: serialize(deck.getDiscarded()),
      leader: { id: deck.getLeader().getId() },
      factionId: deck.getFactionId(),
    };
  }
}
