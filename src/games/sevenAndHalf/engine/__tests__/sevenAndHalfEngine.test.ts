import { describe, expect, it } from 'vitest';
import type { PlayerSeatConfig } from '../../../../types/multiplayer';
import {
  DEFAULT_SEVEN_AND_HALF_RULES,
  calculateHandTotal,
  chooseSevenAndHalfBotAction,
  computeDrawProbabilities,
  confirmPassDevice,
  continueAfterReveal,
  createBotObservation,
  createDeck,
  createSevenAndHalfGame,
  cutAndDealRound,
  cutDeck,
  evaluateHand,
  executeBotStep,
  getDealingOrderIndices,
  getMaxAffordableStake,
  getPublicSevenAndHalfView,
  getUnseenCards,
  hit,
  placeStake,
  selectNextDealer,
  shuffleDeck,
  stand,
  startNextRound,
  validateStakeAmount,
} from '../gameEngine';
import type {
  SevenAndHalfCard,
  SevenAndHalfGameState,
  SevenAndHalfRank,
  SevenAndHalfRulesConfig,
  SevenAndHalfSetupConfig,
  SevenAndHalfSuit,
} from '../types';

function makeCard(
  rank: SevenAndHalfRank,
  suit: SevenAndHalfSuit
): SevenAndHalfCard {
  const baseValue = rank >= 11 ? 0.5 : rank;
  return {
    id: `${suit}-${rank}`,
    kind: 'standard',
    rank,
    suit,
    baseValue,
  };
}

function makeSeats(
  count: number,
  types: readonly ('human' | 'bot')[] = []
): PlayerSeatConfig[] {
  return Array.from({ length: count }, (_, idx) => {
    const type = types[idx] ?? (idx === 0 ? 'human' : 'bot');
    return {
      id: `seat-${idx + 1}`,
      name: type === 'human' ? `Player ${idx + 1}` : `Bot ${idx + 1}`,
      type,
      difficulty: 'normal',
    };
  });
}

function makeConfig(
  overrides: Partial<SevenAndHalfSetupConfig> = {},
  ruleOverrides: Partial<SevenAndHalfRulesConfig> = {}
): SevenAndHalfSetupConfig {
  return {
    mode: overrides.mode ?? 'vs-bots',
    direction: overrides.direction ?? 'anticlockwise',
    seats: overrides.seats ?? makeSeats(3),
    initialDealerChoice: overrides.initialDealerChoice ?? 0,
    rules: {
      ...DEFAULT_SEVEN_AND_HALF_RULES,
      ...ruleOverrides,
      naturalSevenAndHalf: {
        ...DEFAULT_SEVEN_AND_HALF_RULES.naturalSevenAndHalf,
        ...ruleOverrides.naturalSevenAndHalf,
      },
      wildCard: {
        ...DEFAULT_SEVEN_AND_HALF_RULES.wildCard,
        ...ruleOverrides.wildCard,
      },
      pairOfSevens: {
        ...DEFAULT_SEVEN_AND_HALF_RULES.pairOfSevens,
        ...ruleOverrides.pairOfSevens,
      },
    },
  };
}

