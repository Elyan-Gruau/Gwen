import { useEffect, useImperativeHandle, useMemo, useState, type Ref } from 'react';
import {
  Datapack,
  NeutralCard,
  THE_WITCHER_DATAPACK,
  UnitCard,
  USER_FACTION_DECK_RULES,
  UserFactionDeck,
} from 'gwen-common';

import { useAuthContext } from '../../../contexts/AuthContext';
import { useDeckAutosave, type SaveStatus } from '../../../hooks/useDeckAutosave';
import CardCollection from '../card-collection/CardCollection';
import FactionLeaderSelector from '../faction-leader-selector/FactionLeaderSelector';
import FactionSelector from '../faction-selector/FactionSelector';
import FavoriteDeckToggle from './FavoriteDeckToggle';
import styles from './DeckBuilder.module.scss';
import { useGetOrCreateUserFactionDeck } from 'gwen-generated-api';
import { fromDTOtoModel } from './UserFactionDeckMapper';
import Spinner from '../../spinner/Spinner';

const SAVE_STATUS_LABELS: Record<SaveStatus, string> = {
  SAVED: 'Saved',
  SAVING: 'Saving...',
  NOT_SAVED: 'Not saved',
};

const SAVE_STATUS_STYLES: Record<SaveStatus, string> = {
  SAVED: styles.saved,
  SAVING: styles.saving,
  NOT_SAVED: styles.notSaved,
};

export type DeckBuilderHandle = {
  saveNow: () => Promise<boolean>;
};

interface DeckBuilderProps {
  ref?: Ref<DeckBuilderHandle>;
  onDeckValidityChange?: (isValid: boolean) => void;
  onDeckIdChange?: (deckId: string) => void;
  onSaveStatusChange?: (status: SaveStatus) => void;
}

