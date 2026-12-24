import type { PlayableCard } from 'gwen-common';
import CardListViewer from '../../../reusable/card-list-viewer/CardListViewer';
import EmptyDeckSlot from '../../../reusable/empty-deck-slot/EmptyDeckSlot';
import DeckPile from '../../../reusable/deck-pile/DeckPile';
import { useDisclosure } from '../../../../hooks/useDisclosure';

export type DeckPileProps = {
  visibleCards: PlayableCard[];
  count: number;
  factionId: string;
};

const DrawPile = ({ visibleCards, count, factionId }: DeckPileProps) => {
  const { isOpen, open, close } = useDisclosure(false);
  const isEmpty = count === 0;
  const canBeViewed = visibleCards.length > 0;

  return (
    <>
      {isEmpty ? (
        <EmptyDeckSlot title="Draw pile is empty" />
      ) : (
        <DeckPile factionId={factionId} count={count} onClick={canBeViewed ? open : undefined} />
      )}
      <CardListViewer
        cardSize={'large'}
        isOpen={isOpen}
        cards={visibleCards}
        onClose={close}
        title="Draw pile"
      />
    </>
  );
};

export default DrawPile;
