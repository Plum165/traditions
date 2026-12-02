import type { BotDifficulty } from '../../../types/multiplayer';
import { canHit, evaluateHand } from './cardValues';
import { getMaxAffordableStake } from './bettingManager';
import {
  computeDrawProbabilities,
  estimateOpponentHandDistribution,
  getUnseenCards,
} from './probabilityEngine';
import type {
  BotAction,
  BotObservation,
  SevenAndHalfCard,
  SevenAndHalfGameState,
  SevenAndHalfPlayerState,
} from './types';

/**
 * Builds a strict, cheat-free observation object for the specified bot seat.
 * Never exposes undealt deck order or another player's unrevealed initial card.
 */
export function createBotObservation(
  state: SevenAndHalfGameState,
  botPlayerId: string
): BotObservation {
  const botPlayer = state.players.find((p) => p.id === botPlayerId);
  if (!botPlayer) {
    throw new Error(`Bot player "${botPlayerId}" not found.`);
  }

  const visibleCards: SevenAndHalfCard[] = [];
  let unknownHiddenInitialCardCount = 0;

  const players = state.players.map((player) => {
    const playerVisibleCards = player.initialCardRevealed
      ? [...player.cards]
      : player.cards.slice(1);

    const hasHiddenInitialCard =
      player.cards.length > 0 && !player.initialCardRevealed;

    if (player.id !== botPlayerId) {
      for (const card of playerVisibleCards) {
        visibleCards.push(card);
      }
      if (hasHiddenInitialCard) {
        unknownHiddenInitialCardCount += 1;
      }
    }

    const exposedTotal = playerVisibleCards.reduce(
      (sum, c) => sum + c.baseValue,
      0
    );

    return {
      playerId: player.id,
      name: player.name,
      isDealer: player.isDealer,
      visibleCards: playerVisibleCards,
      exposedTotal,
      cardCount: player.cards.length,
      hasHiddenInitialCard,
      status: player.status,
      stake: player.stake,
    };
  });

  return {
    role: botPlayer.isDealer ? 'dealer' : 'player',
    ownPlayerId: botPlayer.id,
    ownCards: [...botPlayer.cards],
    ownTotal: botPlayer.total,
    ownEvaluation: botPlayer.evaluation,
    visibleCards,
    remainingCardCount: state.deck.length,
    unknownHiddenInitialCardCount,
    players,
    currentRound: state.roundNumber,
    dealerBankroll: state.dealerBankroll,
    rules: state.rules,
  };
}

function chooseEasyBotAction(
  observation: BotObservation,
  rng: () => number
): BotAction {
  if (!canHit(observation.ownEvaluation)) {
    return { type: 'STAND' };
  }

  const unseen = getUnseenCards(observation);
  const probs = computeDrawProbabilities(
    observation.ownCards,
    unseen,
    observation.rules
  );
  if (probs.bustProbability >= 1) {
    return { type: 'STAND' };
  }

  const total = observation.ownTotal;

  if (observation.role === 'dealer') {
    if (total < 5) {
      return rng() < 0.85 ? { type: 'HIT' } : { type: 'STAND' };
    }
    if (total >= 7) {
      return { type: 'STAND' };
    }
    return rng() < 0.2 ? { type: 'HIT' } : { type: 'STAND' };
  }

  // Easy player thresholds with occasional human-like mistakes
  if (total < 4) {
    return rng() < 0.85 ? { type: 'HIT' } : { type: 'STAND' };
  }
  if (total <= 5) {
    return rng() < 0.5 ? { type: 'HIT' } : { type: 'STAND' };
  }
  if (total < 7) {
    return rng() < 0.15 ? { type: 'HIT' } : { type: 'STAND' };
  }
  return { type: 'STAND' };
}

