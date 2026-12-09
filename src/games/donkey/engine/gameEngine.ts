import { validateMultiplayerSeats, type PlayDirection } from '../../../types/multiplayer';
import { formatCardLabel, type StandardCard } from '../../../types/playingCard';
import {
  chooseDonkeyBotCardToPass,
  createBotDonkeyObservation,
} from './botStrategy';
import {
  createStandard52Deck,
  dealOpeningHands,
  drawFromStockWithRecycle,
  shuffleCards,
  verifyCardConservation,
} from './deckManager';
import {
  awardDonkeyLetter,
  computeDonkeyStandings,
  hasSpelledDonkey,
} from './letterManager';
import {
  extractCompletedSetAndExtraCard,
  findMatchingSet,
} from './matchingEngine';
import {
  createSneakFreezeState,
  finalizeReactionOrder,
  recordPlayerReaction,
} from './reactionEngine';
import type {
  DonkeyGameState,
  DonkeyMoveResult,
  DonkeyPlayerState,
  DonkeyRoundSummary,
  DonkeyRulesConfig,
  DonkeySetupConfig,
  ObservedCardMemory,
  PublicDonkeyPlayerView,
  PublicDonkeyView,
} from './types';

export * from './types';
export {
  createStandard52Deck,
  dealOpeningHands,
  drawFromStockWithRecycle,
  shuffleCards,
  verifyCardConservation,
} from './deckManager';
export {
  extractCompletedSetAndExtraCard,
  findFourOfAKind,
  findMatchingSet,
  findSameSuitSet,
  hasValidMatchingSet,
} from './matchingEngine';
export {
  DONKEY_SEQUENCE,
  awardDonkeyLetter,
  computeDonkeyStandings,
  formatDonkeyProgressLabel,
  getNextDonkeyLetter,
  hasSpelledDonkey,
} from './letterManager';
export {
  createBotDonkeyObservation,
  chooseDonkeyBotCardToPass,
} from './botStrategy';
export {
  createSneakFreezeState,
  finalizeReactionOrder,
  planBotReaction,
  recordPlayerReaction,
} from './reactionEngine';

export const DEFAULT_DONKEY_RULES: DonkeyRulesConfig = {
  matchingRule: 'four-of-a-kind',
  reactionWindowMs: 5000,
  botThinkingDelayMs: 650,
  animationSpeedMs: 200,
  soundEnabled: true,
};

export function getPassingChainIndices(
  playerCount: number,
  dealerIndex: number,
  direction: PlayDirection
): number[] {
  const step = direction === 'clockwise' ? 1 : -1;
  const order: number[] = [];
  for (let offset = 0; offset < playerCount; offset += 1) {
    order.push(
      (((dealerIndex + step * offset) % playerCount) + playerCount) %
        playerCount
    );
  }
  return order;
}

function appendBotMemory(
  memories: Record<string, ObservedCardMemory[]>,
  playerId: string,
  entry: ObservedCardMemory
): Record<string, ObservedCardMemory[]> {
  return {
    ...memories,
    [playerId]: [...(memories[playerId] ?? []), entry],
  };
}

