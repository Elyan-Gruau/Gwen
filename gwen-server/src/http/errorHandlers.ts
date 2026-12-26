import type { ErrorRequestHandler, RequestHandler } from 'express';

const isClientError = (status: unknown): status is number =>
  typeof status === 'number' && status >= 400 && status < 500;

export const handleUnknownRoute: RequestHandler = (_request, response) => {
  response.status(404).json({ error: 'Route not found' });
};

export const handleError: ErrorRequestHandler = (error, _request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (isClientError(error?.status)) {
    const { status, message, fields } = error;
    response.status(status).json({ error: message || 'Invalid request', fields });
    return;
  }

  console.error('Unexpected error:', error);
  response.status(500).json({ error: 'Internal server error' });
};
