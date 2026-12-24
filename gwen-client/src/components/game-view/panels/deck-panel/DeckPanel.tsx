import GameRightPanel from '../../game-right-panel/GameRightPanel';
import type { Player } from 'gwen-common';
import styles from './DeckPanel.module.scss';

export type DeckPanelProps = {
  opponent: Player;
  opponentDrawPileCount: number;
  player: Player;
};

const DeckPanel = ({ opponent, opponentDrawPileCount, player }: DeckPanelProps) => {
  return (
    <div className={styles.deckPanelLayout}>
      <div className={styles.topPanel}>
        <GameRightPanel
          deck={opponent.getDeck()}
          drawPileCount={opponentDrawPileCount}
          factionId={opponent.getDeck().getFactionId()}
        />
      </div>
      <div className={styles.bottomPanel}>
        <GameRightPanel
          deck={player.getDeck()}
          drawPileCount={player.getDeck().getDrawPile().length}
          factionId={player.getDeck().getFactionId()}
        />
      </div>
    </div>
  );
};

export default DeckPanel;
