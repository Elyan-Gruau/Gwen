import React, { createContext, useContext, useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { API_BASE_URL } from '../constants/api';
import { getAuthToken } from '../hooks/apis/AuthAPI';
import { useAuthContext } from './AuthContext';
import type { PlayCardResponse } from 'gwen-common';
import { GAMEPLAY_EVENTS } from 'gwen-common';

type GameplaySocketContextType = {
  socket: Socket | null;
  isConnected: boolean;
  joinGame: (gameId: string) => void;
  playCard: (gameId: string, cardId: string, rowType: 'MELEE' | 'RANGED' | 'SIEGE') => void;
  onGameStateUpdate: ((callback: (data: any) => void) => void) | null;
  onPlayCardResponse: ((callback: (data: PlayCardResponse) => void) => void) | null;
};

const GameplaySocketContext = createContext<GameplaySocketContextType | null>(null);

export const GameplaySocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuthContext();
  const userId = user?.id;
  const [isConnected, setIsConnected] = useState(false);
  const [socket, setSocket] = useState<Socket | null>(null);

  useEffect(() => {
    if (!userId) return;

    const wsBaseUrl = API_BASE_URL.replace(/\/api$/, '');
    const userSocket = io(wsBaseUrl, {
      auth: (sendCredentials) => sendCredentials({ token: getAuthToken() }),
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: 5,
    });

    userSocket.on('connect', () => setIsConnected(true));
    userSocket.on('disconnect', () => setIsConnected(false));
    setSocket(userSocket);

    return () => {
      userSocket.disconnect();
      setSocket(null);
    };
  }, [userId]);

  const joinGame = (gameId: string) => {
    if (socket?.connected) {
      socket.emit('gameplay:join-game', { gameId });
    } else {
      console.warn('Socket not connected, cannot join game. isConnected:', isConnected);
    }
  };

  const playCard = (gameId: string, cardId: string, rowType: 'MELEE' | 'RANGED' | 'SIEGE') => {
    if (socket?.connected) {
      socket.emit(GAMEPLAY_EVENTS.PLAY_CARD, { gameId, cardId, rowType });
    } else {
      console.warn('Socket not connected, cannot play card');
    }
  };

  const onGameStateUpdate = (callback: (data: any) => void) => {
    socket?.on(GAMEPLAY_EVENTS.GAME_STATE_UPDATED, callback);
  };

  const onPlayCardResponse = (callback: (data: PlayCardResponse) => void) => {
    socket?.on(GAMEPLAY_EVENTS.PLAY_CARD_RESPONSE, callback);
  };

  return (
    <GameplaySocketContext.Provider
      value={{
        socket,
        isConnected,
        joinGame,
        playCard,
        onGameStateUpdate,
        onPlayCardResponse,
      }}
    >
      {children}
    </GameplaySocketContext.Provider>
  );
};

export const useGameplaySocket = () => {
  const context = useContext(GameplaySocketContext);
  if (!context) {
    throw new Error('useGameplaySocket must be used within GameplaySocketProvider');
  }
  return context;
};