function deterministicRng(seed = 42): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('7½ (Seven and a Half) Deck & Card Values', () => {
  it('builds a 40-card deck excluding all 8s, 9s, and 10s', () => {
    const deck = createDeck();
    expect(deck).toHaveLength(40);
    const ranks = new Set(deck.map((c) => c.rank));
    expect(ranks.has(8 as never)).toBe(false);
    expect(ranks.has(9 as never)).toBe(false);
    expect(ranks.has(10 as never)).toBe(false);
    expect(new Set(deck.map((c) => c.id)).size).toBe(40);
  });

  it('evaluates Ace as 1, 2–7 as face value, and J/Q/K as 0.5', () => {
    expect(calculateHandTotal([makeCard(1, 'spades')])).toBe(1);
    expect(calculateHandTotal([makeCard(7, 'hearts')])).toBe(7);
    expect(calculateHandTotal([makeCard(11, 'clubs')])).toBe(0.5);
    expect(calculateHandTotal([makeCard(12, 'diamonds')])).toBe(0.5);
    expect(calculateHandTotal([makeCard(13, 'spades')])).toBe(0.5);
    expect(
      calculateHandTotal([
        makeCard(4, 'hearts'),
        makeCard(3, 'clubs'),
        makeCard(12, 'spades'),
      ])
    ).toBe(7.5);
  });

  it('detects bust above 7.5 and exact 7.5', () => {
    const exact = evaluateHand([makeCard(7, 'hearts'), makeCard(13, 'diamonds')]);
    expect(exact.total).toBe(7.5);
    expect(exact.isSevenAndHalf).toBe(true);
    expect(exact.isBust).toBe(false);

    const busted = evaluateHand([makeCard(5, 'hearts'), makeCard(3, 'clubs')]);
    expect(busted.total).toBe(8);
    expect(busted.isBust).toBe(true);
    expect(busted.isSevenAndHalf).toBe(false);
  });

  it('evaluates optional Natural 7½, Wild Card, and Pair of Sevens variants', () => {
    const naturalEval = evaluateHand(
      [makeCard(7, 'clubs'), makeCard(11, 'hearts')],
      {
        ...DEFAULT_SEVEN_AND_HALF_RULES,
        naturalSevenAndHalf: {
          enabled: true,
          beatsRegularSevenAndHalf: true,
          doublePayout: true,
          autoTakeoverBank: true,
        },
      }
    );
    expect(naturalEval.isNaturalSevenAndHalf).toBe(true);
    expect(naturalEval.isSevenAndHalf).toBe(true);

    // Wild K♦ combined with 3 should choose 4.5? Allowed values [0.5, 1..7] -> chooses 4 to hit 7!
    const wildEval = evaluateHand(
      [makeCard(3, 'spades'), makeCard(13, 'diamonds')],
      {
        ...DEFAULT_SEVEN_AND_HALF_RULES,
        wildCard: {
          enabled: true,
          cardKey: 'diamonds-13',
          allowedValues: [0.5, 1, 2, 3, 4, 5, 6, 7],
        },
      }
    );
    expect(wildEval.wildCardUsed).toBe(true);
    expect(wildEval.wildAssignedValue).toBe(4);
    expect(wildEval.total).toBe(7);

    // Wild K♦ + 7♠ chooses 0.5 to reach 7.5 (and triggers Natural if enabled)
    const wildExact = evaluateHand(
      [makeCard(7, 'spades'), makeCard(13, 'diamonds')],
      {
        ...DEFAULT_SEVEN_AND_HALF_RULES,
        wildCard: {
          enabled: true,
          cardKey: 'diamonds-13',
          allowedValues: [0.5, 1, 2, 3, 4, 5, 6, 7],
        },
        naturalSevenAndHalf: {
          enabled: true,
          beatsRegularSevenAndHalf: true,
          doublePayout: true,
          autoTakeoverBank: true,
        },
      }
    );
    expect(wildExact.total).toBe(7.5);
    expect(wildExact.wildAssignedValue).toBe(0.5);
    expect(wildExact.isNaturalSevenAndHalf).toBe(true);

    // Pair of Sevens option
    const pairEval = evaluateHand(
      [makeCard(7, 'hearts'), makeCard(7, 'spades')],
      {
        ...DEFAULT_SEVEN_AND_HALF_RULES,
        pairOfSevens: { enabled: true, doublePayout: true },
      }
    );
    expect(pairEval.isPairOfSevens).toBe(true);
    expect(pairEval.isSevenAndHalf).toBe(true);
    expect(pairEval.total).toBe(7.5);
  });

  it('cuts a shuffled deck without losing or duplicating cards', () => {
    const deck = shuffleDeck(createDeck(), deterministicRng(10));
    const cut = cutDeck(deck, 15);
    expect(cut).toHaveLength(40);
    expect(cut[0].id).toBe(deck[15].id);
    expect(cut[39].id).toBe(deck[14].id);
    expect(new Set(cut.map((c) => c.id)).size).toBe(40);
  });
});

