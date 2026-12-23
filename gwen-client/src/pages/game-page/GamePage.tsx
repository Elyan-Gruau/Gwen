import { useParams } from 'react-router-dom';
import GameView from '../../components/game-view/GameView';
import { Game } from 'gwen-common';
import styles from './GamePage.module.scss';
import {
  type DTOGameWithMetadata,
  useGetGameWithMetadataById,
  useStartRound,
} from 'gwen-generated-api';
import Spinner from '../../components/spinner/Spinner';
import { GameMapper } from '../../services/GameMapper';
import { useAuthContext } from '../../contexts/AuthContext';
import { useCallback, useEffect, useRef, useState } from 'react';
import { soundService } from '../../services/SoundService';

const GamePage = () => {
  const { gameId } = useParams<{ gameId: string }>();
  const { user } = useAuthContext();
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [dismissedRound, setDismissedRound] = useState<number | null>(null);

  // Poll game state every 1 second
  const {
    data: game,
    isLoading,
    refetch,
  } = useGetGameWithMetadataById(gameId!, {
    query: {
      refetchInterval: 1000,
    },
  });

  // Retried because nothing else starts the round if this request is lost
  const { mutate: startRound } = useStartRound({ mutation: { retry: 3 } });

  const phase = game?.game.phase;
  const lastRound = game?.game.lastRoundResult?.round ?? null;
  const showRoundEnd = phase === 'REDRAW' && dismissedRound !== lastRound;
  const showGameEnd = phase === 'END';

  const soundedRoundRef = useRef(false);
  const soundedGameRef = useRef(false);

  // Play a sound when a round ends (phase transitions to REDRAW)
  useEffect(() => {
    if (game?.game.phase !== 'REDRAW') {
      soundedRoundRef.current = false;
      return;
    }
    if (soundedRoundRef.current) return;
    soundedRoundRef.current = true;

    const roundResult = game.game.lastRoundResult;
    const myResult =
      game.game.player1?.userId === user?.id
        ? roundResult?.player1_result
        : roundResult?.player2_result;
    if (myResult === 'WIN') {
      soundService.playRoundWin();
    } else {
      soundService.playRoundLoss();
    }
  }, [game, user]);

  // Play a sound when the game ends (phase transitions to END)
  useEffect(() => {
    if (game?.game.phase !== 'END' || soundedGameRef.current) return;
    soundedGameRef.current = true;

    const endResult = game.game.gameEndResult;
    const myResult =
      endResult?.player1_id === user?.id ? endResult?.player1_result : endResult?.player2_result;
    if (myResult === 'WIN') {
      soundService.playGameWin();
    } else {
      soundService.playGameLoss();
    }
  }, [game, user]);

  // Start the first round as soon as the game is loaded
  useEffect(() => {
    if (phase === 'WAITING_FOR_PLAYERS' || phase === 'FLIP_COIN') {
      startRound({ gameId: gameId! }, { onSuccess: () => void refetch() });
    }
  }, [phase, gameId, startRound, refetch]);

  // Start the next round once the round result has been shown
  const handleRoundEndComplete = useCallback(() => {
    setDismissedRound(lastRound);
    startRound({ gameId: gameId! }, { onSuccess: () => void refetch() });
  }, [lastRound, gameId, startRound, refetch]);

  useEffect(() => {
    // Clear selected card when it's not your turn
    if (game && user && game.game.currentPlayerTurnUserId !== user.id) {
      setSelectedCardId(null);
    }
  }, [game, user]);

  if (isLoading) {
    return <Spinner />;
  }

  if (!game) {
    return <div>No game found with id {gameId}</div>;
  }

  const style = {
    // TODO replace the url with an URL provider
    backgroundImage: 'url(/data-packs/the-witcher/board/background.png)',
  };

  return (
    <div className={styles.gamePage} style={style}>
      <GameView
        game={toModel(game)}
        gameMetadata={game}
        selectedCardId={selectedCardId}
        onSelectCard={setSelectedCardId}
        gameId={gameId!}
        refetchGame={refetch}
        showRoundEnd={showRoundEnd}
        onRoundEndComplete={handleRoundEndComplete}
        showGameEnd={showGameEnd}
      />
    </div>
  );
};

const toModel = (gameWithMetadata: DTOGameWithMetadata): Game => {
  return GameMapper.toModel(gameWithMetadata.game);
};

export default GamePage;