function initializeRound(
  basePlayers: readonly DonkeyPlayerState[],
  dealerIndex: number,
  roundNumber: number,
  meta: Pick<
    DonkeyGameState,
    'mode' | 'direction' | 'rules' | 'roundHistory'
  >,
  rng: () => number = Math.random
): DonkeyGameState {
  const shuffled = shuffleCards(createStandard52Deck(), rng);
  const { hands, remainingStock } = dealOpeningHands(
    shuffled,
    basePlayers.length,
    4
  );

  const players: DonkeyPlayerState[] = basePlayers.map((p, idx) => {
    const hand = hands[idx];
    const matched = findMatchingSet(hand, meta.rules.matchingRule);
    return {
      ...p,
      hand,
      hasCompletedSet: matched !== null,
      completedSetCards: matched ?? [],
      justReceivedCardId: null,
    };
  });

  const isTwoPlayer = players.length === 2;
  const passingChainIndices = getPassingChainIndices(
    players.length,
    dealerIndex,
    meta.direction
  );

  // Check if any player was immediately dealt a completed 4-card set
  const immediateWinnerIdx = passingChainIndices.find(
    (seatIdx) => players[seatIdx].hasCompletedSet
  );

  const activePlayerIndex =
    immediateWinnerIdx !== undefined ? immediateWinnerIdx : dealerIndex;
  const activePlayer = players[activePlayerIndex];

  const humanCount = players.filter((p) => p.type === 'human').length;
  const needsHandover = humanCount >= 2 && activePlayer.type === 'human';

  return {
    mode: meta.mode,
    direction: meta.direction,
    rules: { ...meta.rules },
    phase: 'PASSING',
    subPhase:
      immediateWinnerIdx !== undefined
        ? 'ready-for-sneak-freeze'
        : 'awaiting-draw',
    roundNumber,
    cycleCount: 1,
    stockPile: remainingStock,
    discardPile: [],
    players,
    dealerIndex,
    passingChainIndices,
    chainCursor: 0,
    twoPlayerInitiatorIndex: dealerIndex,
    twoPlayerStep: 'initiator-draw',
    activePlayerIndex,
    sneakFreeze: null,
    awaitingPassConfirmation: needsHandover,
    previousHumanId: null,
    botMemories: {},
    lastActionSummary:
      immediateWinnerIdx !== undefined
        ? `Round ${roundNumber}: ${activePlayer.name} was dealt a matching set!`
        : isTwoPlayer
          ? `Round ${roundNumber}: 4 cards dealt each. ${activePlayer.name} draws from the stock to start.`
          : `Round ${roundNumber}: 4 cards dealt each. ${activePlayer.name} (Dealer) draws from the stock to start.`,
    lastRoundSummary: null,
    roundHistory: meta.roundHistory,
    donkeyLoserId: null,
    winnerIds: [],
    standings: computeDonkeyStandings(players),
  };
}

export function createDonkeyGame(
  config: DonkeySetupConfig,
  rng: () => number = Math.random
): DonkeyGameState {
  const validation = validateMultiplayerSeats(config.seats, {
    minPlayers: 2,
    maxPlayers: 4,
  });
  if (!validation.valid) {
    throw new Error(validation.errors[0] ?? 'Invalid player configuration.');
  }

  const rules: DonkeyRulesConfig = {
    ...DEFAULT_DONKEY_RULES,
    ...config.rules,
  };

  const initialPlayers: DonkeyPlayerState[] = config.seats.map((seat) => ({
    id: seat.id,
    name: seat.name.trim(),
    type: seat.type,
    difficulty: seat.difficulty,
    hand: [],
    letters: [],
    hasCompletedSet: false,
    completedSetCards: [],
    setsCompletedCount: 0,
    roundsLostCount: 0,
    justReceivedCardId: null,
  }));

  return initializeRound(
    initialPlayers,
    0,
    1,
    {
      mode: config.mode,
      direction: config.direction,
      rules,
      roundHistory: [],
    },
    rng
  );
}

export function confirmPassDevice(state: DonkeyGameState): DonkeyMoveResult {
  if (!state.awaitingPassConfirmation) {
    return { ok: true, state };
  }
  return {
    ok: true,
    state: {
      ...state,
      awaitingPassConfirmation: false,
    },
  };
}

