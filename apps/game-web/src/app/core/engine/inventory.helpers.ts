import { CardQuality, CardTier, InventoryCard } from '../models/game-save.models';

/**
 * Pure inventory mutation helpers shared across LocalGameEngineService.
 * Keeps mock backend engine operations concise and consistent without
 * altering the GameEngineApi contract.
 */
export function addInventoryCards(
  inventory: InventoryCard[],
  cardId: string,
  tier: CardTier,
  qty: number,
  createUid: () => string,
  quality: CardQuality = 'normal',
): void {
  for (let i = 0; i < qty; i++) {
    inventory.push({
      uid: createUid(),
      cardId,
      tier,
      quality,
    });
  }
}

export function removeInventoryCards(
  inventory: InventoryCard[],
  cardId: string,
  qty: number,
  quality?: CardQuality,
): InventoryCard[] {
  let remaining = qty;
  return inventory.filter((card) => {
    const matchesQuality = quality === undefined || (card.quality ?? 'normal') === quality;
    if (remaining > 0 && card.cardId === cardId && matchesQuality) {
      remaining -= 1;
      return false;
    }
    return true;
  });
}
