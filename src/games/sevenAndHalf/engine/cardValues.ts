import { getBaseCardValue } from './deck';
import type {
  HandEvaluation,
  SevenAndHalfCard,
  SevenAndHalfRulesConfig,
  WildCardOption,
} from './types';

export const DEFAULT_SEVEN_AND_HALF_RULES: SevenAndHalfRulesConfig = {
  sessionMode: 'chips',
  dealerWinsTies: true,
  dealerChangesOnSevenAndHalf: true,
  naturalSevenAndHalf: {
    enabled: false,
    beatsRegularSevenAndHalf: true,
    doublePayout: true,
    autoTakeoverBank: true,
  },
  wildCard: {
    enabled: false,
    cardKey: 'diamonds-13',
    allowedValues: [0.5, 1, 2, 3, 4, 5, 6, 7],
  },
  pairOfSevens: {
    enabled: false,
    doublePayout: false,
  },
  playerStartingBalance: 100,
  dealerStartingBankroll: 500,
  minStake: 5,
  maxStake: 50,
  stakeMode: 'variable',
  roundLimit: null,
  allowOptionalCut: true,
  botThinkingDelayMs: 650,
  soundEnabled: true,
};

export const WILD_CARD_LABELS: Record<WildCardOption, string> = {
  'diamonds-13': 'King of Diamonds (K♦)',
  'hearts-7': 'Seven of Hearts (7♥)',
  'spades-1': 'Ace of Spades (A♠)',
};

export function getCardValue(card: SevenAndHalfCard): number {
  return getBaseCardValue(card.rank);
}

export function isBust(total: number): boolean {
  return total > 7.5 + 1e-9;
}

export function isPerfectSevenAndHalf(total: number): boolean {
  return Math.abs(total - 7.5) < 1e-9;
}

export function canHit(evaluation: HandEvaluation): boolean {
  if (evaluation.isPairOfSevens) return false;
  return !evaluation.isBust && !evaluation.isSevenAndHalf;
}

export function formatHalfTotal(total: number): string {
  const rounded = Math.round(total * 2) / 2;
  const whole = Math.floor(rounded);
  const hasHalf = Math.abs(rounded - whole - 0.5) < 1e-6;
  if (!hasHalf) return String(whole);
  return whole === 0 ? '½' : `${whole}½`;
}

export function calculateHandTotal(
  cards: readonly SevenAndHalfCard[],
  rules: Pick<
    SevenAndHalfRulesConfig,
    'wildCard' | 'naturalSevenAndHalf' | 'pairOfSevens'
  > = DEFAULT_SEVEN_AND_HALF_RULES
): number {
  return evaluateHand(cards, rules).total;
}

