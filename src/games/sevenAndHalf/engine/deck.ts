import {
  STANDARD_SUITS,
  SUIT_SYMBOLS,
  formatRankLabel,
} from '../../../types/playingCard';
import type { SevenAndHalfCard, SevenAndHalfRank } from './types';

export const SEVEN_AND_HALF_RANKS: readonly SevenAndHalfRank[] = [
  1, 2, 3, 4, 5, 6, 7, 11, 12, 13,
];

export function getBaseCardValue(rank: SevenAndHalfRank): number {
  if (rank >= 11) return 0.5;
  return rank;
}

/**
 * Builds the traditional 40-card 7½ deck: Aces through 7s and J, Q, K across all 4 suits.
 * All 8s, 9s, and 10s are excluded.
 */
export function createDeck(): SevenAndHalfCard[] {
  const deck: SevenAndHalfCard[] = [];
  for (const suit of STANDARD_SUITS) {
    for (const rank of SEVEN_AND_HALF_RANKS) {
      deck.push({
        id: `${suit}-${rank}`,
        kind: 'standard',
        suit,
        rank,
        baseValue: getBaseCardValue(rank),
      });
    }
  }
  return deck;
}

export function shuffleDeck(
  cards: readonly SevenAndHalfCard[],
  rng: () => number = Math.random
): SevenAndHalfCard[] {
  const copy = [...cards];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function cutDeck(
  cards: readonly SevenAndHalfCard[],
  cutIndex: number
): SevenAndHalfCard[] {
  if (cards.length <= 1) return [...cards];
  const clamped = Math.max(1, Math.min(cards.length - 1, Math.round(cutIndex)));
  return [...cards.slice(clamped), ...cards.slice(0, clamped)];
}

export function drawCard(deck: readonly SevenAndHalfCard[]): {
  card: SevenAndHalfCard | null;
  remainingDeck: SevenAndHalfCard[];
} {
  if (deck.length === 0) {
    return { card: null, remainingDeck: [] };
  }
  return {
    card: deck[0],
    remainingDeck: deck.slice(1),
  };
}

export function formatSevenAndHalfCardLabel(card: SevenAndHalfCard): string {
  return `${formatRankLabel(card.rank)}${SUIT_SYMBOLS[card.suit]}`;
}
