import { validateMultiplayerSeats } from '../../../types/multiplayer';
import {
  getMaxAffordableStake,
  settleRound,
  validateStakeAmount,
} from './bettingManager';
import {
  chooseSevenAndHalfBotAction,
  chooseSevenAndHalfBotStake,
  createBotObservation,
} from './botStrategy';
import {
  DEFAULT_SEVEN_AND_HALF_RULES,
  canHit,
  evaluateHand,
  formatHalfTotal,
} from './cardValues';
import {
  getDealingOrderIndices,
  getNonDealerTurnOrder,
  selectNextDealer,
} from './dealerManager';
import {
  createDeck,
  cutDeck,
  drawCard,
  formatSevenAndHalfCardLabel,
  shuffleDeck,
} from './deck';
import type {
  ChipTransaction,
  PublicPlayerView,
  RoundSummary,
  SevenAndHalfGameState,
  SevenAndHalfMoveResult,
  SevenAndHalfPlayerState,
  SevenAndHalfPublicView,
  SevenAndHalfRulesConfig,
  SevenAndHalfSetupConfig,
  SevenAndHalfStanding,
} from './types';

export * from './types';
export {
  DEFAULT_SEVEN_AND_HALF_RULES,
  WILD_CARD_LABELS,
  calculateHandTotal,
  canHit,
  evaluateHand,
  formatHalfTotal,
  getCardValue,
  isBust,
  isPerfectSevenAndHalf,
} from './cardValues';
export { createDeck, cutDeck, drawCard, shuffleDeck } from './deck';
export { getMaxAffordableStake, validateStakeAmount } from './bettingManager';
export {
  chooseSevenAndHalfBotAction,
  createBotObservation,
} from './botStrategy';
export { computeDrawProbabilities, getUnseenCards } from './probabilityEngine';
export { getDealingOrderIndices, selectNextDealer } from './dealerManager';

function computeStandings(
  players: readonly SevenAndHalfPlayerState[]
): SevenAndHalfStanding[] {
  const sorted = [...players].sort((a, b) => {
    if (b.balance !== a.balance) return b.balance - a.balance;
    if (b.handsWon !== a.handsWon) return b.handsWon - a.handsWon;
    return b.exactSevenAndHalfCount - a.exactSevenAndHalfCount;
  });

  const topBalance = sorted[0]?.balance ?? 0;
  let currentRank = 1;
  return sorted.map((p, idx) => {
    if (idx > 0 && sorted[idx - 1].balance > p.balance) {
      currentRank = idx + 1;
    }
    return {
      rank: currentRank,
      playerId: p.id,
      name: p.name,
      type: p.type,
      difficulty: p.difficulty,
      balance: p.balance,
      handsWon: p.handsWon,
      exactSevenAndHalfCount: p.exactSevenAndHalfCount,
      bustCount: p.bustCount,
      isWinner: p.balance === topBalance,
    };
  });
}

function shouldEndSessionAfterRound(state: SevenAndHalfGameState): string | null {
  if (
    state.rules.roundLimit !== null &&
    state.roundNumber >= state.rules.roundLimit
  ) {
    return `Reached the configured limit of ${state.rules.roundLimit} rounds.`;
  }

  if (state.rules.sessionMode === 'chips') {
    if (state.dealerBankroll < state.rules.minStake) {
      return `Dealer bankroll (${state.dealerBankroll} chips) dropped below the ${state.rules.minStake}-chip minimum stake.`;
    }
    const eligibleNonDealers = state.players.filter(
      (p, idx) =>
        idx !== state.dealerIndex && p.balance >= state.rules.minStake
    );
    if (eligibleNonDealers.length === 0) {
      return `No remaining player has enough chips for the ${state.rules.minStake}-chip minimum stake.`;
    }
  }

  return null;
}

function prepareRoundDeck(
  rng: () => number = Math.random
) {
  return shuffleDeck(createDeck(), rng);
}