describe('7½ Dealing, Turn Order, Bust Forfeiture & Settlement', () => {
  it('deals counter-clockwise by default with dealer receiving the last card', () => {
    const order = getDealingOrderIndices(4, 1, 'anticlockwise');
    expect(order).toEqual([0, 3, 2, 1]);

    const state = createSevenAndHalfGame(
      makeConfig(
        {
          seats: makeSeats(4, ['human', 'bot', 'bot', 'bot']),
          initialDealerChoice: 1,
          direction: 'anticlockwise',
        },
        { sessionMode: 'casual', allowOptionalCut: false }
      ),
      deterministicRng(7)
    );

    expect(state.phase).toBe('PLAYER_TURNS');
    expect(state.turnOrderIndices).toEqual([0, 3, 2]);
    expect(state.players.every((p) => p.cards.length === 1)).toBe(true);
    expect(state.players.every((p) => p.initialCardRevealed === false)).toBe(true);
  });

  it('transfers busted player stake to dealer bankroll immediately upon bust', () => {
    const base = createSevenAndHalfGame(
      makeConfig(
        {
          seats: makeSeats(2, ['human', 'bot']),
          initialDealerChoice: 1,
        },
        { allowOptionalCut: false }
      ),
      deterministicRng(99)
    );

    const betRes = placeStake(base, 'seat-1', 20);
    expect(betRes.ok).toBe(true);
    expect(betRes.state.players[0].balance).toBe(80);
    expect(betRes.state.dealerBankroll).toBe(500);

    // Force player 1 hand = 6 and top of deck = 3 so next hit busts immediately
    const rigged: SevenAndHalfGameState = {
      ...betRes.state,
      players: betRes.state.players.map((p, idx) =>
        idx === 0
          ? {
              ...p,
              cards: [makeCard(6, 'spades')],
              total: 6,
              evaluation: evaluateHand([makeCard(6, 'spades')], betRes.state.rules),
            }
          : p
      ),
      deck: [makeCard(3, 'hearts'), ...betRes.state.deck.filter((c) => c.id !== 'hearts-3')],
    };

    const hitRes = hit(rigged, 'seat-1');
    expect(hitRes.ok).toBe(true);
    expect(hitRes.state.players[0].status).toBe('bust');
    expect(hitRes.state.players[0].initialCardRevealed).toBe(true);
    // Stake transferred immediately on bust!
    expect(hitRes.state.dealerBankroll).toBe(520);
    expect(hitRes.state.phase).toBe('DEALER_TURN');
  });

  it('settles dealer wins ties by default and allows optional push on ties', () => {
    const startDefault = createSevenAndHalfGame(
      makeConfig(
        { seats: makeSeats(2, ['human', 'human']), initialDealerChoice: 1 },
        { allowOptionalCut: false, dealerWinsTies: true }
      ),
      deterministicRng(5)
    );

    const bet1 = placeStake(startDefault, 'seat-1', 15).state;
    const riggedDefault: SevenAndHalfGameState = {
      ...bet1,
      awaitingPassConfirmation: false,
      players: [
        {
          ...bet1.players[0],
          cards: [makeCard(6, 'hearts')],
          total: 6,
          evaluation: evaluateHand([makeCard(6, 'hearts')], bet1.rules),
        },
        {
          ...bet1.players[1],
          cards: [makeCard(6, 'clubs')],
          total: 6,
          evaluation: evaluateHand([makeCard(6, 'clubs')], bet1.rules),
        },
      ],
    };

    const p1Stand = stand(riggedDefault, 'seat-1').state;
    expect(p1Stand.phase).toBe('DEALER_TURN');
    const dealerStand = stand(p1Stand, 'seat-2').state;
    expect(dealerStand.phase).toBe('ROUND_OVER');
    expect(dealerStand.lastRoundSummary?.outcomes.find((o) => o.playerId === 'seat-1')?.outcome).toBe(
      'dealer-win'
    );
    expect(dealerStand.players[0].balance).toBe(85);
    expect(dealerStand.dealerBankroll).toBe(515);

    // Now test push when dealerWinsTies is false
    const startPush = createSevenAndHalfGame(
      makeConfig(
        { seats: makeSeats(2, ['human', 'human']), initialDealerChoice: 1 },
        { allowOptionalCut: false, dealerWinsTies: false }
      ),
      deterministicRng(5)
    );
    const betPush = placeStake(startPush, 'seat-1', 15).state;
    const riggedPush: SevenAndHalfGameState = {
      ...betPush,
      awaitingPassConfirmation: false,
      players: [
        {
          ...betPush.players[0],
          cards: [makeCard(6, 'hearts')],
          total: 6,
          evaluation: evaluateHand([makeCard(6, 'hearts')], betPush.rules),
        },
        {
          ...betPush.players[1],
          cards: [makeCard(6, 'clubs')],
          total: 6,
          evaluation: evaluateHand([makeCard(6, 'clubs')], betPush.rules),
        },
      ],
    };
    const afterPush = stand(stand(riggedPush, 'seat-1').state, 'seat-2').state;
    expect(afterPush.lastRoundSummary?.outcomes.find((o) => o.playerId === 'seat-1')?.outcome).toBe(
      'push'
    );
    expect(afterPush.players[0].balance).toBe(100);
    expect(afterPush.dealerBankroll).toBe(500);
  });

  it('pays out surviving players when the dealer busts', () => {
    const base = createSevenAndHalfGame(
      makeConfig(
        { seats: makeSeats(3, ['human', 'human', 'human']), initialDealerChoice: 0 },
        { allowOptionalCut: false }
      ),
      deterministicRng(12)
    );
    // Turn order counter-clockwise from dealer 0: seat-3 (idx 2), seat-2 (idx 1)
    let state = placeStake(base, 'seat-3', 20).state;
    state = placeStake(state, 'seat-2', 10).state;

    state = {
      ...state,
      awaitingPassConfirmation: false,
      deck: [makeCard(4, 'spades'), ...state.deck.filter((c) => c.id !== 'spades-4')],
      players: [
        {
          ...state.players[0],
          cards: [makeCard(5, 'hearts')],
          total: 5,
          evaluation: evaluateHand([makeCard(5, 'hearts')], state.rules),
        },
        {
          ...state.players[1],
          cards: [makeCard(4, 'clubs')],
          total: 4,
          evaluation: evaluateHand([makeCard(4, 'clubs')], state.rules),
        },
        {
          ...state.players[2],
          cards: [makeCard(6, 'diamonds')],
          total: 6,
          evaluation: evaluateHand([makeCard(6, 'diamonds')], state.rules),
        },
      ],
    };

    state = stand(state, 'seat-3').state;
    if (state.awaitingPassConfirmation) state = confirmPassDevice(state).state;
    state = stand(state, 'seat-2').state;
    expect(state.phase).toBe('DEALER_TURN');

    // Dealer hits 4 on 5 -> 9 (bust!)
    const afterDealerBust = hit(state, 'seat-1').state;
    expect(afterDealerBust.phase).toBe('ROUND_OVER');
    expect(afterDealerBust.lastRoundSummary?.dealerBusted).toBe(true);
    expect(afterDealerBust.players[1].balance).toBe(110);
    expect(afterDealerBust.players[2].balance).toBe(120);
    expect(afterDealerBust.dealerBankroll).toBe(470);
  });
});

