import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import {
  MATCHMAKING_ERROR,
  MATCHMAKING_FOUND,
  MATCHMAKING_JOIN,
  MATCHMAKING_JOINED,
  MATCHMAKING_LEAVE,
  MATCHMAKING_POOL_SIZE,
} from 'gwen-common';
import { getGameURL } from '../../utils/URLProvider';
import { API_BASE_URL } from '../../constants/api';
import { getAuthToken } from './AuthAPI';

const SOCKET_BASE_URL = import.meta.env.VITE_SOCKET_URL || API_BASE_URL.replace(/\/api\/?$/, '');

export type UseMatchmakingResult = {
  isSearching: boolean;
  error: string | null;
  queuePosition: number;
  poolSize: number;
  searchRange?: { minElo: number; maxElo: number; range: number } | null;
  searchTimeMs: number;
};

export const useMatchmaking = (deckId: string | null): UseMatchmakingResult => {
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queuePosition, setQueuePosition] = useState(0);
  const [poolSize, setPoolSize] = useState(0);
  const [searchRange, setSearchRange] = useState<{
    minElo: number;
    maxElo: number;
    range: number;
  } | null>(null);
  const [searchStartTime, setSearchStartTime] = useState<number | null>(null);
  const [searchTimeMs, setSearchTimeMs] = useState(0);
  const [userElo, setUserElo] = useState(1200); // default ELO

  useEffect(() => {
    if (!deckId) {
      return;
    }

    const newSocket = io(SOCKET_BASE_URL, {
      auth: (sendCredentials) => sendCredentials({ token: getAuthToken() }),
    });

    const joinQueue = () => {
      setError(null);
      newSocket.emit(MATCHMAKING_JOIN, { deckId });
    };

    newSocket.on('connect', joinQueue);
    newSocket.on('disconnect', () => setIsSearching(false));

    newSocket.on('connect_error', () => {
      const isRefusedByServer = !newSocket.active;
      setError(
        isRefusedByServer
          ? 'Your session has expired, please log in again'
          : 'Unable to reach the server, trying again...',
      );
    });

    // Server events
    newSocket.on(MATCHMAKING_JOINED, (data) => {
      setIsSearching(true);
      setQueuePosition(data.position);
      setSearchRange(data.searchRange || null);
      setUserElo(
        data.searchRange?.minElo ? (data.searchRange.minElo + data.searchRange.maxElo) / 2 : 1200,
      );
      setSearchStartTime(Date.now());
    });

    newSocket.on(MATCHMAKING_ERROR, (data) => {
      setIsSearching(false);
      setError(data.message);
    });

    newSocket.on(MATCHMAKING_POOL_SIZE, (data) => {
      setPoolSize(data.size ?? 0);
    });

    newSocket.on(MATCHMAKING_FOUND, (data) => {
      // Redirect to game page
      window.location.href = getGameURL(data.gameId);
    });

    const handleBeforeUnload = () => {
      // Notify the server that the user is leaving the queue
      newSocket.emit(MATCHMAKING_LEAVE);
    };

    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      // Notify the server that the user is leaving the queue
      newSocket.emit(MATCHMAKING_LEAVE);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      // Then close the socket connection
      newSocket.disconnect();
    };
  }, [deckId]);

  // Update search time and range every 500ms
  useEffect(() => {
    if (!isSearching || !searchStartTime) {
      return;
    }

    const interval = setInterval(() => {
      const elapsedMs = Date.now() - searchStartTime;
      setSearchTimeMs(elapsedMs);

      // Calculate expanding range
      const range = 100 + Math.floor(elapsedMs / 5000) * 50;
      setSearchRange({
        minElo: Math.max(0, userElo - range),
        maxElo: userElo + range,
        range,
      });
    }, 500);

    return () => clearInterval(interval);
  }, [isSearching, searchStartTime, userElo]);

  return {
    isSearching,
    error,
    queuePosition,
    poolSize,
    searchRange,
    searchTimeMs,
  };
};