function dealRoundCards(
  state: SevenAndHalfGameState,
  cutPosition: number | null,
  rng: () => number = Math.random
): SevenAndHalfGameState {
  let workingDeck =
    state.deck.length === 40 ? [...state.deck] : prepareRoundDeck(rng);
  if (cutPosition !== null) {
    workingDeck = cutDeck(workingDeck, cutPosition);
  }

  const dealingOrder = getDealingOrderIndices(
    state.players.length,
    state.dealerIndex,
    state.direction
  );

  const updatedPlayers = state.players.map((p) => ({
    ...p,
    cards: [] as SevenAndHalfGameState['players'][number]['cards'],
    initialCardRevealed: false,
    total: 0,
    evaluation: evaluateHand([], state.rules),
  }));

  for (const seatIndex of dealingOrder) {
    const player = updatedPlayers[seatIndex];
    if (player.status === 'sat-out') continue;
    const draw = drawCard(workingDeck);
    if (!draw.card) break;
    workingDeck = draw.remainingDeck;
    const cards = [draw.card];
    const evaluation = evaluateHand(cards, state.rules);
    updatedPlayers[seatIndex] = {
      ...player,
      cards,
      initialCardRevealed: false,
      total: evaluation.total,
      evaluation,
      status: 'waiting',
    };
  }

  const turnOrderIndices = getNonDealerTurnOrder(
    updatedPlayers.length,
    state.dealerIndex,
    state.direction
  ).filter((idx) => updatedPlayers[idx].status !== 'sat-out');

  if (turnOrderIndices.length === 0) {
    // Fallback if all non-dealers sat out
    return {
      ...state,
      phase: 'SESSION_OVER',
      sessionEndReason: 'No eligible players remain for this round.',
      standings: computeStandings(updatedPlayers),
    };
  }

  const firstSeatIndex = turnOrderIndices[0];
  updatedPlayers[firstSeatIndex] = {
    ...updatedPlayers[firstSeatIndex],
    status: 'active',
  };

  const humanCount = updatedPlayers.filter((p) => p.type === 'human').length;
  const firstPlayer = updatedPlayers[firstSeatIndex];
  const requiresHandover = humanCount >= 2 && firstPlayer.type === 'human';

  return {
    ...state,
    phase: 'PLAYER_TURNS',
    deck: workingDeck,
    cutPosition,
    players: updatedPlayers,
    turnOrderIndices,
    turnCursor: 0,
    awaitingPassConfirmation: requiresHandover,
    pendingTurnAdvance: false,
    previousHumanId: null,
    seenPrivateInRoundIds: requiresHandover
      ? []
      : firstPlayer.type === 'human'
        ? [firstPlayer.id]
        : [],
    lastActionSummary: `Round ${state.roundNumber}: Cards dealt counter-clockwise. ${firstPlayer.name}'s turn.`,
  };
}

function initializeRoundState(
  players: SevenAndHalfPlayerState[],
  dealerIndex: number,
  roundNumber: number,
  stateMeta: Pick<
    SevenAndHalfGameState,
    | 'mode'
    | 'direction'
    | 'rules'
    | 'dealerBankroll'
    | 'dealerWinsCount'
    | 'playerWinsCount'
    | 'totalBustsCount'
    | 'biggestWinningHand'
    | 'dealerHistory'
    | 'transactions'
    | 'lastRoundSummary'
  >,
  rng: () => number = Math.random
): SevenAndHalfGameState {
  const isCasual = stateMeta.rules.sessionMode === 'casual';
  const preparedPlayers: SevenAndHalfPlayerState[] = players.map((p, idx) => {
    const isDealer = idx === dealerIndex;
    const canAffordMin =
      isCasual || isDealer || p.balance >= stateMeta.rules.minStake;

    return {
      ...p,
      isDealer,
      cards: [],
      initialCardRevealed: false,
      total: 0,
      evaluation: evaluateHand([], stateMeta.rules),
      stake: 0,
      stakePlaced: isDealer || isCasual || !canAffordMin,
      status: canAffordMin ? 'waiting' : 'sat-out',
    };
  });

  const nonDealerEligible = preparedPlayers.filter(
    (p, idx) => idx !== dealerIndex && p.status !== 'sat-out'
  );

  const deck = prepareRoundDeck(rng);
  const dealer = preparedPlayers[dealerIndex];
  const nextDealerHistory = [
    ...stateMeta.dealerHistory,
    { roundNumber, playerId: dealer.id, playerName: dealer.name },
  ];

  const baseState: SevenAndHalfGameState = {
    mode: stateMeta.mode,
    direction: stateMeta.direction,
    rules: { ...stateMeta.rules },
    phase: isCasual
      ? stateMeta.rules.allowOptionalCut
        ? 'CUT_DECK'
        : 'PLAYER_TURNS'
      : 'BETTING',
    roundNumber,
    deck,
    cutPosition: null,
    players: preparedPlayers,
    dealerIndex,
    turnOrderIndices: getNonDealerTurnOrder(
      preparedPlayers.length,
      dealerIndex,
      stateMeta.direction
    ).filter((idx) => preparedPlayers[idx].status !== 'sat-out'),
    turnCursor: 0,
    dealerBankroll: stateMeta.dealerBankroll,
    dealerWinsCount: stateMeta.dealerWinsCount,
    playerWinsCount: stateMeta.playerWinsCount,
    totalBustsCount: stateMeta.totalBustsCount,
    biggestWinningHand: stateMeta.biggestWinningHand,
    dealerHistory: nextDealerHistory,
    awaitingPassConfirmation: false,
    pendingTurnAdvance: false,
    previousHumanId: null,
    seenPrivateInRoundIds: [],
    transactions: stateMeta.transactions,
    lastRoundSummary: stateMeta.lastRoundSummary,
    lastActionSummary: isCasual
      ? `Round ${roundNumber} ready. ${dealer.name} is Dealer.`
      : `Round ${roundNumber}: Place stakes (${stateMeta.rules.minStake}–${stateMeta.rules.maxStake} chips). ${dealer.name} is Dealer.`,
    sessionEndReason: null,
    standings: computeStandings(preparedPlayers),
  };

  if (nonDealerEligible.length === 0) {
    return {
      ...baseState,
      phase: 'SESSION_OVER',
      sessionEndReason: `No remaining non-dealer player can afford the ${stateMeta.rules.minStake}-chip minimum stake.`,
    };
  }

  if (isCasual && !stateMeta.rules.allowOptionalCut) {
    return dealRoundCards(baseState, null, rng);
  }

  return baseState;
}

