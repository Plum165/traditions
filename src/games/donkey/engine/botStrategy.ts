import type { BotDifficulty } from '../../../types/multiplayer';
import type { CardRank, StandardCard, StandardSuit } from '../../../types/playingCard';
import type {
  BotDonkeyObservation,
  DonkeyGameState,
  DonkeyMatchingRule,
} from './types';

/**
 * Builds a strict, cheat-free observation object for the specified bot seat.
 * Never exposes stock order or other players' private hands.
 */
export function createBotDonkeyObservation(
  state: DonkeyGameState,
  botPlayerId: string
): BotDonkeyObservation {
  const botPlayer = state.players.find((p) => p.id === botPlayerId);
  if (!botPlayer) {
    throw new Error(`Bot player "${botPlayerId}" not found.`);
  }

  return {
    ownPlayerId: botPlayer.id,
    ownHand: [...botPlayer.hand],
    matchingRule: state.rules.matchingRule,
    playerCount: state.players.length,
    isTwoPlayerMode: state.players.length === 2,
    direction: state.direction,
    subPhase: state.subPhase,
    justReceivedCardId: botPlayer.justReceivedCardId,
    stockCount: state.stockPile.length,
    discardPile: [...state.discardPile],
    publicPlayers: state.players.map((p, idx) => ({
      id: p.id,
      name: p.name,
      handCount: p.hand.length,
      letters: [...p.letters],
      isDealer: idx === state.dealerIndex,
    })),
    observedMemories: [...(state.botMemories[botPlayerId] ?? [])],
  };
}

function getKey(card: StandardCard, rule: DonkeyMatchingRule): CardRank | StandardSuit {
  return rule === 'same-suit' ? card.suit : card.rank;
}

function countByKey(
  cards: readonly StandardCard[],
  rule: DonkeyMatchingRule
): Map<CardRank | StandardSuit, number> {
  const map = new Map<CardRank | StandardSuit, number>();
  for (const c of cards) {
    const key = getKey(c, rule);
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return map;
}

function chooseEasyBotPassCard(
  observation: BotDonkeyObservation,
  rng: () => number
): string {
  const hand = observation.ownHand;
  const counts = countByKey(hand, observation.matchingRule);

  let maxCount = 0;
  let bestKeys: (CardRank | StandardSuit)[] = [];
  for (const [key, count] of counts.entries()) {
    if (count > maxCount) {
      maxCount = count;
      bestKeys = [key];
    } else if (count === maxCount) {
      bestKeys.push(key);
    }
  }

  const targetKey = bestKeys[Math.floor(rng() * bestKeys.length)];
  const nonTarget = hand.filter(
    (c) => getKey(c, observation.matchingRule) !== targetKey
  );

  // 20% chance of a suboptimal pass; otherwise pass an unrelated card
  if (nonTarget.length > 0 && rng() < 0.8) {
    return nonTarget[Math.floor(rng() * nonTarget.length)].id;
  }

  return hand[Math.floor(rng() * hand.length)].id;
}

function scoreCandidateRemainingHand(
  remainingFour: readonly StandardCard[],
  passedCard: StandardCard,
  observation: BotDonkeyObservation,
  difficulty: 'normal' | 'hard'
): number {
  const rule = observation.matchingRule;
  const counts = countByKey(remainingFour, rule);
  const discardCounts = countByKey(observation.discardPile, rule);
  const maxInDeckPerKey = rule === 'same-suit' ? 13 : 4;

  // How heavily discarded cards hurt depends on how far away stock recycling is
  const stockDelayFactor = Math.min(1, observation.stockCount / 16);

  let score = 0;
  let bestKey: CardRank | StandardSuit | null = null;
  let bestCount = 0;

  for (const [key, count] of counts.entries()) {
    if (count > bestCount) {
      bestCount = count;
      bestKey = key;
    }

    // Group strength
    if (count >= 4) score += 10000;
    else if (count === 3) score += 260;
    else if (count === 2) score += 55;
    else score += 6;

    // Availability of remaining needed copies in stock / circulation
    const needed = Math.max(0, 4 - count);
    const inDiscard = discardCounts.get(key) ?? 0;
    const immediatelyAvailable = Math.max(
      0,
      maxInDeckPerKey - count - inDiscard
    );

    if (needed > 0 && immediatelyAvailable < needed) {
      // At least one needed copy is sitting in discard pile waiting for stock recycle
      score -= (difficulty === 'hard' ? 24 : 12) * stockDelayFactor;
    } else if (difficulty === 'hard') {
      score += immediatelyAvailable * (count >= 2 ? 4 : 1);
    }
  }

  // Prefer keeping cards of the same primary group over breaking it
  const passedKey = getKey(passedCard, rule);
  if (bestKey !== null && passedKey === bestKey) {
    score -= 300;
  }

  // Opponent-aware safety checks (public & directly observed exchanges only)
  if (observation.subPhase !== 'awaiting-discard') {
    const passedToOthers = observation.observedMemories.filter(
      (m) => m.kind === 'passed' && m.actorId === observation.ownPlayerId
    );
    const receivedFromOthers = observation.observedMemories.filter(
      (m) => m.kind === 'received' && m.recipientId === observation.ownPlayerId
    );

    // If we recently passed cards of `passedKey` to opponents and they kept them, danger!
    const keptMatches = passedToOthers.filter(
      (m) =>
        getKey(m.card, rule) === passedKey &&
        !receivedFromOthers.some((r) => r.card.id === m.card.id)
    ).length;

    if (keptMatches > 0) {
      score -= (difficulty === 'hard' ? 42 : 18) * keptMatches;
    }

    // In 2-player mode, if the opponent explicitly returned a card of `passedKey`,
    // passing that key back is safer because the opponent probably doesn't collect it!
    if (observation.isTwoPlayerMode && difficulty === 'hard') {
      const opponentRejectedKey = receivedFromOthers.some(
        (m) => getKey(m.card, rule) === passedKey
      );
      if (opponentRejectedKey) {
        score += 14;
      }
    }
  }

  // Slight tie-breaker: avoid immediately bouncing back the card just received if tied
  if (
    difficulty === 'hard' &&
    observation.justReceivedCardId === passedCard.id
  ) {
    score -= 0.5;
  }

  return score;
}

export function chooseDonkeyBotCardToPass(
  observation: BotDonkeyObservation,
  difficulty: BotDifficulty,
  rng: () => number = Math.random
): string {
  const hand = observation.ownHand;
  if (hand.length <= 1) {
    return hand[0]?.id ?? '';
  }

  if (difficulty === 'easy') {
    return chooseEasyBotPassCard(observation, rng);
  }

  let bestCardId = hand[0].id;
  let bestScore = -Infinity;

  for (const candidate of hand) {
    const remaining = hand.filter((c) => c.id !== candidate.id);
    const score = scoreCandidateRemainingHand(
      remaining,
      candidate,
      observation,
      difficulty
    );
    const jitter = difficulty === 'normal' ? (rng() - 0.5) * 3 : (rng() - 0.5) * 0.1;
    if (score + jitter > bestScore) {
      bestScore = score + jitter;
      bestCardId = candidate.id;
    }
  }

  return bestCardId;
}
