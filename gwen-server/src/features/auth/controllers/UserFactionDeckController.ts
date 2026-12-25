import {
  Body,
  Controller,
  Delete,
  Get,
  Path,
  Patch,
  Put,
  Response,
  Route,
  Security,
  SuccessResponse,
  Tags,
} from 'tsoa';
import { UserFactionDeckService } from '../services/UserFactionDeckService.js';
import { UserService } from '../services/UserService.js';
import { FactionNotFoundException } from '../exceptions/FactionNotFoundException.js';
import { InvalidDeckException } from '../exceptions/InvalidDeckException.js';
import { UserNotFoundException } from '../exceptions/UserNotFoundException.js';
import type {
  DTOUpdateUserFactionDeckRequest,
  DTOUserFactionDeck,
} from '../dtos/DTOUserFactionDeck.js';
import type { DBUserFactionDeck } from '../model/DBUserFactionDeck.js';

const userFactionDeckService = new UserFactionDeckService();
const userService = new UserService();

@Route('user')
@Tags('User Faction Decks')
@Security('jwt', ['account-owner'])
@Response('401', 'Unauthorized')
@Response('403', 'Not the owner of the account')
export class UserFactionDeckController extends Controller {
  @Get('{userId}/decks')
  @SuccessResponse('200', 'List of user faction decks')
  @Response('500', 'Server error')
  public async getUserFactionDecks(@Path() userId: string): Promise<DTOUserFactionDeck[]> {
    try {
      const decks = await userFactionDeckService.getUserFactionDecks(userId);
      return decks.map((deck) => this.toDto(deck));
    } catch {
      return this.throwHttpError('Failed to fetch user faction decks', 500);
    }
  }

  @Get('{userId}/decks/{factionId}')
  @SuccessResponse('200', 'User faction deck')
  @Response('500', 'Server error')
  public async getOrCreateUserFactionDeck(
    @Path() userId: string,
    @Path() factionId: string,
  ): Promise<DTOUserFactionDeck> {
    try {
      const deck = await userFactionDeckService.getOrCreateUserFactionDeck(userId, factionId);
      return this.toDto(deck);
    } catch (error) {
      if (error instanceof FactionNotFoundException) {
        return this.throwHttpError(error.message, 404);
      }
      return this.throwHttpError('Failed to fetch user faction deck', 500);
    }
  }

  @Put('{userId}/decks/{factionId}')
  @SuccessResponse('200', 'Faction deck updated')
  @Response('500', 'Server error')
  public async updateUserFactionDeck(
    @Path() userId: string,
    @Path() factionId: string,
    @Body() body: DTOUpdateUserFactionDeckRequest,
  ): Promise<DTOUserFactionDeck> {
    try {
      let existingDeck = await userFactionDeckService.getUserFactionDeck(userId, factionId);

      // Create deck if it doesn't exist
      if (!existingDeck) {
        existingDeck = await userFactionDeckService.getOrCreateUserFactionDeck(userId, factionId);
      }

      const deckToUpdate: DBUserFactionDeck = {
        ...existingDeck,
        leader_card_id:
          body.leaderCardId === undefined ? existingDeck.leader_card_id : body.leaderCardId,
        unit_card_ids: body.unitCardIds ?? existingDeck.unit_card_ids,
        special_card_ids: body.specialCardIds ?? existingDeck.special_card_ids,
      };

      const result = await userFactionDeckService.updateUserFactionDeck(deckToUpdate);
      return this.toDto(result);
    } catch (error) {
      if (error instanceof FactionNotFoundException) {
        return this.throwHttpError(error.message, 404);
      }
      if (error instanceof InvalidDeckException) {
        return this.throwHttpError(error.message, 400);
      }
      console.error('Error updating user faction deck:', error);
      return this.throwHttpError('Failed to update user faction deck', 500);
    }
  }

  @Delete('{userId}/decks/{factionId}')
  @SuccessResponse('204', 'Faction deck deleted')
  @Response('404', 'Deck not found')
  @Response('500', 'Server error')
  public async deleteUserFactionDeck(
    @Path() userId: string,
    @Path() factionId: string,
  ): Promise<void> {
    try {
      const success = await userFactionDeckService.deleteUserFactionDeck(userId, factionId);
      if (!success) {
        return this.throwHttpError('Deck not found', 404);
      }

      this.setStatus(204);
      return;
    } catch {
      return this.throwHttpError('Failed to delete user faction deck', 500);
    }
  }

  @Patch('{userId}/favorite')
  @SuccessResponse('200', 'Favorite deck updated')
  @Response('404', 'User not found')
  @Response('500', 'Server error')
  public async setFavoriteDeck(
    @Path() userId: string,
    @Body() body: { factionId: string | null },
  ): Promise<{ favorite_deck: string | null | undefined }> {
    try {
      await userService.setFavoriteDeck(userId, body.factionId);
      return { favorite_deck: body.factionId };
    } catch (error) {
      if (error instanceof UserNotFoundException) {
        return this.throwHttpError('User not found', 404);
      }
      console.error('Error setting favorite deck:', error);
      return this.throwHttpError('Failed to set favorite deck', 500);
    }
  }

  @Get('{userId}/favorite')
  @SuccessResponse('200', 'User favorite deck')
  @Response('404', 'User not found')
  @Response('500', 'Server error')
  public async getFavoriteDeck(
    @Path() userId: string,
  ): Promise<{ favorite_deck: string | null | undefined }> {
    try {
      const favoriteDeck = await userService.getFavoriteDeck(userId);
      return { favorite_deck: favoriteDeck };
    } catch (error) {
      if (error instanceof UserNotFoundException) {
        return this.throwHttpError('User not found', 404);
      }
      console.error('Error getting favorite deck:', error);
      return this.throwHttpError('Failed to get favorite deck', 500);
    }
  }

  private toDto(deck: DBUserFactionDeck): DTOUserFactionDeck {
    return {
      _id: deck._id?.toString(),
      user_id: deck.user_id,
      faction_id: deck.faction_id,
      leader_card_id: deck.leader_card_id,
      unit_card_ids: deck.unit_card_ids,
      special_card_ids: deck.special_card_ids,
      created_at: deck.created_at?.toISOString(),
      updated_at: deck.updated_at?.toISOString(),
    };
  }

  private throwHttpError(message: string, status: number): never {
    this.setStatus(status);
    const httpError = new Error(message) as Error & { status?: number };
    httpError.status = status;
    throw httpError;
  }
}
