import { readEnvironment } from '../../config/environment';

describe('Environment', () => {
  it.each([undefined, '', 'your-secret-key-change-in-production'])(
    'should refuse to run in production with %p as JWT secret',
    (JWT_SECRET) => {
      expect(() => readEnvironment({ NODE_ENV: 'production', JWT_SECRET })).toThrow('JWT_SECRET');
    },
  );

  it('should run in production with a private JWT secret', () => {
    const { jwtSecret } = readEnvironment({ NODE_ENV: 'production', JWT_SECRET: 'private' });

    expect(jwtSecret).toBe('private');
  });

  it('should require the database configured in production', () => {
    const production = { NODE_ENV: 'production', JWT_SECRET: 'private' };

    expect(readEnvironment(production).mongoUri).toBeUndefined();
    expect(
      readEnvironment({ ...production, MONGODB_URI: 'mongodb://database/gwen' }),
    ).toMatchObject({
      mongoUri: 'mongodb://database/gwen',
      isDatabaseRequired: true,
    });
  });

  it('should run without any configuration in development', () => {
    expect(readEnvironment({})).toMatchObject({
      port: 3000,
      corsOrigin: 'http://localhost:5173',
      jwtExpirationSeconds: 86400,
    });
  });

  it('should use the configured values', () => {
    const variables = {
      PORT: '4000',
      CORS_ORIGIN: 'https://gwen.example.com',
      MONGODB_URI: 'mongodb://database/gwen',
      JWT_EXPIRATION: '3600',
    };

    expect(readEnvironment(variables)).toMatchObject({
      port: '4000',
      corsOrigin: 'https://gwen.example.com',
      mongoUri: 'mongodb://database/gwen',
      jwtExpirationSeconds: 3600,
    });
  });
});
