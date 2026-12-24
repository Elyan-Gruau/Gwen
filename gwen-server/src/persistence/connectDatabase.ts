import mongoose from 'mongoose';
import { switchToInMemoryRepositories } from './repositories.js';

type DatabaseSettings = { mongoUri?: string; isDatabaseRequired: boolean };

const OPTIONAL_DATABASE_TIMEOUT_MS = 5000;

const runWithoutDatabase = (reason: string) => {
  switchToInMemoryRepositories();
  console.warn(`${reason}: data is kept in memory and lost when the server stops`);
};

export const connectDatabase = async ({ mongoUri, isDatabaseRequired }: DatabaseSettings) => {
  if (!mongoUri) {
    runWithoutDatabase('MONGODB_URI is not set');
    return;
  }

  try {
    console.log('Connecting to database');
    await mongoose.connect(
      mongoUri,
      isDatabaseRequired ? {} : { serverSelectionTimeoutMS: OPTIONAL_DATABASE_TIMEOUT_MS },
    );
    const { host, name } = mongoose.connection;
    console.log(`MongoDB connected successfully to ${host}/${name}`);
  } catch (error) {
    const isUnreachable = error instanceof mongoose.Error.MongooseServerSelectionError;
    if (isDatabaseRequired || !isUnreachable) throw error;

    await mongoose.disconnect();
    runWithoutDatabase('No database found');
  }
};
