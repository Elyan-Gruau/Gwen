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
import { useCallback, useEffect, useState } from 'react';
import { useGameSounds } from '../../hooks/useGameSounds';

const START_ROUND_RETRIES = 3;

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

  const { mutate: startRound } = useStartRound({ mutation: { retry: START_ROUND_RETRIES } });

  const phase = game?.game.phase;
  const lastRound = game?.game.lastRoundResult?.round ?? null;
  const isWaitingForFirstRound = phase === 'WAITING_FOR_PLAYERS' || phase === 'FLIP_COIN';
  const showRoundEnd = phase === 'REDRAW' && dismissedRound !== lastRound;
  const showGameEnd = phase === 'END';

  useGameSounds(game, user?.id);

  const startRoundAndRefresh = useCallback(() => {
    startRound({ gameId: gameId! }, { onSuccess: () => void refetch() });
  }, [gameId, startRound, refetch]);

  useEffect(() => {
    if (isWaitingForFirstRound) {
      startRoundAndRefresh();
    }
  }, [isWaitingForFirstRound, startRoundAndRefresh]);

  const dismissRoundEndAndStartNextRound = useCallback(() => {
    setDismissedRound(lastRound);
    startRoundAndRefresh();
  }, [lastRound, startRoundAndRefresh]);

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
        onRoundEndComplete={dismissRoundEndAndStartNextRound}
        showGameEnd={showGameEnd}
      />
    </div>
  );
};

const toModel = (gameWithMetadata: DTOGameWithMetadata): Game => {
  return GameMapper.toModel(gameWithMetadata.game);
};

export default GamePage;