export function drawFromStock(
  state: DonkeyGameState,
  playerId: string,
  rng: () => number = Math.random
): DonkeyMoveResult {
  if (state.phase !== 'PASSING' || state.subPhase !== 'awaiting-draw') {
    return {
      ok: false,
      error: 'A stock draw is not expected right now.',
      state,
    };
  }
  if (state.awaitingPassConfirmation) {
    return {
      ok: false,
      error: 'Confirm device handover before drawing.',
      state,
    };
  }

  const active = state.players[state.activePlayerIndex];
  if (!active || active.id !== playerId) {
    return { ok: false, error: 'It is not your turn to draw.', state };
  }
  if (active.hasCompletedSet) {
    return {
      ok: false,
      error: 'You already hold a matching set—signal Sneak Freeze instead.',
      state,
    };
  }
  if (active.hand.length !== 4) {
    return {
      ok: false,
      error: 'Players must hold 4 cards before drawing from the stock.',
      state,
    };
  }

  const { drawnCard, nextStockPile, nextDiscardPile, recycled } =
    drawFromStockWithRecycle(state.stockPile, state.discardPile, rng);
  if (!drawnCard) {
    return {
      ok: false,
      error: 'No cards remain in either the stock or discard pile.',
      state,
    };
  }

  const nextHand = [...active.hand, drawnCard];
  const matched = findMatchingSet(nextHand, state.rules.matchingRule);

  const updatedPlayers = state.players.map((p, idx) =>
    idx === state.activePlayerIndex
      ? {
          ...p,
          hand: nextHand,
          hasCompletedSet: matched !== null,
          completedSetCards: matched ?? [],
          justReceivedCardId: drawnCard.id,
        }
      : { ...p, justReceivedCardId: null }
  );

  const isTwoPlayer = state.players.length === 2;
  const recycleNote = recycled ? ' (Discard pile recycled into new stock.)' : '';

  return {
    ok: true,
    state: {
      ...state,
      stockPile: nextStockPile,
      discardPile: nextDiscardPile,
      players: updatedPlayers,
      subPhase: matched !== null ? 'ready-for-sneak-freeze' : 'awaiting-pass',
      twoPlayerStep: isTwoPlayer ? 'initiator-pass' : state.twoPlayerStep,
      lastActionSummary:
        matched !== null
          ? `${active.name} drew from the stock and completed a matching set!${recycleNote}`
          : `${active.name} drew 1 card from the stock.${recycleNote}`,
    },
  };
}

function advanceTurnControl(
  state: DonkeyGameState,
  prevActor: DonkeyPlayerState,
  nextActiveIndex: number,
  nextSubPhase: DonkeyGameState['subPhase'],
  summary: string
): DonkeyGameState {
  const nextActor = state.players[nextActiveIndex];
  const humanCount = state.players.filter((p) => p.type === 'human').length;
  const prevHumanId =
    prevActor.type === 'human' ? prevActor.id : state.previousHumanId;

  const needsHandover =
    humanCount >= 2 &&
    nextActor.type === 'human' &&
    prevHumanId !== nextActor.id;

  return {
    ...state,
    activePlayerIndex: nextActiveIndex,
    subPhase: nextSubPhase,
    awaitingPassConfirmation: needsHandover,
    previousHumanId: prevHumanId,
    lastActionSummary: summary,
  };
}

/**
 * Handles selecting one card from a 5-card hand to pass to the next player,
 * return in 2-player mode, or discard at the end of an exchange cycle.
 */
