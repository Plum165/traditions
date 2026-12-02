import { compareNonBustHands, formatHalfTotal } from './cardValues';
import type {
  ChipTransaction,
  RoundOutcomeKind,
  RoundPlayerOutcome,
  SevenAndHalfPlayerState,
  SevenAndHalfRulesConfig,
} from './types';

export function getMaxPotentialPayoutMultiplier(
  rules: SevenAndHalfRulesConfig
): number {
  if (
    (rules.naturalSevenAndHalf.enabled &&
      rules.naturalSevenAndHalf.doublePayout) ||
    (rules.pairOfSevens.enabled && rules.pairOfSevens.doublePayout)
  ) {
    return 2;
  }
  return 1;
}

/**
 * Computes the maximum stake a player can place without exceeding their balance,
 * the configured maxStake, or the dealer's remaining bankroll coverage.
 */
export function getMaxAffordableStake(
  playerBalance: number,
  dealerBankroll: number,
  committedStakesTotal: number,
  rules: SevenAndHalfRulesConfig
): number {
  if (rules.sessionMode === 'casual') return 0;

  const multiplier = getMaxPotentialPayoutMultiplier(rules);
  const remainingDealerCoverage = Math.max(
    0,
    Math.floor(dealerBankroll / multiplier) - committedStakesTotal
  );

  return Math.max(
    0,
    Math.min(rules.maxStake, playerBalance, remainingDealerCoverage)
  );
}

export function validateStakeAmount(
  stake: number,
  playerBalance: number,
  dealerBankroll: number,
  committedStakesTotal: number,
  rules: SevenAndHalfRulesConfig
): { valid: boolean; error?: string } {
  if (rules.sessionMode === 'casual') {
    return stake === 0
      ? { valid: true }
      : { valid: false, error: 'Casual session mode uses 0-chip stakes.' };
  }

  if (!Number.isInteger(stake) || stake <= 0) {
    return { valid: false, error: 'Stake must be a positive whole number.' };
  }

  if (rules.stakeMode === 'fixed' && stake !== rules.minStake) {
    return {
      valid: false,
      error: `Fixed stake mode requires betting exactly ${rules.minStake} chips.`,
    };
  }

  if (stake < rules.minStake) {
    return {
      valid: false,
      error: `Minimum stake is ${rules.minStake} chips.`,
    };
  }

  if (stake > rules.maxStake) {
    return {
      valid: false,
      error: `Maximum stake is ${rules.maxStake} chips.`,
    };
  }

  if (stake > playerBalance) {
    return {
      valid: false,
      error: `Stake exceeds your balance of ${playerBalance} chips.`,
    };
  }

  const maxAffordable = getMaxAffordableStake(
    playerBalance,
    dealerBankroll,
    committedStakesTotal,
    rules
  );
  if (stake > maxAffordable) {
    return {
      valid: false,
      error: `Dealer bankroll can cover at most ${maxAffordable} chips for this seat.`,
    };
  }

  return { valid: true };
}

export function calculatePayout(
  stake: number,
  playerEval: SevenAndHalfPlayerState['evaluation'],
  rules: SevenAndHalfRulesConfig
): number {
  if (rules.sessionMode === 'casual' || stake <= 0) return 0;

  if (playerEval.isPairOfSevens && rules.pairOfSevens.enabled && rules.pairOfSevens.doublePayout) {
    return stake * 2;
  }

  if (
    playerEval.isNaturalSevenAndHalf &&
    rules.naturalSevenAndHalf.enabled &&
    rules.naturalSevenAndHalf.doublePayout
  ) {
    return stake * 2;
  }

  return stake;
}

export interface SettlementResult {
  updatedPlayers: SevenAndHalfPlayerState[];
  updatedDealerBankroll: number;
  outcomes: RoundPlayerOutcome[];
  transactions: ChipTransaction[];
  playerWinsCountDelta: number;
  dealerWinsCountDelta: number;
}

/**
 * Settles all non-dealer seats independently against the dealer's final hand.
 * Note: Players who busted earlier in the round already had their stake transferred
 * immediately to the dealer upon busting.
 */
