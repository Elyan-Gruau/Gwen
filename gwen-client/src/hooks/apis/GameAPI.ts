import { useMutation } from '@tanstack/react-query';
import axios from 'axios';

export const useResignGame = () =>
  useMutation({
    mutationFn: ({ gameId }: { gameId: string }) =>
      axios.post(`/games/${gameId}/resign`).then((r) => r.data),
  });
