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
import { HttpError } from '../../../http/HttpError.js';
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
    const decks = await userFactionDeckService.getUserFactionDecks(userId);
    return decks.map((deck) => this.toDto(deck));
  }

  @Get('{userId}/decks/{factionId}')
  @SuccessResponse('200', 'User faction deck')
  @Response('404', 'Faction not found')
  @Response('500', 'Server error')
  public async getOrCreateUserFactionDeck(
    @Path() userId: string,
    @Path() factionId: string,
  ): Promise<DTOUserFactionDeck> {
    return this.toDto(await userFactionDeckService.getOrCreateUserFactionDeck(userId, factionId));
  }

  @Put('{userId}/decks/{factionId}')
  @SuccessResponse('200', 'Faction deck updated')
  @Response('400', 'Card not allowed in this deck')
  @Response('404', 'Faction not found')
  @Response('500', 'Server error')
  public async updateUserFactionDeck(
    @Path() userId: string,
    @Path() factionId: string,
    @Body() body: DTOUpdateUserFactionDeckRequest,
  ): Promise<DTOUserFactionDeck> {
    const existingDeck = await userFactionDeckService.getOrCreateUserFactionDeck(userId, factionId);

    const updatedDeck = await userFactionDeckService.updateUserFactionDeck({
      ...existingDeck,
      leader_card_id:
        body.leaderCardId === undefined ? existingDeck.leader_card_id : body.leaderCardId,
      unit_card_ids: body.unitCardIds ?? existingDeck.unit_card_ids,
      special_card_ids: body.specialCardIds ?? existingDeck.special_card_ids,
    });
    return this.toDto(updatedDeck);
  }

  @Delete('{userId}/decks/{factionId}')
  @SuccessResponse('204', 'Faction deck deleted')
  @Response('404', 'Deck not found')
  @Response('500', 'Server error')
  public async deleteUserFactionDeck(
    @Path() userId: string,
    @Path() factionId: string,
  ): Promise<void> {
    const isDeleted = await userFactionDeckService.deleteUserFactionDeck(userId, factionId);
    if (!isDeleted) {
      throw new HttpError(404, 'Deck not found');
    }
    this.setStatus(204);
  }

  @Patch('{userId}/favorite')
  @SuccessResponse('200', 'Favorite deck updated')
  @Response('404', 'User not found')
  @Response('500', 'Server error')
  public async setFavoriteDeck(
    @Path() userId: string,
    @Body() body: { factionId: string | null },
  ): Promise<{ favorite_deck: string | null | undefined }> {
    await userService.setFavoriteDeck(userId, body.factionId);
    return { favorite_deck: body.factionId };
  }

  @Get('{userId}/favorite')
  @SuccessResponse('200', 'User favorite deck')
  @Response('404', 'User not found')
  @Response('500', 'Server error')
  public async getFavoriteDeck(
    @Path() userId: string,
  ): Promise<{ favorite_deck: string | null | undefined }> {
    return { favorite_deck: await userService.getFavoriteDeck(userId) };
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
}
