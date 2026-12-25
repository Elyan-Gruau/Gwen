export class FactionNotFoundException extends Error {
  constructor(factionId: string) {
    super(`Faction ${factionId} not found`);
    this.name = 'FactionNotFoundException';
  }
}