export function createSevenAndHalfGame(
  config: SevenAndHalfSetupConfig,
  rng: () => number = Math.random
): SevenAndHalfGameState {
  const seatCheck = validateMultiplayerSeats(config.seats, {
    minPlayers: 2,
    maxPlayers: 6,
  });
  if (!seatCheck.valid) {
    throw new Error(seatCheck.errors[0] ?? 'Invalid player setup.');
  }

  const rules: SevenAndHalfRulesConfig = {
    ...DEFAULT_SEVEN_AND_HALF_RULES,
    ...config.rules,
    naturalSevenAndHalf: {
      ...DEFAULT_SEVEN_AND_HALF_RULES.naturalSevenAndHalf,
      ...config.rules.naturalSevenAndHalf,
    },
    wildCard: {
      ...DEFAULT_SEVEN_AND_HALF_RULES.wildCard,
      ...config.rules.wildCard,
    },
    pairOfSevens: {
      ...DEFAULT_SEVEN_AND_HALF_RULES.pairOfSevens,
      ...config.rules.pairOfSevens,
    },
  };

  const dealerIndex =
    config.initialDealerChoice === 'random'
      ? Math.floor(rng() * config.seats.length)
      : Math.max(0, Math.min(config.seats.length - 1, config.initialDealerChoice));

  const initialPlayers: SevenAndHalfPlayerState[] = config.seats.map(
    (seat, idx) => ({
      id: seat.id,
      name: seat.name.trim(),
      type: seat.type,
      difficulty: seat.difficulty,
      balance: rules.sessionMode === 'chips' ? rules.playerStartingBalance : 0,
      cards: [],
      initialCardRevealed: false,
      total: 0,
      evaluation: evaluateHand([], rules),
      status: 'waiting',
      isDealer: idx === dealerIndex,
      stake: 0,
      stakePlaced: false,
      handsWon: 0,
      handsLost: 0,
      handsPushed: 0,
      bustCount: 0,
      exactSevenAndHalfCount: 0,
      biggestWinAmount: 0,
      biggestWinningTotal: 0,
      roundsAsDealer: 0,
    })
  );

  return initializeRoundState(
    initialPlayers,
    dealerIndex,
    1,
    {
      mode: config.mode,
      direction: config.direction,
      rules,
      dealerBankroll:
        rules.sessionMode === 'chips' ? rules.dealerStartingBankroll : 0,
      dealerWinsCount: 0,
      playerWinsCount: 0,
      totalBustsCount: 0,
      biggestWinningHand: null,
      dealerHistory: [],
      transactions: [],
      lastRoundSummary: null,
    },
    rng
  );
}

export function placeStake(
  state: SevenAndHalfGameState,
  playerId: string,
  stakeAmount: number
): SevenAndHalfMoveResult {
  if (state.phase !== 'BETTING') {
    return {
      ok: false,
      error: 'Stakes can only be placed during the betting phase.',
      state,
    };
  }

  const playerIdx = state.players.findIndex((p) => p.id === playerId);
  if (playerIdx === -1) {
    return { ok: false, error: 'Player not found.', state };
  }

  const player = state.players[playerIdx];
  if (player.isDealer) {
    return {
      ok: false,
      error: 'The dealer does not place a stake against themselves.',
      state,
    };
  }
  if (player.status === 'sat-out') {
    return {
      ok: false,
      error: `${player.name} is sitting out this round due to low balance.`,
      state,
    };
  }
  if (player.stakePlaced) {
    return {
      ok: false,
      error: `${player.name} has already locked in a stake for this round.`,
      state,
    };
  }

  const committedTotal = state.players.reduce(
    (sum, p) => (p.stakePlaced ? sum + p.stake : sum),
    0
  );
  const check = validateStakeAmount(
    stakeAmount,
    player.balance,
    state.dealerBankroll,
    committedTotal,
    state.rules
  );
  if (!check.valid) {
    return { ok: false, error: check.error, state };
  }

  const updatedPlayers = state.players.map((p, idx) =>
    idx === playerIdx
      ? {
          ...p,
          balance: p.balance - stakeAmount,
          stake: stakeAmount,
          stakePlaced: true,
        }
      : p
  );

  const tx: ChipTransaction = {
    id: `tx-r${state.roundNumber}-${player.id}-bet`,
    roundNumber: state.roundNumber,
    playerId: player.id,
    playerName: player.name,
    description: `${player.name} staked ${stakeAmount} chips`,
    amountDelta: -stakeAmount,
    dealerBankrollDelta: 0,
  };

  const allBetsPlaced = updatedPlayers.every(
    (p) => p.isDealer || p.status === 'sat-out' || p.stakePlaced
  );

  const nextStateBase: SevenAndHalfGameState = {
    ...state,
    players: updatedPlayers,
    transactions: [...state.transactions, tx],
    standings: computeStandings(updatedPlayers),
    lastActionSummary: `${player.name} placed a ${stakeAmount}-chip stake.`,
  };

  if (!allBetsPlaced) {
    return { ok: true, state: nextStateBase };
  }

  if (state.rules.allowOptionalCut) {
    return {
      ok: true,
      state: {
        ...nextStateBase,
        phase: 'CUT_DECK',
        lastActionSummary: 'All stakes accepted. Ready to cut and deal cards.',
      },
    };
  }

  return {
    ok: true,
    state: dealRoundCards(nextStateBase, null),
  };
}

