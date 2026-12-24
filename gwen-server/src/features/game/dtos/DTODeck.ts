export interface DTOPlayableCard {
  id: string;
}

export interface DTODeck {
  drawPile: DTOPlayableCard[];
  drawPileCount: number;
  hand: DTOPlayableCard[];
  handCount: number;
  discardPile: DTOPlayableCard[];
  leader: DTOPlayableCard;
  factionId: string;
}
