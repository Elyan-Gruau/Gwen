import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT_ENV_FILE = resolve(__dirname, '../../../.env');
const EXAMPLE_JWT_SECRET = 'your-secret-key-change-in-production';
const LOCAL_MONGODB_URI = 'mongodb://gwen_user:gwen_password@localhost:27017/gwen?authSource=admin';
const ONE_DAY_IN_SECONDS = 24 * 60 * 60;

export const readEnvironment = (variables: NodeJS.ProcessEnv) => {
  const isProduction = variables.NODE_ENV === 'production';
  const jwtSecret = variables.JWT_SECRET || EXAMPLE_JWT_SECRET;

  if (isProduction && jwtSecret === EXAMPLE_JWT_SECRET) {
    throw new Error('JWT_SECRET must be set to a private value in production');
  }

  return {
    port: variables.PORT || 3000,
    corsOrigin: variables.CORS_ORIGIN || 'http://localhost:5173',
    mongoUri: variables.MONGODB_URI || (isProduction ? undefined : LOCAL_MONGODB_URI),
    isDatabaseRequired: isProduction,
    jwtSecret,
    jwtExpirationSeconds: parseInt(variables.JWT_EXPIRATION ?? '', 10) || ONE_DAY_IN_SECONDS,
  };
};

if (existsSync(ROOT_ENV_FILE)) {
  process.loadEnvFile(ROOT_ENV_FILE);
}

export const environment = readEnvironment(process.env);
