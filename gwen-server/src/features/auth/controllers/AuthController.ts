import {
  Body,
  Controller,
  Get,
  Path,
  Post,
  Request,
  Response,
  Route,
  Security,
  SuccessResponse,
  Tags,
} from 'tsoa';
import type { AuthenticatedRequest } from '../../../config/authentication.js';
import { jwtService } from '../../../config/jwt.js';
import { AuthService } from '../services/AuthService.js';
import { UserService } from '../services/UserService.js';
import { PasswordHasher } from '../services/PasswordHasher.js';
import { UserRepository } from '../repository/UserRepository.js';
import { InvalidCredentialException } from '../exceptions/InvalidCredentialException.js';
import { UserNotFoundException } from '../exceptions/UserNotFoundException.js';
import { IllegalUsernameException } from '../exceptions/IllegalUsernameException.js';
import { IllegalEmailException } from '../exceptions/IllegalEmailException.js';
import { DuplicateUsernameException } from '../exceptions/DuplicateUsernameException.js';
import { DuplicateEmailException } from '../exceptions/DuplicateEmailException.js';
import type { DBUser } from '../model/DBUser.js';
import type { DTOLoginResponse, DTOPublicUser, DTOUser } from '../dtos/DTOLoginResponse.js';

type LoginRequest = {
  username: string;
  password: string;
};

type RegisterRequest = {
  username: string;
  email: string;
  password: string;
};

const userRepository = new UserRepository();
const userService = new UserService(userRepository);
const passwordHasher = new PasswordHasher();
const authService = new AuthService(userService, passwordHasher, jwtService);

@Route('auth')
@Tags('Auth')
export class AuthController extends Controller {
  @Post('login')
  @SuccessResponse('200', 'Login successful')
  @Response('401', 'Invalid credentials')
  public async login(@Body() body: LoginRequest): Promise<DTOLoginResponse> {
    try {
      return await authService.login(body.username, body.password);
    } catch (error) {
      if (error instanceof InvalidCredentialException || error instanceof UserNotFoundException) {
        return this.throwHttpError('Invalid credentials', 401);
      }

      return this.throwHttpError('Unexpected error while logging in', 500);
    }
  }

  @Post('register')
  @SuccessResponse('200', 'Registration successful')
  @Response('400', 'Invalid registration payload')
  @Response('409', 'Username or email already exists')
  public async register(@Body() body: RegisterRequest): Promise<DTOLoginResponse> {
    try {
      return await authService.register(body.username, body.email, body.password);
    } catch (error) {
      if (error instanceof IllegalUsernameException || error instanceof IllegalEmailException) {
        return this.throwHttpError(error.message, 400);
      }

      if (error instanceof DuplicateUsernameException || error instanceof DuplicateEmailException) {
        return this.throwHttpError(error.message, 409);
      }

      return this.throwHttpError('Unexpected error while registering user', 500);
    }
  }

  @Get('me')
  @Security('jwt')
  @SuccessResponse('200', 'Current user fetched')
  @Response('401', 'Unauthorized')
  public async getCurrentUser(@Request() request: AuthenticatedRequest): Promise<DTOUser> {
    try {
      const user = await userService.getUserById(request.user.userId);

      return { ...this.toPublicDto(user), email: user.email };
    } catch (error) {
      if (error instanceof UserNotFoundException) {
        return this.throwHttpError('User not found', 404);
      }

      return this.throwHttpError('Unexpected error while fetching current user', 500);
    }
  }

  @Get('users/{userId}')
  @Security('jwt')
  @SuccessResponse('200', 'User found')
  @Response('401', 'Unauthorized')
  @Response('404', 'User not found')
  public async getUser(@Path() userId: string): Promise<DTOPublicUser> {
    try {
      return this.toPublicDto(await userService.getUserById(userId));
    } catch (error) {
      if (error instanceof UserNotFoundException) {
        return this.throwHttpError('User not found', 404);
      }

      return this.throwHttpError('Unexpected error while fetching user', 500);
    }
  }

  private toPublicDto(user: DBUser): DTOPublicUser {
    return {
      id: user._id?.toString() || '',
      username: user.username,
      bio: user.bio || '',
      profilePictureUrl: user.profilePictureUrl,
      elo: user.elo || 1200,
      favorite_deck: user.favorite_deck || null,
    };
  }

  private throwHttpError(message: string, status: number): never {
    this.setStatus(status);
    const httpError = new Error(message) as Error & { status?: number };
    httpError.status = status;
    throw httpError;
  }
}
