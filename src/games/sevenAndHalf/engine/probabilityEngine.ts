import { evaluateHand } from './cardValues';
import { createDeck } from './deck';
import type {
  BotObservation,
  BotPlayerObservation,
  SevenAndHalfCard,
  SevenAndHalfRulesConfig,
} from './types';

export interface DrawOutcomeProbabilities {
  totalUnseenCount: number;
  bustProbability: number;
  exactSevenAndHalfProbability: number;
  improveProbability: number;
  expectedFinalTotalAfterHit: number;
}

/**
 * Computes all cards from the 40-card deck that have NOT been publicly revealed
 * and are not in the bot's own hand. Strictly zero peeking at future deck order
 * or hidden opponent initial cards.
 */
export function getUnseenCards(
  observation: Pick<BotObservation, 'ownCards' | 'visibleCards'>
): SevenAndHalfCard[] {
  const knownIds = new Set<string>();
  for (const card of observation.ownCards) {
    knownIds.add(card.id);
  }
  for (const card of observation.visibleCards) {
    knownIds.add(card.id);
  }

  return createDeck().filter((card) => !knownIds.has(card.id));
}

export function computeDrawProbabilities(
  ownCards: readonly SevenAndHalfCard[],
  unseenPool: readonly SevenAndHalfCard[],
  rules: SevenAndHalfRulesConfig
): DrawOutcomeProbabilities {
  const currentEval = evaluateHand(ownCards, rules);
  if (unseenPool.length === 0 || currentEval.isBust || currentEval.isSevenAndHalf) {
    return {
      totalUnseenCount: unseenPool.length,
      bustProbability: currentEval.isBust ? 1 : 0,
      exactSevenAndHalfProbability: currentEval.isSevenAndHalf ? 1 : 0,
      improveProbability: 0,
      expectedFinalTotalAfterHit: currentEval.total,
    };
  }

  let bustCount = 0;
  let exactCount = 0;
  let improveCount = 0;
  let totalSum = 0;

  for (const candidate of unseenPool) {
    const nextEval = evaluateHand([...ownCards, candidate], rules);
    if (nextEval.isBust) {
      bustCount += 1;
      totalSum += 0; // bust loses immediately
    } else {
      if (nextEval.isSevenAndHalf) {
        exactCount += 1;
      }
      if (nextEval.total > currentEval.total) {
        improveCount += 1;
      }
      totalSum += nextEval.total;
    }
  }

  const n = unseenPool.length;
  return {
    totalUnseenCount: n,
    bustProbability: bustCount / n,
    exactSevenAndHalfProbability: exactCount / n,
    improveProbability: improveCount / n,
    expectedFinalTotalAfterHit: totalSum / n,
  };
}

/**
 * Estimates an opponent's likely hand total distribution given their visible
 * face-up cards, status, and the unseen card pool.
 */
export function estimateOpponentHandDistribution(
  opponent: BotPlayerObservation,
  unseenPool: readonly SevenAndHalfCard[],
  rules: SevenAndHalfRulesConfig
): { total: number; prob: number }[] {
  if (opponent.status === 'bust' || opponent.status === 'sat-out') {
    return [];
  }

  // If the opponent's initial card is already revealed (e.g. perfect 7½), their total is known exactly
  if (!opponent.hasHiddenInitialCard) {
    const exactEval = evaluateHand(opponent.visibleCards, rules);
    return [{ total: exactEval.total, prob: 1 }];
  }

  if (unseenPool.length === 0) {
    return [{ total: Math.min(7.5, opponent.exposedTotal + 3), prob: 1 }];
  }

  // Condition on valid (non-busting) hidden initial cards when player hasn't busted
  const validTotals: number[] = [];
  for (const hiddenCandidate of unseenPool) {
    const evalHand = evaluateHand(
      [hiddenCandidate, ...opponent.visibleCards],
      rules
    );
    if (!evalHand.isBust) {
      validTotals.push(evalHand.total);
    }
  }

  if (validTotals.length === 0) {
    return [{ total: Math.min(7.5, opponent.exposedTotal + 1), prob: 1 }];
  }

  const counts = new Map<number, number>();
  for (const total of validTotals) {
    counts.set(total, (counts.get(total) ?? 0) + 1);
  }

  const denom = validTotals.length;
  return Array.from(counts.entries()).map(([total, count]) => ({
    total,
    prob: count / denom,
  }));
}
