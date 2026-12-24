import { JwtService } from '../features/auth/services/JwtService.js';

const ONE_DAY_IN_SECONDS = 24 * 60 * 60;

const secret = process.env.JWT_SECRET || 'your-secret-key';
const expirationSeconds = parseInt(process.env.JWT_EXPIRATION ?? '', 10) || ONE_DAY_IN_SECONDS;

export const jwtService = new JwtService(secret, expirationSeconds);