export function submitCardPass(
  state: DonkeyGameState,
  playerId: string,
  cardId: string
): DonkeyMoveResult {
  if (
    state.phase !== 'PASSING' ||
    (state.subPhase !== 'awaiting-pass' && state.subPhase !== 'awaiting-discard')
  ) {
    return {
      ok: false,
      error: 'You cannot pass or discard a card right now.',
      state,
    };
  }
  if (state.awaitingPassConfirmation) {
    return {
      ok: false,
      error: 'Confirm device handover before passing a card.',
      state,
    };
  }

  const activeIdx = state.activePlayerIndex;
  const actor = state.players[activeIdx];
  if (!actor || actor.id !== playerId) {
    return { ok: false, error: 'It is not your turn.', state };
  }
  if (actor.hasCompletedSet) {
    return {
      ok: false,
      error: 'You cannot pass a card after completing a matching set.',
      state,
    };
  }
  if (actor.hand.length !== 5) {
    return {
      ok: false,
      error: 'You must hold 5 cards before selecting one to pass or discard.',
      state,
    };
  }

  const chosenCard = actor.hand.find((c) => c.id === cardId);
  if (!chosenCard) {
    return {
      ok: false,
      error: 'Selected card is not in your hand.',
      state,
    };
  }

  const actorNextHand = actor.hand.filter((c) => c.id !== cardId);
  const isTwoPlayer = state.players.length === 2;

  // 2-PLAYER SPECIAL EXCHANGE
  if (isTwoPlayer) {
    const otherIdx = activeIdx === 0 ? 1 : 0;
    const otherPlayer = state.players[otherIdx];

    if (state.twoPlayerStep === 'initiator-pass') {
      const recipientNextHand = [...otherPlayer.hand, chosenCard];
      const matched = findMatchingSet(
        recipientNextHand,
        state.rules.matchingRule
      );

      let nextMemories = state.botMemories;
      if (actor.type === 'bot') {
        nextMemories = appendBotMemory(nextMemories, actor.id, {
          roundNumber: state.roundNumber,
          actorId: actor.id,
          recipientId: otherPlayer.id,
          card: chosenCard,
          kind: 'passed',
        });
      }
      if (otherPlayer.type === 'bot') {
        nextMemories = appendBotMemory(nextMemories, otherPlayer.id, {
          roundNumber: state.roundNumber,
          actorId: actor.id,
          recipientId: otherPlayer.id,
          card: chosenCard,
          kind: 'received',
        });
      }

      const updatedPlayers = state.players.map((p, idx) => {
        if (idx === activeIdx) {
          return {
            ...p,
            hand: actorNextHand,
            justReceivedCardId: null,
          };
        }
        return {
          ...p,
          hand: recipientNextHand,
          hasCompletedSet: matched !== null,
          completedSetCards: matched ?? [],
          justReceivedCardId: chosenCard.id,
        };
      });

      const baseNext: DonkeyGameState = {
        ...state,
        players: updatedPlayers,
        twoPlayerStep: 'opponent-return',
        botMemories: nextMemories,
      };

      return {
        ok: true,
        state: advanceTurnControl(
          baseNext,
          actor,
          otherIdx,
          matched !== null ? 'ready-for-sneak-freeze' : 'awaiting-pass',
          matched !== null
            ? `${actor.name} passed face-down to ${otherPlayer.name} — ${otherPlayer.name} completed a set!`
            : `${actor.name} passed 1 card face-down to ${otherPlayer.name}.`
        ),
      };
    }

    if (state.twoPlayerStep === 'opponent-return') {
      const initiatorNextHand = [...otherPlayer.hand, chosenCard];
      const matched = findMatchingSet(
        initiatorNextHand,
        state.rules.matchingRule
      );

      let nextMemories = state.botMemories;
      if (actor.type === 'bot') {
        nextMemories = appendBotMemory(nextMemories, actor.id, {
          roundNumber: state.roundNumber,
          actorId: actor.id,
          recipientId: otherPlayer.id,
          card: chosenCard,
          kind: 'passed',
        });
      }
      if (otherPlayer.type === 'bot') {
        nextMemories = appendBotMemory(nextMemories, otherPlayer.id, {
          roundNumber: state.roundNumber,
          actorId: actor.id,
          recipientId: otherPlayer.id,
          card: chosenCard,
          kind: 'received',
        });
      }

      const updatedPlayers = state.players.map((p, idx) => {
        if (idx === activeIdx) {
          return {
            ...p,
            hand: actorNextHand,
            justReceivedCardId: null,
          };
        }
        return {
          ...p,
          hand: initiatorNextHand,
          hasCompletedSet: matched !== null,
          completedSetCards: matched ?? [],
          justReceivedCardId: chosenCard.id,
        };
      });

      const baseNext: DonkeyGameState = {
        ...state,
        players: updatedPlayers,
        twoPlayerStep: 'initiator-discard',
        botMemories: nextMemories,
      };

      return {
        ok: true,
        state: advanceTurnControl(
          baseNext,
          actor,
          otherIdx,
          matched !== null ? 'ready-for-sneak-freeze' : 'awaiting-discard',
          matched !== null
            ? `${actor.name} returned a card — ${otherPlayer.name} completed a set!`
            : `${actor.name} passed 1 card back. ${otherPlayer.name} now discards 1 card.`
        ),
      };
    }

    // twoPlayerStep === 'initiator-discard': discard chosenCard, switch active player to opponent!
    const updatedPlayers = state.players.map((p, idx) =>
      idx === activeIdx
        ? { ...p, hand: actorNextHand, justReceivedCardId: null }
        : { ...p, justReceivedCardId: null }
    );
    const nextInitiator = activeIdx === 0 ? 1 : 0;

    const baseNext: DonkeyGameState = {
      ...state,
      players: updatedPlayers,
      discardPile: [...state.discardPile, chosenCard],
      cycleCount: state.cycleCount + 1,
      twoPlayerInitiatorIndex: nextInitiator,
      twoPlayerStep: 'initiator-draw',
    };

    return {
      ok: true,
      state: advanceTurnControl(
        baseNext,
        actor,
        nextInitiator,
        'awaiting-draw',
        `${actor.name} discarded ${formatCardLabel(chosenCard)}. ${state.players[nextInitiator].name} draws next.`
      ),
    };
  }

  // STANDARD 3–4 PLAYER PASSING CHAIN
  const isFinalInChain =
    state.chainCursor >= state.passingChainIndices.length - 1;

  if (isFinalInChain) {
    // Final player discards their selected card; new cycle starts with dealer drawing
    const updatedPlayers = state.players.map((p, idx) =>
      idx === activeIdx
        ? { ...p, hand: actorNextHand, justReceivedCardId: null }
        : { ...p, justReceivedCardId: null }
    );

    const baseNext: DonkeyGameState = {
      ...state,
      players: updatedPlayers,
      discardPile: [...state.discardPile, chosenCard],
      chainCursor: 0,
      cycleCount: state.cycleCount + 1,
    };

    return {
      ok: true,
      state: advanceTurnControl(
        baseNext,
        actor,
        state.dealerIndex,
        'awaiting-draw',
        `${actor.name} discarded ${formatCardLabel(chosenCard)} to end cycle ${state.cycleCount}. ${state.players[state.dealerIndex].name} draws next.`
      ),
    };
  }

  // Pass face-down to next player in passing chain
  const nextCursor = state.chainCursor + 1;
  const recipientIdx = state.passingChainIndices[nextCursor];
  const recipient = state.players[recipientIdx];
  const recipientNextHand = [...recipient.hand, chosenCard];
  const matched = findMatchingSet(recipientNextHand, state.rules.matchingRule);

  let nextMemories = state.botMemories;
  if (actor.type === 'bot') {
    nextMemories = appendBotMemory(nextMemories, actor.id, {
      roundNumber: state.roundNumber,
      actorId: actor.id,
      recipientId: recipient.id,
      card: chosenCard,
      kind: 'passed',
    });
  }
  if (recipient.type === 'bot') {
    nextMemories = appendBotMemory(nextMemories, recipient.id, {
      roundNumber: state.roundNumber,
      actorId: actor.id,
      recipientId: recipient.id,
      card: chosenCard,
      kind: 'received',
    });
  }

  const updatedPlayers = state.players.map((p, idx) => {
    if (idx === activeIdx) {
      return { ...p, hand: actorNextHand, justReceivedCardId: null };
    }
    if (idx === recipientIdx) {
      return {
        ...p,
        hand: recipientNextHand,
        hasCompletedSet: matched !== null,
        completedSetCards: matched ?? [],
        justReceivedCardId: chosenCard.id,
      };
    }
    return { ...p, justReceivedCardId: null };
  });

  const baseNext: DonkeyGameState = {
    ...state,
    players: updatedPlayers,
    chainCursor: nextCursor,
    botMemories: nextMemories,
  };

  return {
    ok: true,
    state: advanceTurnControl(
      baseNext,
      actor,
      recipientIdx,
      matched !== null ? 'ready-for-sneak-freeze' : 'awaiting-pass',
      matched !== null
        ? `${actor.name} passed 1 card face-down to ${recipient.name} — ${recipient.name} completed a set!`
        : `${actor.name} passed 1 card face-down to ${recipient.name}.`
    ),
  };
}

