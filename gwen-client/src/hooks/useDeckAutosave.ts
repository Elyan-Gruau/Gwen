import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { UserFactionDeck } from 'gwen-common';
import {
  getGetOrCreateUserFactionDeckQueryKey,
  useUpdateUserFactionDeck,
} from 'gwen-generated-api';

const AUTOSAVE_DELAY_MS = 1000;

export type SaveStatus = 'SAVED' | 'SAVING' | 'NOT_SAVED';

const toCardIds = (deck: UserFactionDeck) => ({
  leaderCardId: deck.getLeader()?.getId() ?? null,
  unitCardIds: deck.getUnitCards().map((card) => card.getId()),
  specialCardIds: deck.getSpecialCards().map((card) => card.getId()),
});

export const useDeckAutosave = (userId: string) => {
  const queryClient = useQueryClient();
  const { mutateAsync: updateDeck } = useUpdateUserFactionDeck();
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('SAVED');

  const unsavedDecks = useRef(new Map<string, UserFactionDeck>());
  const autosaveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const currentSave = useRef<Promise<boolean>>(undefined);

  const saveDeck = useCallback(
    async (factionId: string, deck: UserFactionDeck) => {
      const savedDeck = await updateDeck({ userId, factionId, data: toCardIds(deck) });
      const queryKey = getGetOrCreateUserFactionDeckQueryKey(userId, factionId);
      await queryClient.cancelQueries({ queryKey });

      const wasEditedMeanwhile = unsavedDecks.current.get(factionId) !== deck;
      if (wasEditedMeanwhile) return;

      queryClient.setQueryData(queryKey, savedDeck);
      unsavedDecks.current.delete(factionId);
    },
    [userId, updateDeck, queryClient],
  );

  const saveUnsavedDecks = useCallback(async (): Promise<boolean> => {
    try {
      while (unsavedDecks.current.size > 0) {
        const [[factionId, deck]] = unsavedDecks.current;
        await saveDeck(factionId, deck);
      }
      setSaveStatus('SAVED');
      return true;
    } catch (error) {
      console.error('Failed to save deck:', error);
      setSaveStatus('NOT_SAVED');
      return false;
    }
  }, [saveDeck]);

  const saveNow = useCallback((): Promise<boolean> => {
    clearTimeout(autosaveTimer.current);
    currentSave.current ??= saveUnsavedDecks().finally(() => {
      currentSave.current = undefined;
    });
    return currentSave.current;
  }, [saveUnsavedDecks]);

  const saveSoon = useCallback(
    (deck: UserFactionDeck) => {
      unsavedDecks.current.set(deck.getFaction().getId(), deck);
      setSaveStatus('SAVING');
      clearTimeout(autosaveTimer.current);
      autosaveTimer.current = setTimeout(() => void saveNow(), AUTOSAVE_DELAY_MS);
    },
    [saveNow],
  );

  const getUnsavedDeck = useCallback(
    (factionId: string) => unsavedDecks.current.get(factionId),
    [],
  );

  useEffect(() => () => void saveNow(), [saveNow]);

  return { saveStatus, saveNow, saveSoon, getUnsavedDeck };
};
