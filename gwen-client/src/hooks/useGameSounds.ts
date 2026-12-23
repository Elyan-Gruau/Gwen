import { useEffect, useRef } from 'react';
import type { DTOGameWithMetadata } from 'gwen-generated-api';
import { soundService } from '../services/SoundService';

export const useGameSounds = (
  gameWithMetadata: DTOGameWithMetadata | undefined,
  userId: string | undefined,
) => {
  const hasPlayedRoundSound = useRef(false);
  const hasPlayedGameSound = useRef(false);

  const game = gameWithMetadata?.game;
  const isPlayer1 = game?.player1?.userId === userId;

  const isRoundOver = game?.phase === 'REDRAW';
  const roundResult = isPlayer1
    ? game?.lastRoundResult?.player1_result
    : game?.lastRoundResult?.player2_result;

  const isGameOver = game?.phase === 'END';
  const gameResult = isPlayer1
    ? game?.gameEndResult?.player1_result
    : game?.gameEndResult?.player2_result;

  useEffect(() => {
    if (!isRoundOver) {
      hasPlayedRoundSound.current = false;
      return;
    }
    if (hasPlayedRoundSound.current) return;
    hasPlayedRoundSound.current = true;

    if (roundResult === 'WIN') {
      soundService.playRoundWin();
    } else {
      soundService.playRoundLoss();
    }
  }, [isRoundOver, roundResult]);

  useEffect(() => {
    if (!isGameOver || hasPlayedGameSound.current) return;
    hasPlayedGameSound.current = true;

    if (gameResult === 'WIN') {
      soundService.playGameWin();
    } else {
      soundService.playGameLoss();
    }
  }, [isGameOver, gameResult]);
};