// DeckBuilder component
const DeckBuilder = ({
  ref,
  onDeckValidityChange,
  onDeckIdChange,
  onSaveStatusChange,
}: DeckBuilderProps) => {
  const { user } = useAuthContext();
  const { saveStatus, saveNow, saveSoon, getUnsavedDeck } = useDeckAutosave(user?.id ?? '');

  useImperativeHandle(ref, () => ({ saveNow }), [saveNow]);

  const datapack = useMemo(() => new Datapack(THE_WITCHER_DATAPACK), []);
  const factions = datapack.getFactions();

  const [selectedFactionIndex, setSelectedFactionIndex] = useState(0);
  const faction = factions[selectedFactionIndex];

  const [userDeck, setUserDeck] = useState<UserFactionDeck>(() => new UserFactionDeck(faction));

  const { data: loadedDeckData, isLoading } = useGetOrCreateUserFactionDeck(
    user?.id || '',
    faction.getId(),
    {
      query: {
        enabled: !!user?.id,
      },
    },
  );

  useEffect(() => {
    if (loadedDeckData && !isLoading) {
      setUserDeck(getUnsavedDeck(faction.getId()) ?? fromDTOtoModel(faction, loadedDeckData));
      // Notify parent of the faction ID (not the deck ID)
      if (onDeckIdChange) {
        onDeckIdChange(faction.getId());
      }
    }
  }, [loadedDeckData, isLoading, faction, onDeckIdChange, getUnsavedDeck]);

  const unitCount = userDeck.getNumberOfUnits();
  const specialCount = userDeck.getSpecialCards().length;
  const totalStrength = userDeck.getTotalUnitCardStrength();
  const heroCount = userDeck.getHeroCards().length;
  const isValid = userDeck.isValid();
  const rowDist = userDeck.getRowDistribution();
  const totalUnitsForBar = unitCount || 1;

  // Notify parent component when deck validity changes
  useEffect(() => {
    if (onDeckValidityChange) {
      onDeckValidityChange(isValid);
    }
  }, [isValid, onDeckValidityChange]);

  useEffect(() => {
    onSaveStatusChange?.(saveStatus);
  }, [saveStatus, onSaveStatusChange]);

  const editDeck = (deck: UserFactionDeck) => {
    setUserDeck(deck);
    saveSoon(deck);
  };

  const handleFactionChange = (index: number) => {
    void saveNow();
    setSelectedFactionIndex(index);
    // Reset to a new empty deck for the faction (temporary until data loads)
    setUserDeck(new UserFactionDeck(factions[index]));
  };

  const selectedCardIds = useMemo(() => {
    const ids = new Set<string>();
    userDeck.getUnitCards().forEach((c) => ids.add(c.getId()));
    userDeck.getSpecialCards().forEach((c) => ids.add(c.getId()));
    return ids;
  }, [userDeck]);

  const deckCards: (UnitCard | NeutralCard)[] = useMemo(
    () => [...userDeck.getUnitCards(), ...userDeck.getSpecialCards()],
    [userDeck],
  );

  const availableCards: (UnitCard | NeutralCard)[] = useMemo(
    () => faction.getPlayableCards().filter((c) => !selectedCardIds.has(c.getId())),
    [faction, selectedCardIds],
  );

  const handleAddCard = (card: UnitCard | NeutralCard) => {
    const next = new UserFactionDeck(faction);
    userDeck.getUnitCards().forEach((c) => next.addUnitCard(c));
    userDeck.getSpecialCards().forEach((c) => next.addSpecialCard(c));
    if (userDeck.getLeader()) next.setLeader(userDeck.getLeader()!);
    if (card instanceof NeutralCard) {
      next.addSpecialCard(card);
    } else {
      next.addUnitCard(card);
    }
    editDeck(next);
  };

  const handleRemoveCard = (card: UnitCard | NeutralCard) => {
    const next = new UserFactionDeck(faction);
    userDeck.getUnitCards().forEach((c) => next.addUnitCard(c));
    userDeck.getSpecialCards().forEach((c) => next.addSpecialCard(c));
    if (userDeck.getLeader()) next.setLeader(userDeck.getLeader()!);
    if (card instanceof NeutralCard) {
      next.removeSpecialCard(card.getId());
    } else {
      next.removeUnitCard(card.getId());
    }
    editDeck(next);
  };

  return (
    <div className={styles.deckBuilder}>
      {isLoading && (
        <div className={styles.loadingOverlay}>
          <Spinner />
        </div>
      )}

      <FactionSelector
        factions={factions}
        selectedIndex={selectedFactionIndex}
        onIndexChange={handleFactionChange}
      />
      <div className={styles.column}>
        <CardCollection faction={faction} cards={availableCards} onCardClick={handleAddCard} />
        {/* ── Centre : leader + stats ── */}
        <div className={styles.centerColumn}>
          <FactionLeaderSelector
            leaders={faction.getLeaders()}
            selectedLeader={userDeck.getLeader()}
            onLeaderSelect={(leader) => {
              const next = new UserFactionDeck(faction);
              userDeck.getUnitCards().forEach((c) => next.addUnitCard(c));
              userDeck.getSpecialCards().forEach((c) => next.addSpecialCard(c));
              next.setLeader(leader);
              editDeck(next);
            }}
          />

          <div className={styles.deckStats}>
            <div className={styles.statRow}>
              <span>Units</span>
              <span className={styles.statValue}>
                {unitCount} / {USER_FACTION_DECK_RULES.MIN_UNIT_CARDS} min
              </span>
            </div>
            <div className={styles.statRow}>
              <span>Specials</span>
              <span className={styles.statValue}>
                {specialCount} / {USER_FACTION_DECK_RULES.MAX_SPECIAL_CARDS} max
              </span>
            </div>
            <div className={styles.statRow}>
              <span>Heros</span>
              <span className={styles.statValue}>{heroCount}</span>
            </div>
            <div className={styles.statRow}>
              <span>Total strength</span>
              <span className={styles.statValue}>{totalStrength}</span>
            </div>
            <div className={styles.statRow}>
              <span>Total cards</span>
              <span className={styles.statValue}>{userDeck.getTotalCards()}</span>
            </div>
            <div className={styles.rowDistribution}>
              <span className={styles.distTitle}>Row distribution</span>
              {[
                { label: 'Melee', count: rowDist.melee, color: '#e85d04' },
                { label: 'Ranged', count: rowDist.ranged, color: '#4cc9f0' },
                { label: 'Siege', count: rowDist.siege, color: '#7209b7' },
                ...(rowDist.agile > 0
                  ? [{ label: 'Agile', count: rowDist.agile, color: '#2ea84a' }]
                  : []),
              ].map(({ label, count, color }) => (
                <div key={label} className={styles.distRow}>
                  <span className={styles.distLabel}>{label}</span>
                  <div className={styles.distBarWrapper}>
                    <div
                      className={styles.distBar}
                      style={{
                        width: `${(count / totalUnitsForBar) * 100}%`,
                        backgroundColor: color,
                      }}
                    />
                  </div>
                  <span className={styles.distCount}>{count}</span>
                </div>
              ))}
            </div>
            <FavoriteDeckToggle userId={user?.id} factionId={faction.getId()} />
            <span
              className={`${styles.validBadge} ${isValid ? styles.validBadgeOk : styles.validBadgeKo}`}
            >
              {isValid ? 'Valid deck' : 'Invalid deck'}
            </span>
            <span
              role="status"
              className={`${styles.autoSaveStatus} ${SAVE_STATUS_STYLES[saveStatus]}`}
            >
              {SAVE_STATUS_LABELS[saveStatus]}
            </span>
          </div>
        </div>

        {/* ── Droite : cartes du deck joueur ── */}
        <div className={styles.column}>
          <span className={styles.columnTitle}>Mon deck</span>
          <CardCollection faction={faction} cards={deckCards} onCardClick={handleRemoveCard} />
        </div>
      </div>
    </div>
  );
};

export default DeckBuilder;
