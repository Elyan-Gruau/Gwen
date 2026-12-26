import express, { type Express } from 'express';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';
import { specs } from './config/swagger.js';
import { RegisterRoutes } from './generated/routes';
import { handleError, handleUnknownRoute } from './http/errorHandlers.js';

export const createApp = (corsOrigin: string): Express => {
  const app = express();

  app.use(
    cors({
      origin: corsOrigin,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );
  app.use(express.json());

  app.use('/api-docs', swaggerUi.serve);
  app.get('/api-docs', swaggerUi.setup(specs));
  app.get('/api/openapi.json', (_request, response) => {
    response.json(specs);
  });

  RegisterRoutes(app);

  app.use(handleUnknownRoute);
  app.use(handleError);

  return app;
};