export function cutAndDealRound(
  state: SevenAndHalfGameState,
  cutPosition: number | null = null,
  rng: () => number = Math.random
): SevenAndHalfMoveResult {
  if (state.phase !== 'CUT_DECK' && state.phase !== 'BETTING') {
    return {
      ok: false,
      error: 'Deck can only be cut before dealing cards.',
      state,
    };
  }

  const allBetsPlaced = state.players.every(
    (p) => p.isDealer || p.status === 'sat-out' || p.stakePlaced
  );
  if (!allBetsPlaced) {
    return {
      ok: false,
      error: 'All players must place their stakes before dealing.',
      state,
    };
  }

  return {
    ok: true,
    state: dealRoundCards(state, cutPosition, rng),
  };
}

function advanceAfterPlayerFinishes(
  state: SevenAndHalfGameState,
  finishedPlayer: SevenAndHalfPlayerState,
  summaryText: string,
  requireRevealBeatForHuman: boolean
): SevenAndHalfGameState {
  const humanCount = state.players.filter((p) => p.type === 'human').length;

  // If multiple humans share device and this human just hit a card (or finished),
  // hold briefly when requested so they see the drawn card before handover screen.
  if (requireRevealBeatForHuman && humanCount >= 2 && finishedPlayer.type === 'human') {
    return {
      ...state,
      pendingTurnAdvance: true,
      lastActionSummary: summaryText,
    };
  }

  return proceedToNextTurnOrDealer(state, finishedPlayer.id, summaryText);
}

function proceedToNextTurnOrDealer(
  state: SevenAndHalfGameState,
  lastActorId: string,
  summaryText: string
): SevenAndHalfGameState {
  const lastActor = state.players.find((p) => p.id === lastActorId);
  const lastHumanId =
    lastActor?.type === 'human' ? lastActor.id : state.previousHumanId;
  const humanCount = state.players.filter((p) => p.type === 'human').length;

  const nextCursor = state.turnCursor + 1;

  if (nextCursor < state.turnOrderIndices.length) {
    const nextSeatIdx = state.turnOrderIndices[nextCursor];
    const nextPlayer = state.players[nextSeatIdx];
    const updatedPlayers = state.players.map((p, idx) =>
      idx === nextSeatIdx ? { ...p, status: 'active' as const } : p
    );

    const needsHandover =
      humanCount >= 2 &&
      nextPlayer.type === 'human' &&
      lastHumanId !== nextPlayer.id;

    return {
      ...state,
      players: updatedPlayers,
      turnCursor: nextCursor,
      pendingTurnAdvance: false,
      awaitingPassConfirmation: needsHandover,
      previousHumanId: lastHumanId,
      seenPrivateInRoundIds:
        !needsHandover && nextPlayer.type === 'human'
          ? [...state.seenPrivateInRoundIds, nextPlayer.id]
          : state.seenPrivateInRoundIds,
      lastActionSummary: summaryText,
    };
  }

  // All non-dealers finished -> Start Dealer Turn!
  const dealer = state.players[state.dealerIndex];
  const dealerEval = evaluateHand(dealer.cards, state.rules);
  const updatedPlayers = state.players.map((p, idx) =>
    idx === state.dealerIndex
      ? {
          ...p,
          initialCardRevealed: true,
          status: dealerEval.isSevenAndHalf ? ('perfect' as const) : ('active' as const),
          total: dealerEval.total,
          evaluation: dealerEval,
        }
      : p
  );

  // If dealer somehow starts already at 7½, immediately settle round
  if (dealerEval.isSevenAndHalf) {
    return finalizeRound(
      {
        ...state,
        phase: 'DEALER_TURN',
        players: updatedPlayers,
        pendingTurnAdvance: false,
        awaitingPassConfirmation: false,
      },
      `${summaryText} Dealer reveals ${formatSevenAndHalfCardLabel(dealer.cards[0])} (7½)!`
    );
  }

  return {
    ...state,
    phase: 'DEALER_TURN',
    players: updatedPlayers,
    pendingTurnAdvance: false,
    awaitingPassConfirmation: false,
    previousHumanId: lastHumanId,
    lastActionSummary: `${dealer.name} (Dealer) reveals ${formatSevenAndHalfCardLabel(
      dealer.cards[0]
    )} for ${formatHalfTotal(dealerEval.total)}.`,
  };
}