export function evaluateHand(
  cards: readonly SevenAndHalfCard[],
  rules: Pick<
    SevenAndHalfRulesConfig,
    'wildCard' | 'naturalSevenAndHalf' | 'pairOfSevens'
  > = DEFAULT_SEVEN_AND_HALF_RULES
): HandEvaluation {
  if (cards.length === 0) {
    return {
      total: 0,
      isBust: false,
      isSevenAndHalf: false,
      isNaturalSevenAndHalf: false,
      isPairOfSevens: false,
      wildCardUsed: false,
      wildAssignedValue: null,
    };
  }

  // Optional Pair of Sevens variation
  if (
    rules.pairOfSevens.enabled &&
    cards.length === 2 &&
    cards[0].rank === 7 &&
    cards[1].rank === 7
  ) {
    return {
      total: 7.5,
      isBust: false,
      isSevenAndHalf: true,
      isNaturalSevenAndHalf: false,
      isPairOfSevens: true,
      wildCardUsed: false,
      wildAssignedValue: null,
    };
  }

  const wildCard = rules.wildCard.enabled
    ? cards.find((c) => c.id === rules.wildCard.cardKey)
    : undefined;

  if (!wildCard) {
    const total = cards.reduce((sum, card) => sum + getCardValue(card), 0);
    const exact = isPerfectSevenAndHalf(total);
    const isNatural =
      rules.naturalSevenAndHalf.enabled &&
      exact &&
      cards.length === 2 &&
      cards.some((c) => c.rank === 7) &&
      cards.some((c) => c.rank >= 11);

    return {
      total,
      isBust: isBust(total),
      isSevenAndHalf: exact,
      isNaturalSevenAndHalf: isNatural,
      isPairOfSevens: false,
      wildCardUsed: false,
      wildAssignedValue: null,
    };
  }

  // Evaluate optimal allowed wild-card value
  const fixedTotal = cards
    .filter((c) => c.id !== wildCard.id)
    .reduce((sum, c) => sum + getCardValue(c), 0);

  const candidates =
    rules.wildCard.allowedValues.length > 0
      ? rules.wildCard.allowedValues
      : [0.5, 1, 2, 3, 4, 5, 6, 7];

  let bestNonBustTotal = -Infinity;
  let bestNonBustValue: number | null = null;
  let lowestBustTotal = Infinity;
  let lowestBustValue = candidates[0] ?? 0.5;

  for (const val of candidates) {
    const candidateTotal = fixedTotal + val;
    if (!isBust(candidateTotal)) {
      if (candidateTotal > bestNonBustTotal) {
        bestNonBustTotal = candidateTotal;
        bestNonBustValue = val;
      }
    } else if (candidateTotal < lowestBustTotal) {
      lowestBustTotal = candidateTotal;
      lowestBustValue = val;
    }
  }

  const chosenValue =
    bestNonBustValue !== null ? bestNonBustValue : lowestBustValue;
  const finalTotal =
    bestNonBustValue !== null ? bestNonBustTotal : lowestBustTotal;
  const exact = isPerfectSevenAndHalf(finalTotal);

  const isNatural =
    rules.naturalSevenAndHalf.enabled &&
    exact &&
    cards.length === 2 &&
    ((cards.some((c) => c.rank === 7) && cards.some((c) => c.rank >= 11)) ||
      (chosenValue === 0.5 && cards.some((c) => c.rank === 7)) ||
      (chosenValue === 7 && cards.some((c) => c.rank >= 11)));

  return {
    total: finalTotal,
    isBust: isBust(finalTotal),
    isSevenAndHalf: exact,
    isNaturalSevenAndHalf: isNatural,
    isPairOfSevens: false,
    wildCardUsed: true,
    wildAssignedValue: chosenValue,
  };
}

/**
 * Returns > 0 if player beats dealer, 0 if tied, < 0 if dealer strictly beats player.
 */
export function compareNonBustHands(
  playerEval: HandEvaluation,
  dealerEval: HandEvaluation,
  rules: Pick<SevenAndHalfRulesConfig, 'naturalSevenAndHalf' | 'pairOfSevens'>
): number {
  // Optional Pair of Sevens ranking
  if (rules.pairOfSevens.enabled) {
    if (playerEval.isPairOfSevens && !dealerEval.isPairOfSevens) {
      return dealerEval.isNaturalSevenAndHalf ? -1 : 1;
    }
    if (!playerEval.isPairOfSevens && dealerEval.isPairOfSevens) {
      return playerEval.isNaturalSevenAndHalf ? 1 : -1;
    }
  }

  // Optional Natural 7½ vs regular 7½
  if (
    rules.naturalSevenAndHalf.enabled &&
    rules.naturalSevenAndHalf.beatsRegularSevenAndHalf &&
    playerEval.isSevenAndHalf &&
    dealerEval.isSevenAndHalf
  ) {
    if (playerEval.isNaturalSevenAndHalf && !dealerEval.isNaturalSevenAndHalf) {
      return 1;
    }
    if (!playerEval.isNaturalSevenAndHalf && dealerEval.isNaturalSevenAndHalf) {
      return -1;
    }
  }

  if (Math.abs(playerEval.total - dealerEval.total) < 1e-9) {
    return 0;
  }
  return playerEval.total > dealerEval.total ? 1 : -1;
}