describe('7½ Dealer Takeover & Betting Coverage Rules', () => {
  it('assigns dealer role to first qualifying 7½ player in dealing order unless dealer also hits 7½', () => {
    const seats = makeSeats(4, ['human', 'human', 'human', 'human']);
    const config = makeConfig({ seats, initialDealerChoice: 0, direction: 'anticlockwise' });
    const base = createSevenAndHalfGame(config, deterministicRng(3));

    const rules = base.rules;
    const sevenHalfEval = evaluateHand([makeCard(7, 'hearts'), makeCard(11, 'spades')], rules);
    const sixEval = evaluateHand([makeCard(6, 'clubs')], rules);

    const mockPlayers = base.players.map((p, idx) => {
      if (idx === 2 || idx === 3) {
        return { ...p, total: 7.5, evaluation: sevenHalfEval, status: 'perfect' as const };
      }
      return { ...p, total: 6, evaluation: sixEval, status: 'stood' as const };
    });

    // Dealing order counter-clockwise from 0 is [3, 2, 1], so index 3 takes over before index 2!
    const selection = selectNextDealer(mockPlayers, 0, 'anticlockwise', rules);
    expect(selection.dealerChanged).toBe(true);
    expect(selection.nextDealerIndex).toBe(3);

    // If dealer ALSO reaches regular 7½, dealer retains the bank
    const dealerAlsoSevenHalf = mockPlayers.map((p, idx) =>
      idx === 0 ? { ...p, total: 7.5, evaluation: sevenHalfEval, status: 'perfect' as const } : p
    );
    const keepSelection = selectNextDealer(dealerAlsoSevenHalf, 0, 'anticlockwise', rules);
    expect(keepSelection.dealerChanged).toBe(false);
    expect(keepSelection.nextDealerIndex).toBe(0);
  });

  it('enforces min/max stake and dealer bankroll coverage', () => {
    const rules = DEFAULT_SEVEN_AND_HALF_RULES;
    expect(getMaxAffordableStake(100, 30, 10, rules)).toBe(20);
    expect(validateStakeAmount(25, 100, 30, 10, rules).valid).toBe(false);
    expect(validateStakeAmount(4, 100, 500, 0, rules).valid).toBe(false);
    expect(validateStakeAmount(50, 100, 500, 0, rules).valid).toBe(true);
  });

  it('ends session cleanly when roundLimit is reached', () => {
    const base = createSevenAndHalfGame(
      makeConfig(
        { seats: makeSeats(2, ['human', 'bot']), initialDealerChoice: 1 },
        { sessionMode: 'casual', allowOptionalCut: false, roundLimit: 1 }
      ),
      deterministicRng(44)
    );
    expect(base.phase).toBe('PLAYER_TURNS');
    const afterP1 = stand(base, 'seat-1').state;
    expect(afterP1.phase).toBe('DEALER_TURN');
    let cur = afterP1;
    while (cur.phase === 'DEALER_TURN') {
      cur = executeBotStep(cur, deterministicRng(44)).state;
    }
    expect(cur.phase).toBe('SESSION_OVER');
    expect(cur.sessionEndReason).toContain('1 round');
  });
});

