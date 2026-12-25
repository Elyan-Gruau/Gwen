import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthContext } from '../../contexts/AuthContext';
import DeckBuilder, {
  type DeckBuilderHandle,
} from '../../components/deck-builder/deck-builder/DeckBuilder';
import type { SaveStatus } from '../../hooks/useDeckAutosave';
import Button from '../../components/reusable/button/Button';
import { ROUTES } from '../../constants/routes';
import styles from './DeckSelectionPage.module.scss';

interface DeckSelectionPageProps {
  onDeckSelected?: () => void;
}

const DeckSelectionPage = ({ onDeckSelected }: DeckSelectionPageProps) => {
  const { user } = useAuthContext();
  const navigate = useNavigate();
  const [canPlayWithDeck, setCanPlayWithDeck] = useState(false);
  const [selectedDeckId, setSelectedDeckId] = useState<string>('');
  const [isSavingDeck, setIsSavingDeck] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('SAVED');
  const deckBuilder = useRef<DeckBuilderHandle>(null);

  if (!user) {
    navigate(ROUTES.LOGIN);
    return null;
  }

  const handlePlayWithThisDeck = async () => {
    setIsSavingDeck(true);
    const isDeckSaved = await deckBuilder.current?.saveNow();
    setIsSavingDeck(false);
    if (!isDeckSaved) return;

    if (onDeckSelected) {
      onDeckSelected();
    }
    navigate(ROUTES.MATCHMAKING, { state: { deckId: selectedDeckId } });
  };

  return (
    <div className={styles.deckSelectionContainer}>
      <div className={styles.deckBuilderWrapper}>
        <DeckBuilder
          ref={deckBuilder}
          onDeckValidityChange={setCanPlayWithDeck}
          onDeckIdChange={setSelectedDeckId}
          onSaveStatusChange={setSaveStatus}
        />
      </div>

      <div className={styles.playButtonContainer}>
        <Button
          onClick={handlePlayWithThisDeck}
          disabled={!canPlayWithDeck || isSavingDeck}
          variant={canPlayWithDeck ? 'success' : 'ghost'}
          size="lg"
          fullWidth
          title={canPlayWithDeck ? 'Start playing with this deck' : 'Your deck is not valid yet'}
        >
          Play with this deck
        </Button>
        {saveStatus === 'NOT_SAVED' && (
          <p role="alert" className={styles.errorMessage}>
            Your deck could not be saved. Check your connection and try again.
          </p>
        )}
        {!canPlayWithDeck && (
          <p className={styles.validationMessage}>
            Make sure your deck has a leader, at least 25 units, and maximum 10 specials.
          </p>
        )}
      </div>
    </div>
  );
};

export default DeckSelectionPage;
