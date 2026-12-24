import { Deck } from 'gwen-common';
import DiscardedPile from './discarded-view/DiscardedPile';
import DrawPile from './draw-pile/DrawPile';
import styles from './GameRightPanel.module.scss';

export type GameRightPanelProps = {
  deck: Deck;
  drawPileCount: number;
  factionId: string; //TODO use context to avoid props drilling
};

const GameRightPanel = ({ deck, drawPileCount, factionId }: GameRightPanelProps) => {
  return (
    <div className={styles.container}>
      <DiscardedPile factionId={factionId} discarded={deck.getDiscarded()} />
      <DrawPile factionId={factionId} visibleCards={deck.getDrawPile()} count={drawPileCount} />
    </div>
  );
};

export default GameRightPanel;
