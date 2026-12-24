import { JwtService } from '../features/auth/services/JwtService.js';
import { environment } from './environment.js';

export const jwtService = new JwtService(environment.jwtSecret, environment.jwtExpirationSeconds);
