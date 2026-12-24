export interface DTOPublicUser {
  id: string;
  username: string;
  bio: string;
  profilePictureUrl?: string | null;
  elo: number;
  favorite_deck?: string | null;
}

export interface DTOUser extends DTOPublicUser {
  email: string;
}

export class DTOLoginResponse {
  public readonly token: string;
  public readonly user: DTOUser;

  constructor(
    token: string,
    userId: string,
    username: string,
    email: string,
    bio: string = '',
    elo: number = 1200,
    profilePictureUrl?: string | null,
  ) {
    this.token = token;
    this.user = {
      id: userId,
      username,
      email,
      bio,
      elo,
      profilePictureUrl,
    };
  }
}