function finalizeRound(
  state: SevenAndHalfGameState,
  actionPrefix: string
): SevenAndHalfGameState {
  // Reveal all remaining hidden initial cards for final comparison
  const revealedPlayers = state.players.map((p) =>
    p.status === 'sat-out' ? p : { ...p, initialCardRevealed: true }
  );

  const settlement = settleRound(
    revealedPlayers,
    state.dealerIndex,
    state.dealerBankroll,
    state.roundNumber,
    state.rules
  );

  const dealerAfter = settlement.updatedPlayers[state.dealerIndex];
  const dealerSelection = selectNextDealer(
    settlement.updatedPlayers,
    state.dealerIndex,
    state.direction,
    state.rules
  );

  // Track biggest winning hand across the session
  let nextBiggest = state.biggestWinningHand;
  for (const outcome of settlement.outcomes) {
    if (outcome.outcome === 'player-win' || (outcome.isDealer && settlement.dealerWinsCountDelta > 0)) {
      if (
        !outcome.evaluation.isBust &&
        (!nextBiggest || outcome.finalTotal > nextBiggest.total)
      ) {
        nextBiggest = {
          playerName: outcome.playerName,
          total: outcome.finalTotal,
          roundNumber: state.roundNumber,
          cards: outcome.cards,
        };
      }
    }
  }

  const nextDealerPlayer =
    settlement.updatedPlayers[dealerSelection.nextDealerIndex];

  const roundSummary: RoundSummary = {
    roundNumber: state.roundNumber,
    dealerId: dealerAfter.id,
    dealerName: dealerAfter.name,
    dealerCards: dealerAfter.cards,
    dealerTotal: dealerAfter.total,
    dealerBusted: dealerAfter.evaluation.isBust,
    dealerReachedSevenAndHalf: dealerAfter.evaluation.isSevenAndHalf,
    nextDealerId: nextDealerPlayer.id,
    nextDealerName: nextDealerPlayer.name,
    dealerChanged: dealerSelection.dealerChanged,
    outcomes: settlement.outcomes,
    transactions: settlement.transactions,
  };

  const nextState: SevenAndHalfGameState = {
    ...state,
    phase: 'ROUND_OVER',
    players: settlement.updatedPlayers,
    dealerBankroll: settlement.updatedDealerBankroll,
    playerWinsCount: state.playerWinsCount + settlement.playerWinsCountDelta,
    dealerWinsCount: state.dealerWinsCount + settlement.dealerWinsCountDelta,
    biggestWinningHand: nextBiggest,
    transactions: [...state.transactions, ...settlement.transactions],
    lastRoundSummary: roundSummary,
    pendingTurnAdvance: false,
    awaitingPassConfirmation: false,
    lastActionSummary: `${actionPrefix} ${dealerSelection.reason}`,
    standings: computeStandings(settlement.updatedPlayers),
  };

  const endReason = shouldEndSessionAfterRound(nextState);
  if (endReason) {
    return {
      ...nextState,
      phase: 'SESSION_OVER',
      sessionEndReason: endReason,
    };
  }

  return nextState;
}

