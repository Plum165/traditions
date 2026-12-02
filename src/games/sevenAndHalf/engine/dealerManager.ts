import type { PlayDirection } from '../../../types/multiplayer';
import type {
  SevenAndHalfPlayerState,
  SevenAndHalfRulesConfig,
} from './types';

/**
 * Returns non-dealer player indices in exact dealing/turn order, starting from
 * the player next to the dealer in the configured direction (default counter-clockwise).
 */
export function getNonDealerTurnOrder(
  playerCount: number,
  dealerIndex: number,
  direction: PlayDirection
): number[] {
  const step = direction === 'anticlockwise' ? -1 : 1;
  const order: number[] = [];
  for (let offset = 1; offset < playerCount; offset += 1) {
    order.push(
      (((dealerIndex + step * offset) % playerCount) + playerCount) %
        playerCount
    );
  }
  return order;
}

/**
 * Returns the full dealing order (non-dealers in order, dealer last).
 */
export function getDealingOrderIndices(
  playerCount: number,
  dealerIndex: number,
  direction: PlayDirection
): number[] {
  return [...getNonDealerTurnOrder(playerCount, dealerIndex, direction), dealerIndex];
}

export interface DealerSelectionResult {
  nextDealerIndex: number;
  dealerChanged: boolean;
  reason: string;
}

/**
 * Determines who holds the bank for the next round.
 * Under default rules:
 * - Only non-dealer players achieving exact 7½ qualify.
 * - If the current dealer also reached exact 7½, the dealer retains the bank
 *   (unless optional Natural 7½ autoTakeoverBank gives a Natural 7½ priority over a non-Natural dealer 7½).
 * - If multiple non-dealer players qualify, the first in dealing order becomes the new dealer.
 */
export function selectNextDealer(
  players: readonly SevenAndHalfPlayerState[],
  currentDealerIndex: number,
  direction: PlayDirection,
  rules: SevenAndHalfRulesConfig
): DealerSelectionResult {
  const currentDealer = players[currentDealerIndex];
  if (!rules.dealerChangesOnSevenAndHalf) {
    return {
      nextDealerIndex: currentDealerIndex,
      dealerChanged: false,
      reason: `${currentDealer.name} retains the bank (dealer rotation disabled).`,
    };
  }

  const order = getNonDealerTurnOrder(
    players.length,
    currentDealerIndex,
    direction
  );

  const dealerSevenAndHalf =
    !currentDealer.evaluation.isBust && currentDealer.evaluation.isSevenAndHalf;
  const dealerNatural =
    rules.naturalSevenAndHalf.enabled &&
    currentDealer.evaluation.isNaturalSevenAndHalf;

  if (dealerSevenAndHalf) {
    if (
      rules.naturalSevenAndHalf.enabled &&
      rules.naturalSevenAndHalf.autoTakeoverBank &&
      !dealerNatural
    ) {
      const naturalQualifier = order.find((idx) => {
        const p = players[idx];
        return !p.evaluation.isBust && p.evaluation.isNaturalSevenAndHalf;
      });
      if (naturalQualifier !== undefined) {
        return {
          nextDealerIndex: naturalQualifier,
          dealerChanged: true,
          reason: `${players[naturalQualifier].name} achieved a Natural 7½ and takes over the bank.`,
        };
      }
    }

    return {
      nextDealerIndex: currentDealerIndex,
      dealerChanged: false,
      reason: `${currentDealer.name} also reached 7½ and retains the bank.`,
    };
  }

  // Optional Natural 7½ priority takeover if enabled
  if (
    rules.naturalSevenAndHalf.enabled &&
    rules.naturalSevenAndHalf.autoTakeoverBank
  ) {
    const naturalQualifier = order.find((idx) => {
      const p = players[idx];
      return (
        p.status !== 'sat-out' &&
        !p.evaluation.isBust &&
        p.evaluation.isNaturalSevenAndHalf
      );
    });
    if (naturalQualifier !== undefined) {
      return {
        nextDealerIndex: naturalQualifier,
        dealerChanged: true,
        reason: `${players[naturalQualifier].name} achieved a Natural 7½ and becomes the new dealer!`,
      };
    }
  }

  const qualifierIndex = order.find((idx) => {
    const p = players[idx];
    return (
      p.status !== 'sat-out' &&
      !p.evaluation.isBust &&
      p.evaluation.isSevenAndHalf
    );
  });

  if (qualifierIndex !== undefined) {
    return {
      nextDealerIndex: qualifierIndex,
      dealerChanged: true,
      reason: `${players[qualifierIndex].name} reached exactly 7½ and takes over as the new dealer!`,
    };
  }

  return {
    nextDealerIndex: currentDealerIndex,
    dealerChanged: false,
    reason: `${currentDealer.name} remains dealer for the next round.`,
  };
}