function chooseNormalBotAction(
  observation: BotObservation,
  rng: () => number
): BotAction {
  if (!canHit(observation.ownEvaluation)) {
    return { type: 'STAND' };
  }

  const unseen = getUnseenCards(observation);
  const probs = computeDrawProbabilities(
    observation.ownCards,
    unseen,
    observation.rules
  );

  if (probs.bustProbability >= 1) {
    return { type: 'STAND' };
  }

  const total = observation.ownTotal;

  if (observation.role === 'dealer') {
    const activeSurvivors = observation.players.filter(
      (p) => !p.isDealer && (p.status === 'stood' || p.status === 'perfect')
    );

    if (activeSurvivors.length === 0) {
      // Everyone else already busted
      return { type: 'STAND' };
    }

    // Check if any known/perfect player already strictly beats dealer
    const guaranteedBehindCount = activeSurvivors.filter((p) => {
      if (!p.hasHiddenInitialCard) {
        const evalP = evaluateHand(p.visibleCards, observation.rules);
        return observation.rules.dealerWinsTies
          ? evalP.total > total
          : evalP.total >= total;
      }
      // Hidden card is worth at least 0.5
      return p.exposedTotal + 0.5 > total;
    }).length;

    if (total >= 7) return { type: 'STAND' };
    if (total <= 4.5) return { type: 'HIT' };

    if (guaranteedBehindCount > 0 && probs.bustProbability <= 0.55) {
      return { type: 'HIT' };
    }

    return probs.bustProbability < 0.35 && total < 6
      ? { type: 'HIT' }
      : { type: 'STAND' };
  }

  // Normal Player Strategy
  if (total <= 4.5) {
    return { type: 'HIT' };
  }
  if (total === 5) {
    return probs.bustProbability <= 0.45 ? { type: 'HIT' } : { type: 'STAND' };
  }
  if (total === 5.5) {
    return probs.bustProbability <= 0.32 ? { type: 'HIT' } : { type: 'STAND' };
  }
  if (total === 6) {
    // Only hit at 6 if dealer has multiple exposed cards showing strength
    const dealerObs = observation.players.find((p) => p.isDealer);
    const dealerShowsStrength = (dealerObs?.exposedTotal ?? 0) >= 3;
    return dealerShowsStrength && probs.bustProbability <= 0.3 && rng() < 0.7
      ? { type: 'HIT' }
      : { type: 'STAND' };
  }

  return { type: 'STAND' };
}

/**
 * Estimates expected win/loss rate of a player finishing with `playerTotal`
 * against the dealer under the remaining unseen card distribution.
 */
function estimatePlayerStandWinProb(
  playerTotal: number,
  unseenPool: readonly SevenAndHalfCard[],
  dealerWinsTies: boolean
): number {
  if (playerTotal > 7.5) return 0;
  if (playerTotal === 7.5) return dealerWinsTies ? 0.94 : 0.98;

  // Model dealer reaching a realistic standing distribution (5..7.5) or busting (~24%)
  const dealerBustRate = 0.24;
  if (unseenPool.length === 0) {
    return playerTotal >= 6 ? 0.65 : 0.35;
  }

  // Average dealer non-bust standing value centres around ~6.0-6.5
  let winScore = dealerBustRate;
  const nonBustWeight = 1 - dealerBustRate;
  const dealerTargets = [
    { total: 5.0, weight: 0.14 },
    { total: 5.5, weight: 0.16 },
    { total: 6.0, weight: 0.22 },
    { total: 6.5, weight: 0.2 },
    { total: 7.0, weight: 0.18 },
    { total: 7.5, weight: 0.1 },
  ];

  for (const d of dealerTargets) {
    if (playerTotal > d.total) {
      winScore += nonBustWeight * d.weight;
    } else if (Math.abs(playerTotal - d.total) < 1e-6 && !dealerWinsTies) {
      winScore += nonBustWeight * d.weight * 0.5;
    }
  }
  return winScore;
}

function estimateDealerExpectedProfit(
  dealerTotal: number,
  survivors: readonly BotObservation['players'][number][],
  unseenPool: readonly SevenAndHalfCard[],
  observation: BotObservation
): number {
  if (dealerTotal > 7.5) {
    // Bust loses against every surviving non-bust player
    return -survivors.reduce((sum, p) => sum + Math.max(1, p.stake), 0);
  }

  let ev = 0;
  for (const opp of survivors) {
    const stakeWeight = Math.max(1, opp.stake);
    const dist = estimateOpponentHandDistribution(
      opp,
      unseenPool,
      observation.rules
    );
    let oppScore = 0;
    for (const entry of dist) {
      if (dealerTotal > entry.total) {
        oppScore += entry.prob * stakeWeight;
      } else if (dealerTotal < entry.total) {
        oppScore -= entry.prob * stakeWeight;
      } else {
        oppScore +=
          entry.prob * (observation.rules.dealerWinsTies ? stakeWeight : 0);
      }
    }
    ev += oppScore;
  }
  return ev;
}

