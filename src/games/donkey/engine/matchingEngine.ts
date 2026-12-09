import type { CardRank, StandardCard, StandardSuit } from '../../../types/playingCard';
import type { DonkeyMatchingRule } from './types';

/**
 * Returns the 4 cards forming a Four of a Kind if present in `hand`, otherwise null.
 */
export function findFourOfAKind(
  hand: readonly StandardCard[]
): StandardCard[] | null {
  if (hand.length < 4) return null;

  const byRank = new Map<CardRank, StandardCard[]>();
  for (const card of hand) {
    const group = byRank.get(card.rank) ?? [];
    group.push(card);
    byRank.set(card.rank, group);
    if (group.length >= 4) {
      return group.slice(0, 4);
    }
  }
  return null;
}

/**
 * Returns the 4 cards forming a Same-Suit set if present in `hand`, otherwise null.
 */
export function findSameSuitSet(
  hand: readonly StandardCard[]
): StandardCard[] | null {
  if (hand.length < 4) return null;

  const bySuit = new Map<StandardSuit, StandardCard[]>();
  for (const card of hand) {
    const group = bySuit.get(card.suit) ?? [];
    group.push(card);
    bySuit.set(card.suit, group);
    if (group.length >= 4) {
      return group.slice(0, 4);
    }
  }
  return null;
}

export function findMatchingSet(
  hand: readonly StandardCard[],
  rule: DonkeyMatchingRule
): StandardCard[] | null {
  return rule === 'same-suit' ? findSameSuitSet(hand) : findFourOfAKind(hand);
}

export function hasValidMatchingSet(
  hand: readonly StandardCard[],
  rule: DonkeyMatchingRule
): boolean {
  return findMatchingSet(hand, rule) !== null;
}

/**
 * Given a 4- or 5-card hand with a completed 4-card set, separates the 4 matching cards
 * from any extra 5th card so the extra card can be cleanly placed into the discard pile.
 */
export function extractCompletedSetAndExtraCard(
  hand: readonly StandardCard[],
  rule: DonkeyMatchingRule
): { setCards: StandardCard[]; extraCard: StandardCard | null } | null {
  const matched = findMatchingSet(hand, rule);
  if (!matched) return null;

  const matchedIds = new Set(matched.map((c) => c.id));
  const extra = hand.find((c) => !matchedIds.has(c.id)) ?? null;
  return {
    setCards: matched,
    extraCard: extra,
  };
}