export function hit(
  state: SevenAndHalfGameState,
  playerId: string
): SevenAndHalfMoveResult {
  if (state.phase !== 'PLAYER_TURNS' && state.phase !== 'DEALER_TURN') {
    return { ok: false, error: 'Cannot hit right now.', state };
  }
  if (state.awaitingPassConfirmation || state.pendingTurnAdvance) {
    return {
      ok: false,
      error: 'Complete the handover or continue step first.',
      state,
    };
  }

  const activeIdx =
    state.phase === 'DEALER_TURN'
      ? state.dealerIndex
      : state.turnOrderIndices[state.turnCursor];
  const activePlayer = state.players[activeIdx];

  if (!activePlayer || activePlayer.id !== playerId) {
    return { ok: false, error: 'It is not this player’s turn.', state };
  }
  if (!canHit(activePlayer.evaluation)) {
    return {
      ok: false,
      error: 'This hand cannot hit further.',
      state,
    };
  }

  const draw = drawCard(state.deck);
  if (!draw.card) {
    return {
      ok: false,
      error: 'No cards left in the deck.',
      state,
    };
  }

  const nextCards = [...activePlayer.cards, draw.card];
  const nextEval = evaluateHand(nextCards, state.rules);
  const cardLabel = formatSevenAndHalfCardLabel(draw.card);

  if (state.phase === 'DEALER_TURN') {
    const nextStatus = nextEval.isBust
      ? ('bust' as const)
      : nextEval.isSevenAndHalf
        ? ('perfect' as const)
        : ('active' as const);

    const updatedPlayers = state.players.map((p, idx) =>
      idx === activeIdx
        ? {
            ...p,
            cards: nextCards,
            total: nextEval.total,
            evaluation: nextEval,
            status: nextStatus,
            bustCount: p.bustCount + (nextEval.isBust ? 1 : 0),
            exactSevenAndHalfCount:
              p.exactSevenAndHalfCount + (nextEval.isSevenAndHalf ? 1 : 0),
          }
        : p
    );

    const nextState: SevenAndHalfGameState = {
      ...state,
      deck: draw.remainingDeck,
      players: updatedPlayers,
      totalBustsCount: state.totalBustsCount + (nextEval.isBust ? 1 : 0),
    };

    if (nextEval.isBust) {
      return {
        ok: true,
        state: finalizeRound(
          nextState,
          `${activePlayer.name} (Dealer) drew ${cardLabel} and busted with ${formatHalfTotal(
            nextEval.total
          )}!`
        ),
      };
    }

    if (nextEval.isSevenAndHalf) {
      return {
        ok: true,
        state: finalizeRound(
          nextState,
          `${activePlayer.name} (Dealer) drew ${cardLabel} for 7½!`
        ),
      };
    }

    return {
      ok: true,
      state: {
        ...nextState,
        lastActionSummary: `${activePlayer.name} (Dealer) hit ${cardLabel} (Total: ${formatHalfTotal(
          nextEval.total
        )}).`,
      },
    };
  }

  // Non-dealer player hit
  const busted = nextEval.isBust;
  const reachedSevenAndHalf = nextEval.isSevenAndHalf;
  const revealWholeHand = busted || reachedSevenAndHalf;
  const nextStatus = busted
    ? ('bust' as const)
    : reachedSevenAndHalf
      ? ('perfect' as const)
      : ('active' as const);

  // If busted, immediately transfer stake to dealer
  let nextDealerBankroll = state.dealerBankroll;
  const extraTx: ChipTransaction[] = [];
  if (busted && state.rules.sessionMode === 'chips' && activePlayer.stake > 0) {
    nextDealerBankroll += activePlayer.stake;
    extraTx.push({
      id: `tx-r${state.roundNumber}-${activePlayer.id}-bust`,
      roundNumber: state.roundNumber,
      playerId: activePlayer.id,
      playerName: activePlayer.name,
      description: `${activePlayer.name} busted — ${activePlayer.stake} chips transferred immediately to Dealer`,
      amountDelta: -activePlayer.stake,
      dealerBankrollDelta: activePlayer.stake,
    });
  }

  const updatedPlayer: SevenAndHalfPlayerState = {
    ...activePlayer,
    cards: nextCards,
    initialCardRevealed: activePlayer.initialCardRevealed || revealWholeHand,
    total: nextEval.total,
    evaluation: nextEval,
    status: nextStatus,
    bustCount: activePlayer.bustCount + (busted ? 1 : 0),
    exactSevenAndHalfCount:
      activePlayer.exactSevenAndHalfCount + (reachedSevenAndHalf ? 1 : 0),
  };

  const updatedPlayers = state.players.map((p, idx) =>
    idx === activeIdx ? updatedPlayer : p
  );

  const baseUpdated: SevenAndHalfGameState = {
    ...state,
    deck: draw.remainingDeck,
    players: updatedPlayers,
    dealerBankroll: nextDealerBankroll,
    totalBustsCount: state.totalBustsCount + (busted ? 1 : 0),
    transactions: [...state.transactions, ...extraTx],
    standings: computeStandings(updatedPlayers),
  };

  if (busted) {
    return {
      ok: true,
      state: advanceAfterPlayerFinishes(
        baseUpdated,
        updatedPlayer,
        `${activePlayer.name} drew ${cardLabel} and busted with ${formatHalfTotal(
          nextEval.total
        )}!`,
        true
      ),
    };
  }

  if (reachedSevenAndHalf) {
    return {
      ok: true,
      state: advanceAfterPlayerFinishes(
        baseUpdated,
        updatedPlayer,
        `${activePlayer.name} drew ${cardLabel} and reached 7½!`,
        true
      ),
    };
  }

  return {
    ok: true,
    state: {
      ...baseUpdated,
      lastActionSummary: `${activePlayer.name} hit and drew ${cardLabel} face up.`,
    },
  };
}

