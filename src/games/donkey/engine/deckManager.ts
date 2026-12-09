import {
  CARD_RANKS,
  STANDARD_SUITS,
  type StandardCard,
} from '../../../types/playingCard';

/**
 * Creates a standard 52-card playing deck (no Jokers).
 */
export function createStandard52Deck(): StandardCard[] {
  const deck: StandardCard[] = [];
  for (const suit of STANDARD_SUITS) {
    for (const rank of CARD_RANKS) {
      deck.push({
        id: `${suit}-${rank}`,
        kind: 'standard',
        rank,
        suit,
      });
    }
  }
  return deck;
}

/**
 * Returns a new Fisher-Yates shuffled copy of the supplied cards.
 */
export function shuffleCards<T>(
  cards: readonly T[],
  rng: () => number = Math.random
): T[] {
  const copy = [...cards];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const temp = copy[i];
    copy[i] = copy[j];
    copy[j] = temp;
  }
  return copy;
}

/**
 * Deals `cardsPerPlayer` cards to `playerCount` hands from the top of `deck`.
 */
export function dealOpeningHands(
  deck: readonly StandardCard[],
  playerCount: number,
  cardsPerPlayer = 4
): { hands: StandardCard[][]; remainingStock: StandardCard[] } {
  const hands: StandardCard[][] = Array.from({ length: playerCount }, () => []);
  let cursor = 0;

  for (let round = 0; round < cardsPerPlayer; round += 1) {
    for (let seat = 0; seat < playerCount; seat += 1) {
      const card = deck[cursor];
      if (card) {
        hands[seat].push(card);
        cursor += 1;
      }
    }
  }

  return {
    hands,
    remainingStock: deck.slice(cursor),
  };
}

/**
 * Draws one card from `stockPile`. If `stockPile` is empty, shuffles `discardPile`
 * to replenish the stock while keeping player hands untouched.
 */
export function drawFromStockWithRecycle(
  stockPile: readonly StandardCard[],
  discardPile: readonly StandardCard[],
  rng: () => number = Math.random
): {
  drawnCard: StandardCard | null;
  nextStockPile: StandardCard[];
  nextDiscardPile: StandardCard[];
  recycled: boolean;
} {
  if (stockPile.length > 0) {
    return {
      drawnCard: stockPile[0],
      nextStockPile: stockPile.slice(1),
      nextDiscardPile: [...discardPile],
      recycled: false,
    };
  }

  if (discardPile.length === 0) {
    return {
      drawnCard: null,
      nextStockPile: [],
      nextDiscardPile: [],
      recycled: false,
    };
  }

  const replenished = shuffleCards(discardPile, rng);
  return {
    drawnCard: replenished[0] ?? null,
    nextStockPile: replenished.slice(1),
    nextDiscardPile: [],
    recycled: true,
  };
}

/**
 * Verifies strict 52-card conservation (no duplicates, no missing cards).
 */
export function verifyCardConservation(
  hands: readonly (readonly StandardCard[])[],
  stockPile: readonly StandardCard[],
  discardPile: readonly StandardCard[]
): { valid: boolean; totalCount: number; uniqueCount: number } {
  const all: StandardCard[] = [
    ...hands.flat(),
    ...stockPile,
    ...discardPile,
  ];
  const uniqueIds = new Set(all.map((c) => c.id));
  return {
    valid: all.length === 52 && uniqueIds.size === 52,
    totalCount: all.length,
    uniqueCount: uniqueIds.size,
  };
}
