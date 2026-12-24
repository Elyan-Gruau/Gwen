import type { Request } from 'express';
import type { Socket } from 'socket.io';
import { jwtService } from './jwt.js';

type AuthenticatedUser = { userId: string };

export type AuthenticatedRequest = Request & { user: AuthenticatedUser };

const BEARER_PREFIX = 'Bearer ';

const httpError = (status: number, message: string) =>
  Object.assign(new Error(message), { status });

const readBearerToken = (request: Request): string => {
  const { authorization } = request.headers;
  if (!authorization?.startsWith(BEARER_PREFIX)) {
    throw httpError(401, 'Missing or invalid Authorization header');
  }
  return authorization.substring(BEARER_PREFIX.length);
};

const authenticate = (token: string): AuthenticatedUser => {
  try {
    return { userId: jwtService.extractUserId(token) };
  } catch {
    throw httpError(401, 'Invalid or expired token');
  }
};

export async function expressAuthentication(
  request: Request,
  securityName: string,
  scopes: string[] = [],
): Promise<AuthenticatedUser> {
  if (securityName !== 'jwt') {
    throw new Error('Unsupported security scheme');
  }

  const user = authenticate(readBearerToken(request));

  if (scopes.includes('account-owner') && request.params.userId !== user.userId) {
    throw httpError(403, 'This resource belongs to another user');
  }

  return user;
}

export function authenticateSocket(socket: Socket, next: (error?: Error) => void) {
  try {
    socket.data.userId = authenticate(socket.handshake.auth.token).userId;
    next();
  } catch (error) {
    next(error as Error);
  }
}