export function stand(
  state: SevenAndHalfGameState,
  playerId: string
): SevenAndHalfMoveResult {
  if (state.phase !== 'PLAYER_TURNS' && state.phase !== 'DEALER_TURN') {
    return { ok: false, error: 'Cannot stand right now.', state };
  }
  if (state.awaitingPassConfirmation || state.pendingTurnAdvance) {
    return {
      ok: false,
      error: 'Complete the handover or continue step first.',
      state,
    };
  }

  const activeIdx =
    state.phase === 'DEALER_TURN'
      ? state.dealerIndex
      : state.turnOrderIndices[state.turnCursor];
  const activePlayer = state.players[activeIdx];

  if (!activePlayer || activePlayer.id !== playerId) {
    return { ok: false, error: 'It is not this player’s turn.', state };
  }

  if (state.phase === 'DEALER_TURN') {
    const updatedPlayers = state.players.map((p, idx) =>
      idx === activeIdx ? { ...p, status: 'stood' as const } : p
    );
    return {
      ok: true,
      state: finalizeRound(
        {
          ...state,
          players: updatedPlayers,
        },
        `${activePlayer.name} (Dealer) stands on ${formatHalfTotal(
          activePlayer.total
        )}.`
      ),
    };
  }

  const updatedPlayer: SevenAndHalfPlayerState = {
    ...activePlayer,
    status: 'stood',
  };
  const updatedPlayers = state.players.map((p, idx) =>
    idx === activeIdx ? updatedPlayer : p
  );

  return {
    ok: true,
    state: advanceAfterPlayerFinishes(
      {
        ...state,
        players: updatedPlayers,
      },
      updatedPlayer,
      `${activePlayer.name} stands.`,
      false
    ),
  };
}

export function continueAfterReveal(
  state: SevenAndHalfGameState
): SevenAndHalfMoveResult {
  if (!state.pendingTurnAdvance || state.phase !== 'PLAYER_TURNS') {
    return { ok: true, state };
  }
  const activeIdx = state.turnOrderIndices[state.turnCursor];
  const actor = state.players[activeIdx];
  return {
    ok: true,
    state: proceedToNextTurnOrDealer(
      state,
      actor?.id ?? '',
      state.lastActionSummary
    ),
  };
}

export function confirmPassDevice(
  state: SevenAndHalfGameState
): SevenAndHalfMoveResult {
  if (!state.awaitingPassConfirmation) {
    return { ok: true, state };
  }
  const activeIdx =
    state.phase === 'DEALER_TURN'
      ? state.dealerIndex
      : state.turnOrderIndices[state.turnCursor];
  const active = state.players[activeIdx];

  return {
    ok: true,
    state: {
      ...state,
      awaitingPassConfirmation: false,
      seenPrivateInRoundIds: active
        ? [...state.seenPrivateInRoundIds, active.id]
        : state.seenPrivateInRoundIds,
    },
  };
}

export function executeBotStep(
  state: SevenAndHalfGameState,
  rng: () => number = Math.random
): SevenAndHalfMoveResult {
  if (state.awaitingPassConfirmation || state.pendingTurnAdvance) {
    return { ok: false, error: 'Waiting for player confirmation.', state };
  }

  if (state.phase === 'BETTING') {
    const pendingBot = state.players.find(
      (p) => p.type === 'bot' && !p.isDealer && !p.stakePlaced
    );
    if (!pendingBot) {
      return { ok: false, error: 'No bot stake pending.', state };
    }
    const stake = chooseSevenAndHalfBotStake(pendingBot, state, rng);
    return placeStake(state, pendingBot.id, stake);
  }

  if (state.phase === 'CUT_DECK') {
    const cutIdx = Math.max(4, Math.min(36, Math.floor(rng() * 32) + 4));
    return cutAndDealRound(state, cutIdx, rng);
  }

  if (state.phase !== 'PLAYER_TURNS' && state.phase !== 'DEALER_TURN') {
    return { ok: false, error: 'Not a bot decision phase.', state };
  }

  const activeIdx =
    state.phase === 'DEALER_TURN'
      ? state.dealerIndex
      : state.turnOrderIndices[state.turnCursor];
  const activePlayer = state.players[activeIdx];

  if (!activePlayer || activePlayer.type !== 'bot') {
    return { ok: false, error: 'Active participant is not a bot.', state };
  }

  const observation = createBotObservation(state, activePlayer.id);
  const action = chooseSevenAndHalfBotAction(
    observation,
    activePlayer.difficulty,
    rng
  );

  return action.type === 'HIT'
    ? hit(state, activePlayer.id)
    : stand(state, activePlayer.id);
}