/**
 * Triggers Sneak Freeze when the active player holds 4 matching cards.
 * If the player holds 5 cards (just drew/received), automatically moves the extra card
 * to the discard pile so every hand stays at 4 cards.
 */
export function triggerSneakFreeze(
  state: DonkeyGameState,
  playerId: string,
  timestampMs: number = Date.now(),
  rng: () => number = Math.random
): DonkeyMoveResult {
  if (state.phase !== 'PASSING') {
    return {
      ok: false,
      error: 'Sneak Freeze can only be triggered during active passing.',
      state,
    };
  }
  if (state.awaitingPassConfirmation) {
    return {
      ok: false,
      error: 'Confirm device handover first.',
      state,
    };
  }

  const playerIdx = state.players.findIndex((p) => p.id === playerId);
  if (playerIdx === -1) {
    return { ok: false, error: 'Player not found.', state };
  }

  const player = state.players[playerIdx];
  const extracted = extractCompletedSetAndExtraCard(
    player.hand,
    state.rules.matchingRule
  );
  if (!extracted) {
    return {
      ok: false,
      error: 'You need four matching cards to perform a Sneak Freeze.',
      state,
    };
  }

  const updatedPlayers = state.players.map((p, idx) =>
    idx === playerIdx
      ? {
          ...p,
          hand: extracted.setCards,
          hasCompletedSet: true,
          completedSetCards: extracted.setCards,
          setsCompletedCount: p.setsCompletedCount + 1,
          justReceivedCardId: null,
        }
      : { ...p, justReceivedCardId: null }
  );

  const nextDiscard = extracted.extraCard
    ? [...state.discardPile, extracted.extraCard]
    : state.discardPile;

  const sneakFreeze = createSneakFreezeState(
    updatedPlayers,
    playerIdx,
    timestampMs,
    state.rules.reactionWindowMs,
    rng
  );

  return {
    ok: true,
    state: {
      ...state,
      phase: 'SNEAK_FREEZE',
      players: updatedPlayers,
      discardPile: nextDiscard,
      activePlayerIndex: playerIdx,
      awaitingPassConfirmation: false,
      sneakFreeze,
      lastActionSummary: `Sneak Freeze! ${player.name} secretly placed their hand face-down! React quickly!`,
    },
  };
}