function chooseHardBotAction(observation: BotObservation): BotAction {
  if (!canHit(observation.ownEvaluation)) {
    return { type: 'STAND' };
  }

  const unseen = getUnseenCards(observation);
  if (unseen.length === 0) {
    return { type: 'STAND' };
  }

  const probs = computeDrawProbabilities(
    observation.ownCards,
    unseen,
    observation.rules
  );
  if (probs.bustProbability >= 1) {
    return { type: 'STAND' };
  }

  if (observation.role === 'dealer') {
    const survivors = observation.players.filter(
      (p) => !p.isDealer && (p.status === 'stood' || p.status === 'perfect')
    );

    if (survivors.length === 0) {
      return { type: 'STAND' };
    }

    const evStand = estimateDealerExpectedProfit(
      observation.ownTotal,
      survivors,
      unseen,
      observation
    );

    let evOneMoreHit = 0;
    for (const candidate of unseen) {
      const nextCards = [...observation.ownCards, candidate];
      const nextEval = evaluateHand(nextCards, observation.rules);
      const remainingAfter = unseen.filter((c) => c.id !== candidate.id);

      if (nextEval.isBust) {
        evOneMoreHit +=
          (1 / unseen.length) *
          estimateDealerExpectedProfit(
            nextEval.total,
            survivors,
            remainingAfter,
            observation
          );
      } else {
        const evStandHere = estimateDealerExpectedProfit(
          nextEval.total,
          survivors,
          remainingAfter,
          observation
        );
        // Allow optional greedy 2nd-step improvement estimate when total is still <= 5
        let bestHere = evStandHere;
        if (canHit(nextEval) && nextEval.total <= 5 && remainingAfter.length > 0) {
          let evHitAgain = 0;
          for (const c2 of remainingAfter) {
            const eval2 = evaluateHand([...nextCards, c2], observation.rules);
            evHitAgain +=
              (1 / remainingAfter.length) *
              estimateDealerExpectedProfit(
                eval2.total,
                survivors,
                remainingAfter,
                observation
              );
          }
          bestHere = Math.max(evStandHere, evHitAgain);
        }
        evOneMoreHit += (1 / unseen.length) * bestHere;
      }
    }

    return evOneMoreHit > evStand ? { type: 'HIT' } : { type: 'STAND' };
  }

  // Hard Player EV: compare standing now vs drawing 1 card (with 2-step lookahead below 5)
  const standEv =
    estimatePlayerStandWinProb(
      observation.ownTotal,
      unseen,
      observation.rules.dealerWinsTies
    ) *
      2 -
    1;

  let hitEv = 0;
  for (const candidate of unseen) {
    const nextCards = [...observation.ownCards, candidate];
    const nextEval = evaluateHand(nextCards, observation.rules);
    if (nextEval.isBust) {
      hitEv += (1 / unseen.length) * -1;
    } else {
      const baseStand =
        estimatePlayerStandWinProb(
          nextEval.total,
          unseen,
          observation.rules.dealerWinsTies
        ) *
          2 -
        1;
      // Small bonus for hitting exact 7½ (takeover + double payout if enabled)
      const takeoverBonus = nextEval.isSevenAndHalf ? 0.15 : 0;
      hitEv += (1 / unseen.length) * (baseStand + takeoverBonus);
    }
  }

  return hitEv > standEv ? { type: 'HIT' } : { type: 'STAND' };
}

export function chooseSevenAndHalfBotAction(
  observation: BotObservation,
  difficulty: BotDifficulty,
  rng: () => number = Math.random
): BotAction {
  if (difficulty === 'easy') {
    return chooseEasyBotAction(observation, rng);
  }
  if (difficulty === 'normal') {
    return chooseNormalBotAction(observation, rng);
  }
  return chooseHardBotAction(observation);
}

export function chooseSevenAndHalfBotStake(
  player: SevenAndHalfPlayerState,
  state: SevenAndHalfGameState,
  rng: () => number = Math.random
): number {
  if (state.rules.sessionMode === 'casual') return 0;

  const committed = state.players.reduce(
    (sum, p) => (p.stakePlaced ? sum + p.stake : sum),
    0
  );
  const maxAffordable = getMaxAffordableStake(
    player.balance,
    state.dealerBankroll,
    committed,
    state.rules
  );
  const minStake = state.rules.minStake;

  if (maxAffordable < minStake) return 0;
  if (state.rules.stakeMode === 'fixed') return minStake;

  const step = 5;
  if (player.difficulty === 'easy') {
    const raw = minStake + Math.floor(rng() * (maxAffordable - minStake + 1));
    const snapped = Math.max(minStake, Math.floor(raw / step) * step);
    return Math.min(maxAffordable, snapped);
  }

  if (player.difficulty === 'normal') {
    const target = Math.min(maxAffordable, Math.max(minStake, Math.round(player.balance * 0.12)));
    const snapped = Math.max(minStake, Math.round(target / step) * step);
    return Math.min(maxAffordable, snapped);
  }

  // Hard bot sizes stake conservatively between 10% and 20% of balance
  const target = Math.min(maxAffordable, Math.max(minStake, Math.round(player.balance * 0.15)));
  const snapped = Math.max(minStake, Math.round(target / step) * step);
  return Math.min(maxAffordable, snapped);
}