describe('7½ Bot Intelligence, Probability Engine & Pass-and-Play Privacy', () => {
  it('masks other players hidden initial cards in both PublicView and BotObservation', () => {
    const state = createSevenAndHalfGame(
      makeConfig(
        {
          mode: 'pass-and-play',
          seats: makeSeats(3, ['human', 'human', 'bot']),
          initialDealerChoice: 2,
          direction: 'anticlockwise',
        },
        { sessionMode: 'casual', allowOptionalCut: false }
      ),
      deterministicRng(21)
    );

    // Human-to-human handover starts awaiting confirmation, so ALL initial cards are hidden
    const lockedView = getPublicSevenAndHalfView(state);
    expect(lockedView.awaitingPassConfirmation).toBe(true);
    expect(lockedView.players.every((p) => p.cards[0] === null)).toBe(true);

    // After active human confirms ready, ONLY active human sees their own initial card
    const unlocked = confirmPassDevice(state).state;
    const unlockedView = getPublicSevenAndHalfView(unlocked);
    const activeId = unlockedView.activePlayer.id;
    for (const p of unlockedView.players) {
      if (p.id === activeId) {
        expect(p.cards[0]).not.toBeNull();
      } else {
        expect(p.cards[0]).toBeNull();
      }
    }

    // Verify BotObservation for Bot seat-3 never leaks non-bot hidden initial cards
    const obs = createBotObservation(unlocked, 'seat-3');
    expect(obs.ownCards).toHaveLength(1);
    expect(obs.unknownHiddenInitialCardCount).toBe(2);
    expect(obs.visibleCards).toHaveLength(0);
    // Unseen card count must equal remaining deck (37) + 2 unknown hidden initial cards = 39!
    expect(getUnseenCards(obs)).toHaveLength(39);
  });

  it('computes exact draw bust & 7½ probabilities for Hard bot decisions', () => {
    const hand = [makeCard(7, 'hearts')];
    const smallPool = [
      makeCard(11, 'clubs'),
      makeCard(12, 'diamonds'),
      makeCard(1, 'spades'),
      makeCard(2, 'clubs'),
    ];
    const probs = computeDrawProbabilities(
      hand,
      smallPool,
      DEFAULT_SEVEN_AND_HALF_RULES
    );
    // From 7: J/Q (0.5) -> 7.5 (2/4 = 0.5); 1 -> 8 (bust); 2 -> 9 (bust) => bustProb = 0.5
    expect(probs.exactSevenAndHalfProbability).toBeCloseTo(0.5);
    expect(probs.bustProbability).toBeCloseTo(0.5);
    expect(probs.improveProbability).toBeCloseTo(0.5);

    const state = createSevenAndHalfGame(
      makeConfig(
        { seats: makeSeats(2, ['human', 'bot']), initialDealerChoice: 0 },
        { sessionMode: 'casual', allowOptionalCut: false }
      ),
      deterministicRng(15)
    );
    const obs = createBotObservation(state, 'seat-2');
    // Force bot total to 7.0 -> Hard bot should STAND with ~70% bust risk; at 2.0 -> HIT
    const lowDecision = chooseSevenAndHalfBotAction(
      {
        ...obs,
        ownCards: [makeCard(2, 'spades')],
        ownTotal: 2,
        ownEvaluation: evaluateHand([makeCard(2, 'spades')]),
      },
      'hard'
    );
    expect(lowDecision.type).toBe('HIT');

    const highDecision = chooseSevenAndHalfBotAction(
      {
        ...obs,
        ownCards: [makeCard(7, 'spades')],
        ownTotal: 7,
        ownEvaluation: evaluateHand([makeCard(7, 'spades')]),
      },
      'hard'
    );
    expect(highDecision.type).toBe('STAND');
  });

  it('plays multiple complete automated rounds cleanly with chip conservation', () => {
    const rng = deterministicRng(777);
    const seats: PlayerSeatConfig[] = [
      { id: 'h1', name: 'Host', type: 'human', difficulty: 'normal' },
      { id: 'b2', name: 'Normal Bot', type: 'bot', difficulty: 'normal' },
      { id: 'b3', name: 'Hard Bot', type: 'bot', difficulty: 'hard' },
      { id: 'b4', name: 'Banker Bot', type: 'bot', difficulty: 'hard' },
    ];
    let state = createSevenAndHalfGame(
      makeConfig(
        { mode: 'mixed', seats, initialDealerChoice: 3 },
        { sessionMode: 'chips', allowOptionalCut: true, roundLimit: 3 }
      ),
      rng
    );

    const initialTotalChips = 100 * 4 + 500;
    let safetySteps = 0;

    while (state.phase !== 'SESSION_OVER' && safetySteps < 200) {
      safetySteps += 1;
      if (state.phase === 'ROUND_OVER') {
        state = startNextRound(state, rng).state;
        continue;
      }
      if (state.phase === 'BETTING') {
        const humanPending = state.players.find(
          (p) => p.type === 'human' && !p.isDealer && !p.stakePlaced
        );
        if (humanPending) {
          const stakeRes = placeStake(state, humanPending.id, 10);
          expect(stakeRes.ok).toBe(true);
          state = stakeRes.state;
          continue;
        }
      }
      if (state.phase === 'CUT_DECK') {
        state = cutAndDealRound(state, 12, rng).state;
        continue;
      }
      if (state.phase === 'PLAYER_TURNS') {
        const active = state.players[state.turnOrderIndices[state.turnCursor]];
        if (active.type === 'human') {
          state = stand(state, active.id).state;
          continue;
        }
      }
      if (state.phase === 'DEALER_TURN') {
        const dealer = state.players[state.dealerIndex];
        if (dealer.type === 'human') {
          state = stand(state, dealer.id).state;
          continue;
        }
      }
      const res = executeBotStep(state, rng);
      expect(res.ok).toBe(true);
      state = res.state;
    }

    expect(state.phase).toBe('SESSION_OVER');
    expect(state.roundNumber).toBe(3);

    const finalTotalChips =
      state.players.reduce((sum, p) => sum + p.balance, 0) + state.dealerBankroll;
    expect(finalTotalChips).toBe(initialTotalChips);
  });

  it('requires reveal beat before handover when 2+ humans play and a human busts or hits 7½', () => {
    const base = createSevenAndHalfGame(
      makeConfig(
        {
          mode: 'pass-and-play',
          seats: makeSeats(2, ['human', 'human']),
          initialDealerChoice: 1,
        },
        { sessionMode: 'casual', allowOptionalCut: false }
      ),
      deterministicRng(8)
    );
    const ready = confirmPassDevice(base).state;
    const rigged: SevenAndHalfGameState = {
      ...ready,
      players: [
        {
          ...ready.players[0],
          cards: [makeCard(7, 'hearts')],
          total: 7,
          evaluation: evaluateHand([makeCard(7, 'hearts')], ready.rules),
        },
        ready.players[1],
      ],
      deck: [makeCard(13, 'spades'), ...ready.deck.filter((c) => c.id !== 'spades-13')],
    };

    const hitRes = hit(rigged, 'seat-1');
    expect(hitRes.ok).toBe(true);
    expect(hitRes.state.pendingTurnAdvance).toBe(true);
    expect(hitRes.state.players[0].status).toBe('perfect');

    const afterContinue = continueAfterReveal(hitRes.state).state;
    expect(afterContinue.pendingTurnAdvance).toBe(false);
    expect(afterContinue.phase).toBe('DEALER_TURN');
  });
});