function finalizeSneakFreezeRound(state: DonkeyGameState): DonkeyGameState {
  if (!state.sneakFreeze) return state;

  const initiator = state.players.find(
    (p) => p.id === state.sneakFreeze!.initiatorId
  )!;
  const resolution = finalizeReactionOrder(state.players, state.sneakFreeze);

  let updatedPlayers = [...state.players];
  let awardedLetter: DonkeyRoundSummary['awardedLetter'] = null;
  let becameDonkey = false;
  let donkeyLoserId: string | null = null;

  if (resolution.loserId) {
    updatedPlayers = state.players.map((p) => {
      if (p.id !== resolution.loserId) return p;
      const res = awardDonkeyLetter(p);
      awardedLetter = res.awardedLetter;
      becameDonkey = res.becameDonkey;
      if (becameDonkey) {
        donkeyLoserId = p.id;
      }
      return res.updatedPlayer;
    });
  }

  const summaryText = resolution.twoPlayerSaved
    ? `${initiator.name} completed a set, but the opponent noticed in time — no DONKEY letter awarded!`
    : `${resolution.loserName} reacted last and receives letter "${awardedLetter}"!`;

  const roundSummary: DonkeyRoundSummary = {
    roundNumber: state.roundNumber,
    initiatorId: initiator.id,
    initiatorName: initiator.name,
    completedSetCards: [...initiator.completedSetCards],
    reactionOrder: resolution.reactionOrder,
    loserId: resolution.loserId,
    loserName: resolution.loserName,
    awardedLetter,
    twoPlayerSaved: resolution.twoPlayerSaved,
    reason: summaryText,
  };

  const standings = computeDonkeyStandings(updatedPlayers);
  const overallOver =
    becameDonkey || updatedPlayers.some((p) => hasSpelledDonkey(p.letters));

  const winnerIds = overallOver
    ? standings.filter((s) => s.isWinner).map((s) => s.playerId)
    : [];

  return {
    ...state,
    phase: overallOver ? 'GAME_OVER' : 'ROUND_OVER',
    players: updatedPlayers,
    lastRoundSummary: roundSummary,
    roundHistory: [...state.roundHistory, roundSummary],
    donkeyLoserId:
      donkeyLoserId ??
      updatedPlayers.find((p) => hasSpelledDonkey(p.letters))?.id ??
      null,
    winnerIds,
    standings,
    lastActionSummary: overallOver
      ? `${resolution.loserName} completed D-O-N-K-E-Y! Game Over!`
      : summaryText,
  };
}