export function startNextRound(
  state: SevenAndHalfGameState,
  rng: () => number = Math.random
): SevenAndHalfMoveResult {
  if (state.phase !== 'ROUND_OVER' || !state.lastRoundSummary) {
    return {
      ok: false,
      error: 'Can only advance to the next round after a round ends.',
      state,
    };
  }

  const nextDealerIdx = state.players.findIndex(
    (p) => p.id === state.lastRoundSummary!.nextDealerId
  );
  const safeDealerIdx = nextDealerIdx >= 0 ? nextDealerIdx : state.dealerIndex;

  return {
    ok: true,
    state: initializeRoundState(
      state.players,
      safeDealerIdx,
      state.roundNumber + 1,
      {
        mode: state.mode,
        direction: state.direction,
        rules: state.rules,
        dealerBankroll: state.dealerBankroll,
        dealerWinsCount: state.dealerWinsCount,
        playerWinsCount: state.playerWinsCount,
        totalBustsCount: state.totalBustsCount,
        biggestWinningHand: state.biggestWinningHand,
        dealerHistory: state.dealerHistory,
        transactions: state.transactions,
        lastRoundSummary: state.lastRoundSummary,
      },
      rng
    ),
  };
}

export function endSession(
  state: SevenAndHalfGameState,
  reason = 'Players ended the session.'
): SevenAndHalfGameState {
  return {
    ...state,
    phase: 'SESSION_OVER',
    sessionEndReason: reason,
    standings: computeStandings(state.players),
  };
}

export function getPublicSevenAndHalfView(
  state: SevenAndHalfGameState
): SevenAndHalfPublicView {
  const activeIdx =
    state.phase === 'PLAYER_TURNS'
      ? (state.turnOrderIndices[state.turnCursor] ?? state.dealerIndex)
      : state.dealerIndex;
  const activePlayer = state.players[activeIdx];
  const humanPlayers = state.players.filter((p) => p.type === 'human');

  // Determine which human's private initial card may be displayed on screen
  let visiblePrivatePlayerId: string | null = null;
  if (!state.awaitingPassConfirmation) {
    if (
      state.phase === 'PLAYER_TURNS' ||
      state.phase === 'DEALER_TURN'
    ) {
      if (activePlayer.type === 'human') {
        visiblePrivatePlayerId = activePlayer.id;
      } else if (humanPlayers.length === 1) {
        // Solo human vs bots: keep the sole human's own initial card visible to them!
        visiblePrivatePlayerId = humanPlayers[0].id;
      }
    }
  }

  const publicPlayers: PublicPlayerView[] = state.players.map((p) => {
    const canSeeInitial =
      p.initialCardRevealed || p.id === visiblePrivatePlayerId;

    const visibleCards = p.cards.map((card, idx) =>
      idx === 0 && !canSeeInitial ? null : card
    );

    const exposedOnly = p.cards.slice(1);
    const exposedTotal = exposedOnly.reduce((sum, c) => sum + c.baseValue, 0);

    return {
      id: p.id,
      name: p.name,
      type: p.type,
      difficulty: p.difficulty,
      balance: p.balance,
      cards: visibleCards,
      initialCardRevealed: p.initialCardRevealed,
      visibleTotal: canSeeInitial ? p.total : null,
      exposedTotal,
      cardCount: p.cards.length,
      status: p.status,
      isDealer: p.isDealer,
      stake: p.stake,
      stakePlaced: p.stakePlaced,
      handsWon: p.handsWon,
      handsLost: p.handsLost,
      handsPushed: p.handsPushed,
      bustCount: p.bustCount,
      exactSevenAndHalfCount: p.exactSevenAndHalfCount,
    };
  });

  const prevHuman = state.previousHumanId
    ? state.players.find((p) => p.id === state.previousHumanId) ?? null
    : null;

  return {
    mode: state.mode,
    direction: state.direction,
    rules: state.rules,
    phase: state.phase,
    roundNumber: state.roundNumber,
    remainingDeckCount: state.deck.length,
    players: publicPlayers,
    dealerIndex: state.dealerIndex,
    dealer: publicPlayers[state.dealerIndex],
    activePlayerIndex: activeIdx,
    activePlayer: publicPlayers[activeIdx],
    dealerBankroll: state.dealerBankroll,
    dealerWinsCount: state.dealerWinsCount,
    playerWinsCount: state.playerWinsCount,
    totalBustsCount: state.totalBustsCount,
    biggestWinningHand: state.biggestWinningHand,
    dealerHistory: state.dealerHistory,
    awaitingPassConfirmation: state.awaitingPassConfirmation,
    pendingTurnAdvance: state.pendingTurnAdvance,
    previousPlayerName: prevHuman?.name ?? null,
    visiblePrivatePlayerId,
    transactions: state.transactions,
    lastRoundSummary: state.lastRoundSummary,
    lastActionSummary: state.lastActionSummary,
    sessionEndReason: state.sessionEndReason,
    standings: state.standings,
  };
}