export function settleRound(
  players: readonly SevenAndHalfPlayerState[],
  dealerIndex: number,
  dealerBankroll: number,
  roundNumber: number,
  rules: SevenAndHalfRulesConfig
): SettlementResult {
  const dealer = players[dealerIndex];
  const dealerBusted = dealer.evaluation.isBust;
  let runningBankroll = dealerBankroll;
  const transactions: ChipTransaction[] = [];
  const outcomes: RoundPlayerOutcome[] = [];
  let playerWinsCountDelta = 0;
  let dealerWinsCountDelta = 0;

  const updatedPlayers = players.map((player, idx) => {
    if (idx === dealerIndex) {
      return {
        ...player,
        roundsAsDealer: player.roundsAsDealer + 1,
      };
    }

    if (player.status === 'sat-out') {
      outcomes.push({
        playerId: player.id,
        playerName: player.name,
        isDealer: false,
        cards: player.cards,
        finalTotal: 0,
        evaluation: player.evaluation,
        stake: 0,
        outcome: 'sat-out',
        chipChange: 0,
        reason: 'Insufficient balance for minimum stake.',
      });
      return player;
    }

    // Already busted during player turn: stake was already transferred immediately on bust
    if (player.status === 'bust') {
      dealerWinsCountDelta += 1;
      outcomes.push({
        playerId: player.id,
        playerName: player.name,
        isDealer: false,
        cards: player.cards,
        finalTotal: player.total,
        evaluation: player.evaluation,
        stake: player.stake,
        outcome: 'bust',
        chipChange: rules.sessionMode === 'chips' ? -player.stake : 0,
        reason: `Busted with ${formatHalfTotal(player.total)} (stake forfeited on bust).`,
      });
      return {
        ...player,
        handsLost: player.handsLost + 1,
      };
    }

    let outcome: RoundOutcomeKind;
    let reason: string;
    let profit = 0;

    if (dealerBusted) {
      outcome = 'player-win';
      profit = calculatePayout(player.stake, player.evaluation, rules);
      reason = `Dealer busted (${formatHalfTotal(dealer.total)}) — ${player.name} wins with ${formatHalfTotal(player.total)}.`;
    } else {
      const cmp = compareNonBustHands(player.evaluation, dealer.evaluation, rules);
      if (cmp > 0) {
        outcome = 'player-win';
        profit = calculatePayout(player.stake, player.evaluation, rules);
        reason = `${player.name} (${formatHalfTotal(player.total)}) beats Dealer (${formatHalfTotal(dealer.total)}).`;
      } else if (cmp < 0) {
        outcome = 'dealer-win';
        reason = `Dealer (${formatHalfTotal(dealer.total)}) beats ${player.name} (${formatHalfTotal(player.total)}).`;
      } else if (rules.dealerWinsTies) {
        outcome = 'dealer-win';
        reason = `Tied at ${formatHalfTotal(player.total)} — Dealer wins ties.`;
      } else {
        outcome = 'push';
        reason = `Tied at ${formatHalfTotal(player.total)} — Push (stake returned).`;
      }
    }

    if (outcome === 'player-win') {
      playerWinsCountDelta += 1;
      const actualProfit =
        rules.sessionMode === 'chips'
          ? Math.min(profit, runningBankroll)
          : 0;
      const totalReturn =
        rules.sessionMode === 'chips' ? player.stake + actualProfit : 0;
      runningBankroll -= actualProfit;

      if (rules.sessionMode === 'chips') {
        transactions.push({
          id: `tx-r${roundNumber}-${player.id}-win`,
          roundNumber,
          playerId: player.id,
          playerName: player.name,
          description: `${player.name} won ${actualProfit} chips (+${totalReturn} returned)`,
          amountDelta: actualProfit,
          dealerBankrollDelta: -actualProfit,
        });
      }

      outcomes.push({
        playerId: player.id,
        playerName: player.name,
        isDealer: false,
        cards: player.cards,
        finalTotal: player.total,
        evaluation: player.evaluation,
        stake: player.stake,
        outcome,
        chipChange: actualProfit,
        reason,
      });

      return {
        ...player,
        balance: player.balance + totalReturn,
        handsWon: player.handsWon + 1,
        biggestWinAmount: Math.max(player.biggestWinAmount, actualProfit),
        biggestWinningTotal: Math.max(player.biggestWinningTotal, player.total),
      };
    }

    if (outcome === 'push') {
      if (rules.sessionMode === 'chips') {
        transactions.push({
          id: `tx-r${roundNumber}-${player.id}-push`,
          roundNumber,
          playerId: player.id,
          playerName: player.name,
          description: `${player.name} pushed (${player.stake} chip stake returned)`,
          amountDelta: 0,
          dealerBankrollDelta: 0,
        });
      }

      outcomes.push({
        playerId: player.id,
        playerName: player.name,
        isDealer: false,
        cards: player.cards,
        finalTotal: player.total,
        evaluation: player.evaluation,
        stake: player.stake,
        outcome,
        chipChange: 0,
        reason,
      });

      return {
        ...player,
        balance: player.balance + player.stake,
        handsPushed: player.handsPushed + 1,
      };
    }

    // Dealer wins non-bust player's stake
    dealerWinsCountDelta += 1;
    if (rules.sessionMode === 'chips') {
      runningBankroll += player.stake;
      transactions.push({
        id: `tx-r${roundNumber}-${player.id}-loss`,
        roundNumber,
        playerId: player.id,
        playerName: player.name,
        description: `Dealer collected ${player.stake} chips from ${player.name}`,
        amountDelta: -player.stake,
        dealerBankrollDelta: player.stake,
      });
    }

    outcomes.push({
      playerId: player.id,
      playerName: player.name,
      isDealer: false,
      cards: player.cards,
      finalTotal: player.total,
      evaluation: player.evaluation,
      stake: player.stake,
      outcome: 'dealer-win',
      chipChange: rules.sessionMode === 'chips' ? -player.stake : 0,
      reason,
    });

    return {
      ...player,
      handsLost: player.handsLost + 1,
    };
  });

  // Include Dealer's own outcome row for results table clarity
  outcomes.push({
    playerId: dealer.id,
    playerName: dealer.name,
    isDealer: true,
    cards: dealer.cards,
    finalTotal: dealer.total,
    evaluation: dealer.evaluation,
    stake: 0,
    outcome: dealerBusted ? 'bust' : 'dealer-win',
    chipChange: runningBankroll - dealerBankroll,
    reason: dealerBusted
      ? `Dealer busted with ${formatHalfTotal(dealer.total)}.`
      : `Dealer finished with ${formatHalfTotal(dealer.total)}.`,
  });

  return {
    updatedPlayers,
    updatedDealerBankroll: runningBankroll,
    outcomes,
    transactions,
    playerWinsCountDelta,
    dealerWinsCountDelta,
  };
}