export function reactToSneakFreeze(
  state: DonkeyGameState,
  playerId: string,
  timestampMs: number = Date.now()
): DonkeyMoveResult {
  if (state.phase !== 'SNEAK_FREEZE' || !state.sneakFreeze) {
    return {
      ok: false,
      error: 'There is no active Sneak Freeze to react to.',
      state,
    };
  }

  const player = state.players.find((p) => p.id === playerId);
  if (!player) {
    return { ok: false, error: 'Player not found.', state };
  }

  const { nextSneakFreeze, alreadyReacted } = recordPlayerReaction(
    state.sneakFreeze,
    player,
    timestampMs
  );
  if (alreadyReacted) {
    return {
      ok: false,
      error: `${player.name} has already reacted.`,
      state,
    };
  }

  const nextStateBase: DonkeyGameState = {
    ...state,
    sneakFreeze: nextSneakFreeze,
  };

  // Resolve as soon as every player at the table has reacted
  if (nextSneakFreeze.reactions.length >= state.players.length) {
    return {
      ok: true,
      state: finalizeSneakFreezeRound(nextStateBase),
    };
  }

  return {
    ok: true,
    state: {
      ...nextStateBase,
      lastActionSummary: `${player.name} placed their hand down!`,
    },
  };
}

export function resolveReactionTimeout(
  state: DonkeyGameState
): DonkeyMoveResult {
  if (state.phase !== 'SNEAK_FREEZE' || !state.sneakFreeze) {
    return { ok: true, state };
  }
  return {
    ok: true,
    state: finalizeSneakFreezeRound(state),
  };
}

export function executeBotStep(
  state: DonkeyGameState,
  rng: () => number = Math.random,
  timestampMs: number = Date.now()
): DonkeyMoveResult {
  if (state.phase !== 'PASSING' || state.awaitingPassConfirmation) {
    return {
      ok: false,
      error: 'Not in an automated bot passing state.',
      state,
    };
  }

  const active = state.players[state.activePlayerIndex];
  if (!active || active.type !== 'bot') {
    return { ok: false, error: 'Active player is not a bot.', state };
  }

  if (state.subPhase === 'ready-for-sneak-freeze' || active.hasCompletedSet) {
    return triggerSneakFreeze(state, active.id, timestampMs, rng);
  }

  if (state.subPhase === 'awaiting-draw') {
    return drawFromStock(state, active.id, rng);
  }

  const observation = createBotDonkeyObservation(state, active.id);
  const chosenCardId = chooseDonkeyBotCardToPass(
    observation,
    active.difficulty,
    rng
  );
  return submitCardPass(state, active.id, chosenCardId);
}

export function startNextRound(
  state: DonkeyGameState,
  rng: () => number = Math.random
): DonkeyMoveResult {
  if (state.phase !== 'ROUND_OVER') {
    return {
      ok: false,
      error: 'Can only start the next round after the current round finishes.',
      state,
    };
  }

  const nextDealerIndex = (state.dealerIndex + 1) % state.players.length;
  return {
    ok: true,
    state: initializeRound(
      state.players,
      nextDealerIndex,
      state.roundNumber + 1,
      {
        mode: state.mode,
        direction: state.direction,
        rules: state.rules,
        roundHistory: state.roundHistory,
      },
      rng
    ),
  };
}

export function getPublicDonkeyView(state: DonkeyGameState): PublicDonkeyView {
  const humanPlayers = state.players.filter((p) => p.type === 'human');
  const activePlayerRaw = state.players[state.activePlayerIndex];
  const roundResolved =
    state.phase === 'ROUND_OVER' || state.phase === 'GAME_OVER';

  // Determine which single human (if any) is allowed to see their private hand right now
  let authorizedHumanId: string | null = null;
  if (!roundResolved && !state.awaitingPassConfirmation && state.phase === 'PASSING') {
    if (activePlayerRaw.type === 'human') {
      authorizedHumanId = activePlayerRaw.id;
    } else if (humanPlayers.length === 1) {
      authorizedHumanId = humanPlayers[0].id;
    }
  }

  const publicPlayers: PublicDonkeyPlayerView[] = state.players.map((p) => {
    const canSeeHand = roundResolved || p.id === authorizedHumanId;
    const reaction = state.sneakFreeze?.reactions.find(
      (r) => r.playerId === p.id
    );

    return {
      id: p.id,
      name: p.name,
      type: p.type,
      difficulty: p.difficulty,
      visibleHand: canSeeHand ? [...p.hand] : null,
      handCount: p.hand.length,
      letters: [...p.letters],
      hasCompletedSet: canSeeHand ? p.hasCompletedSet : false,
      completedSetCards: canSeeHand ? [...p.completedSetCards] : null,
      setsCompletedCount: p.setsCompletedCount,
      roundsLostCount: p.roundsLostCount,
      justReceivedCardId: canSeeHand ? p.justReceivedCardId : null,
      hasReacted: Boolean(reaction),
      reactionOffsetMs: reaction ? reaction.offsetMs : null,
      timedOutReaction: reaction ? reaction.timedOut : false,
    };
  });

  const prevHuman = state.previousHumanId
    ? state.players.find((p) => p.id === state.previousHumanId) ?? null
    : null;

  const topDiscardCard: StandardCard | null =
    state.discardPile.length > 0
      ? state.discardPile[state.discardPile.length - 1]
      : null;

  return {
    mode: state.mode,
    direction: state.direction,
    rules: state.rules,
    phase: state.phase,
    subPhase: state.subPhase,
    roundNumber: state.roundNumber,
    cycleCount: state.cycleCount,
    stockCount: state.stockPile.length,
    discardCount: state.discardPile.length,
    topDiscardCard,
    players: publicPlayers,
    dealerIndex: state.dealerIndex,
    activePlayerIndex: state.activePlayerIndex,
    activePlayer: publicPlayers[state.activePlayerIndex],
    isTwoPlayerMode: state.players.length === 2,
    twoPlayerStep: state.twoPlayerStep,
    sneakFreeze: state.sneakFreeze
      ? {
          initiatorId: state.sneakFreeze.initiatorId,
          initiatorName: state.sneakFreeze.initiatorName,
          startedAtMs: state.sneakFreeze.startedAtMs,
          windowMs: state.sneakFreeze.windowMs,
          reactions: [...state.sneakFreeze.reactions],
        }
      : null,
    awaitingPassConfirmation: state.awaitingPassConfirmation,
    previousHumanName: prevHuman?.name ?? null,
    lastActionSummary: state.lastActionSummary,
    lastRoundSummary: state.lastRoundSummary,
    roundHistory: state.roundHistory,
    donkeyLoserId: state.donkeyLoserId,
    winnerIds: state.winnerIds,
    standings: state.standings,
  };
}
