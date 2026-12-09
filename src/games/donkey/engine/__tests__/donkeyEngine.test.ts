import { describe, expect, it } from 'vitest';
import type { PlayerSeatConfig } from '../../../../types/multiplayer';
import type { CardRank, StandardCard, StandardSuit } from '../../../../types/playingCard';
import {
  DEFAULT_DONKEY_RULES,
  DONKEY_SEQUENCE,
  chooseDonkeyBotCardToPass,
  confirmPassDevice,
  createBotDonkeyObservation,
  createDonkeyGame,
  createStandard52Deck,
  drawFromStock,
  executeBotStep,
  findFourOfAKind,
  findSameSuitSet,
  getPublicDonkeyView,
  planBotReaction,
  reactToSneakFreeze,
  resolveReactionTimeout,
  startNextRound,
  submitCardPass,
  triggerSneakFreeze,
  verifyCardConservation,
} from '../gameEngine';
import type {
  DonkeyGameState,
  DonkeyRulesConfig,
  DonkeySetupConfig,
} from '../types';

function card(rank: CardRank, suit: StandardSuit): StandardCard {
  return {
    id: `${suit}-${rank}`,
    kind: 'standard',
    rank,
    suit,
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
  overrides: Partial<DonkeySetupConfig> = {},
  ruleOverrides: Partial<DonkeyRulesConfig> = {}
): DonkeySetupConfig {
  return {
    mode: overrides.mode ?? 'vs-bots',
    direction: overrides.direction ?? 'clockwise',
    seats: overrides.seats ?? makeSeats(3),
    rules: {
      ...DEFAULT_DONKEY_RULES,
      ...ruleOverrides,
    },
  };
}

function deterministicRng(seed = 123): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('Donkey Deck, Setup & Card Conservation', () => {
  it('creates a 52-card standard deck without Jokers or duplicates', () => {
    const deck = createStandard52Deck();
    expect(deck).toHaveLength(52);
    expect(new Set(deck.map((c) => c.id)).size).toBe(52);
  });

  it('deals 4 cards per player and places remaining cards in stock for 2, 3, and 4 players', () => {
    for (const count of [2, 3, 4]) {
      const state = createDonkeyGame(
        makeConfig({ seats: makeSeats(count) }),
        deterministicRng(count * 17)
      );
      expect(state.players).toHaveLength(count);
      expect(state.players.every((p) => p.hand.length === 4)).toBe(true);
      expect(state.stockPile).toHaveLength(52 - 4 * count);
      expect(state.discardPile).toHaveLength(0);

      const conservation = verifyCardConservation(
        state.players.map((p) => p.hand),
        state.stockPile,
        state.discardPile
      );
      expect(conservation.valid).toBe(true);
    }
  });
});

describe('Donkey Matching Engine', () => {
  it('detects Four of a Kind and rejects non-matching sets', () => {
    const valid = [
      card(7, 'hearts'),
      card(7, 'diamonds'),
      card(7, 'clubs'),
      card(7, 'spades'),
    ];
    expect(findFourOfAKind(valid)).toHaveLength(4);

    const invalid = [
      card(7, 'hearts'),
      card(7, 'diamonds'),
      card(7, 'clubs'),
      card(8, 'spades'),
    ];
    expect(findFourOfAKind(invalid)).toBeNull();
  });

  it('detects Same Suit sets when same-suit rule is enabled', () => {
    const hearts = [
      card(2, 'hearts'),
      card(5, 'hearts'),
      card(9, 'hearts'),
      card(13, 'hearts'),
    ];
    expect(findSameSuitSet(hearts)).toHaveLength(4);
    expect(findFourOfAKind(hearts)).toBeNull();

    const mixedSuit = [
      card(2, 'hearts'),
      card(5, 'hearts'),
      card(9, 'hearts'),
      card(13, 'clubs'),
    ];
    expect(findSameSuitSet(mixedSuit)).toBeNull();
  });

  it('stops normal passing immediately once a player completes a matching set', () => {
    const base = createDonkeyGame(
      makeConfig({ seats: makeSeats(3, ['human', 'human', 'human']) }),
      deterministicRng(5)
    );
    const unlocked = confirmPassDevice(base).state;

    // Rig seat-1 with three Kings and place the fourth King on top of stockPile
    const p1Cards = [
      card(13, 'hearts'),
      card(13, 'diamonds'),
      card(13, 'clubs'),
      card(4, 'spades'),
    ];
    const fourthKing = card(13, 'spades');
    const usedIds = new Set([...p1Cards, fourthKing].map((c) => c.id));
    const pool = createStandard52Deck().filter((c) => !usedIds.has(c.id));

    const rigged: DonkeyGameState = {
      ...unlocked,
      players: [
        { ...unlocked.players[0], hand: p1Cards, hasCompletedSet: false, completedSetCards: [] },
        { ...unlocked.players[1], hand: pool.slice(0, 4), hasCompletedSet: false, completedSetCards: [] },
        { ...unlocked.players[2], hand: pool.slice(4, 8), hasCompletedSet: false, completedSetCards: [] },
      ],
      stockPile: [fourthKing, ...pool.slice(8)],
      discardPile: [],
    };

    const afterDraw = drawFromStock(rigged, 'seat-1');
    expect(afterDraw.ok).toBe(true);
    expect(afterDraw.state.subPhase).toBe('ready-for-sneak-freeze');
    expect(afterDraw.state.players[0].hasCompletedSet).toBe(true);

    // Passing must be blocked once set is complete
    const tryPass = submitCardPass(afterDraw.state, 'seat-1', card(4, 'spades').id);
    expect(tryPass.ok).toBe(false);

    // Triggering Sneak Freeze removes the 5th odd card into discardPile and starts reaction phase
    const freeze = triggerSneakFreeze(afterDraw.state, 'seat-1', 1000);
    expect(freeze.ok).toBe(true);
    expect(freeze.state.phase).toBe('SNEAK_FREEZE');
    expect(freeze.state.players[0].hand).toHaveLength(4);
    expect(freeze.state.discardPile.map((c) => c.id)).toContain('spades-4');
  });
});

describe('Donkey Passing Chains, Two-Player Exchange & Stock Recycling', () => {
  it('executes full 3-player passing chain ending with final player discarding and dealer drawing next', () => {
    let state = createDonkeyGame(
      makeConfig({
        mode: 'pass-and-play',
        seats: makeSeats(3, ['human', 'human', 'human']),
      }),
      deterministicRng(42)
    );
    state = confirmPassDevice(state).state;

    // Ensure no accidental deal-time set
    expect(state.subPhase).toBe('awaiting-draw');
    expect(state.activePlayerIndex).toBe(0);

    // Dealer draws (4 -> 5)
    state = drawFromStock(state, 'seat-1').state;
    if (state.subPhase === 'ready-for-sneak-freeze') return;
    expect(state.players[0].hand).toHaveLength(5);

    // Seat 1 passes to Seat 2
    state = submitCardPass(state, 'seat-1', state.players[0].hand[0].id).state;
    expect(state.players[0].hand).toHaveLength(4);
    expect(state.players[1].hand).toHaveLength(5);
    expect(state.activePlayerIndex).toBe(1);
    expect(state.awaitingPassConfirmation).toBe(true);

    state = confirmPassDevice(state).state;
    if (state.subPhase === 'ready-for-sneak-freeze') return;

    // Seat 2 passes to Seat 3
    state = submitCardPass(state, 'seat-2', state.players[1].hand[0].id).state;
    expect(state.players[1].hand).toHaveLength(4);
    expect(state.players[2].hand).toHaveLength(5);
    expect(state.activePlayerIndex).toBe(2);

    state = confirmPassDevice(state).state;
    if (state.subPhase === 'ready-for-sneak-freeze') return;

    // Final Seat 3 discards into discardPile -> returns to Dealer Seat 1 awaiting-draw
    state = submitCardPass(state, 'seat-3', state.players[2].hand[0].id).state;
    expect(state.players[2].hand).toHaveLength(4);
    expect(state.discardPile).toHaveLength(1);
    expect(state.activePlayerIndex).toBe(0);
    expect(state.subPhase).toBe('awaiting-draw');
    expect(state.cycleCount).toBe(2);

    const conservation = verifyCardConservation(
      state.players.map((p) => p.hand),
      state.stockPile,
      state.discardPile
    );
    expect(conservation.valid).toBe(true);
  });

  it('executes dedicated 2-player exchange (draw -> pass -> return -> discard -> switch active)', () => {
    let state = createDonkeyGame(
      makeConfig({
        mode: 'pass-and-play',
        seats: makeSeats(2, ['human', 'human']),
      }),
      deterministicRng(77)
    );
    state = confirmPassDevice(state).state;

    // Make sure neither player starts with 4 of a kind
    const cleanDeck = createStandard52Deck();
    state = {
      ...state,
      subPhase: 'awaiting-draw',
      players: [
        { ...state.players[0], hand: cleanDeck.slice(0, 4), hasCompletedSet: false },
        { ...state.players[1], hand: cleanDeck.slice(13, 17), hasCompletedSet: false },
      ],
      stockPile: cleanDeck.slice(26),
      discardPile: [],
    };

    // Step 1: Player 1 draws from stock
    state = drawFromStock(state, 'seat-1').state;
    expect(state.twoPlayerStep).toBe('initiator-pass');
    expect(state.players[0].hand).toHaveLength(5);

    // Step 2: Player 1 passes 1 card to Player 2
    state = submitCardPass(state, 'seat-1', state.players[0].hand[0].id).state;
    expect(state.twoPlayerStep).toBe('opponent-return');
    expect(state.activePlayerIndex).toBe(1);
    expect(state.players[0].hand).toHaveLength(4);
    expect(state.players[1].hand).toHaveLength(5);
    state = confirmPassDevice(state).state;

    // Step 3: Player 2 passes 1 card back to Player 1
    state = submitCardPass(state, 'seat-2', state.players[1].hand[0].id).state;
    expect(state.twoPlayerStep).toBe('initiator-discard');
    expect(state.subPhase).toBe('awaiting-discard');
    expect(state.activePlayerIndex).toBe(0);
    expect(state.players[1].hand).toHaveLength(4);
    expect(state.players[0].hand).toHaveLength(5);
    state = confirmPassDevice(state).state;

    // Step 4 & 5: Player 1 discards 1 card, and Player 2 becomes active initiator!
    state = submitCardPass(state, 'seat-1', state.players[0].hand[0].id).state;
    expect(state.players[0].hand).toHaveLength(4);
    expect(state.players[1].hand).toHaveLength(4);
    expect(state.discardPile).toHaveLength(1);
    expect(state.activePlayerIndex).toBe(1);
    expect(state.twoPlayerInitiatorIndex).toBe(1);
    expect(state.twoPlayerStep).toBe('initiator-draw');
    expect(state.subPhase).toBe('awaiting-draw');
  });

  it('recycles discard pile back into stock when stock runs empty', () => {
    const base = createDonkeyGame(
      makeConfig({ seats: makeSeats(3, ['human', 'bot', 'bot']) }),
      deterministicRng(19)
    );
    // Move all stock cards into discardPile
    const recycledSetup: DonkeyGameState = {
      ...base,
      subPhase: 'awaiting-draw',
      stockPile: [],
      discardPile: [...base.stockPile],
      players: base.players.map((p) => ({ ...p, hasCompletedSet: false })),
    };

    const res = drawFromStock(recycledSetup, 'seat-1', deterministicRng(19));
    expect(res.ok).toBe(true);
    expect(res.state.discardPile).toHaveLength(0);
    expect(res.state.stockPile).toHaveLength(39);
    expect(res.state.players[0].hand).toHaveLength(5);
  });
});

describe('Donkey Sneak Freeze Reactions, Timeout & D-O-N-K-E-Y Elimination', () => {
  it('awards letter to the last player to react in 3-4 player mode and resolves timeouts', () => {
    const base = createDonkeyGame(
      makeConfig({ seats: makeSeats(3, ['human', 'human', 'human']) }),
      deterministicRng(11)
    );
    const ready = confirmPassDevice(base).state;

    // Force seat-1 to hold 4 Aces and trigger Sneak Freeze at t=1000ms
    const forcedSet = [
      card(1, 'hearts'),
      card(1, 'diamonds'),
      card(1, 'clubs'),
      card(1, 'spades'),
    ];
    const rigged: DonkeyGameState = {
      ...ready,
      players: [
        { ...ready.players[0], hand: forcedSet, hasCompletedSet: true, completedSetCards: forcedSet },
        ready.players[1],
        ready.players[2],
      ],
    };

    const freeze = triggerSneakFreeze(rigged, 'seat-1', 1000).state;
    expect(freeze.phase).toBe('SNEAK_FREEZE');

    // Seat 3 reacts faster (1400ms), Seat 2 reacts slower (2100ms) -> Seat 2 loses!
    const r1 = reactToSneakFreeze(freeze, 'seat-3', 1400).state;
    expect(r1.phase).toBe('SNEAK_FREEZE');
    const r2 = reactToSneakFreeze(r1, 'seat-2', 2100).state;
    expect(r2.phase).toBe('ROUND_OVER');
    expect(r2.lastRoundSummary?.loserId).toBe('seat-2');
    expect(r2.lastRoundSummary?.awardedLetter).toBe('D');
    expect(r2.players[1].letters).toEqual(['D']);

    // Test timeout path: if only seat-2 reacts and timeout triggers, seat-3 receives letter
    const freeze2 = triggerSneakFreeze(rigged, 'seat-1', 5000).state;
    const onlySeat2 = reactToSneakFreeze(freeze2, 'seat-2', 5500).state;
    const timedOut = resolveReactionTimeout(onlySeat2).state;
    expect(timedOut.phase).toBe('ROUND_OVER');
    expect(timedOut.lastRoundSummary?.loserId).toBe('seat-3');
    expect(timedOut.players[2].letters).toEqual(['D']);
  });

  it('handles 2-player Sneak Freeze challenge (defender avoids letter if reacting in time, loses on timeout)', () => {
    const base = createDonkeyGame(
      makeConfig({ seats: makeSeats(2, ['human', 'human']) }),
      deterministicRng(33)
    );
    const ready = confirmPassDevice(base).state;
    const forcedSet = [
      card(9, 'hearts'),
      card(9, 'diamonds'),
      card(9, 'clubs'),
      card(9, 'spades'),
    ];
    const rigged: DonkeyGameState = {
      ...ready,
      players: [
        { ...ready.players[0], hand: forcedSet, hasCompletedSet: true, completedSetCards: forcedSet },
        ready.players[1],
      ],
    };

    // Defender reacts within window -> saved!
    const freezeInTime = triggerSneakFreeze(rigged, 'seat-1', 1000).state;
    const defended = reactToSneakFreeze(freezeInTime, 'seat-2', 2000).state;
    expect(defended.phase).toBe('ROUND_OVER');
    expect(defended.lastRoundSummary?.twoPlayerSaved).toBe(true);
    expect(defended.lastRoundSummary?.loserId).toBeNull();
    expect(defended.players[1].letters).toEqual([]);

    // Defender fails to react before timeout -> loses and gets D!
    const freezeMissed = triggerSneakFreeze(rigged, 'seat-1', 1000).state;
    const missed = resolveReactionTimeout(freezeMissed).state;
    expect(missed.phase).toBe('ROUND_OVER');
    expect(missed.lastRoundSummary?.twoPlayerSaved).toBe(false);
    expect(missed.lastRoundSummary?.loserId).toBe('seat-2');
    expect(missed.players[1].letters).toEqual(['D']);
  });

  it('eliminates the first player to spell D-O-N-K-E-Y and declares the winner without awarding extra letters', () => {
    const base = createDonkeyGame(
      makeConfig({ seats: makeSeats(3, ['human', 'human', 'human']) }),
      deterministicRng(9)
    );
    const ready = confirmPassDevice(base).state;
    const forcedSet = [
      card(5, 'hearts'),
      card(5, 'diamonds'),
      card(5, 'clubs'),
      card(5, 'spades'),
    ];

    const rigged: DonkeyGameState = {
      ...ready,
      players: [
        { ...ready.players[0], hand: forcedSet, hasCompletedSet: true, completedSetCards: forcedSet },
        { ...ready.players[1], letters: ['D', 'O', 'N', 'K', 'E'] },
        { ...ready.players[2], letters: ['D'] },
      ],
    };

    const freeze = triggerSneakFreeze(rigged, 'seat-1', 1000).state;
    const r1 = reactToSneakFreeze(freeze, 'seat-3', 1300).state;
    const final = reactToSneakFreeze(r1, 'seat-2', 2400).state;

    expect(final.phase).toBe('GAME_OVER');
    expect(final.donkeyLoserId).toBe('seat-2');
    expect(final.players[1].letters).toEqual(DONKEY_SEQUENCE);
    expect(final.winnerIds).toEqual(['seat-1']);
    expect(final.standings[0].isWinner).toBe(true);
    expect(final.standings.find((s) => s.playerId === 'seat-2')?.isDonkey).toBe(true);

    // Subsequent round start must be blocked once game is over
    expect(startNextRound(final).ok).toBe(false);
  });
});

describe('Donkey Bot Strategy, Difficulty Scaling & Pass-and-Play Privacy', () => {
  it('hides private hands and future stock from BotObservation and PublicView', () => {
    const state = createDonkeyGame(
      makeConfig({
        mode: 'pass-and-play',
        seats: makeSeats(3, ['human', 'human', 'bot']),
      }),
      deterministicRng(55)
    );

    const lockedView = getPublicDonkeyView(state);
    expect(lockedView.awaitingPassConfirmation).toBe(true);
    expect(lockedView.players.every((p) => p.visibleHand === null)).toBe(true);

    const unlockedView = getPublicDonkeyView(confirmPassDevice(state).state);
    expect(unlockedView.players[0].visibleHand).toHaveLength(4);
    expect(unlockedView.players[1].visibleHand).toBeNull();
    expect(unlockedView.players[2].visibleHand).toBeNull();

    const obs = createBotDonkeyObservation(state, 'seat-3');
    expect(obs.ownHand).toHaveLength(4);
    expect('stockPile' in obs).toBe(false);
    expect(obs.publicPlayers.every((p) => !('hand' in p))).toBe(true);
  });

  it('scales bot strategy: Normal/Hard preserve 3-of-a-kind and Hard avoids buried discard ranks', () => {
    const state = createDonkeyGame(
      makeConfig({ seats: makeSeats(3, ['human', 'bot', 'bot']) }),
      deterministicRng(61)
    );

    // Hand has 3 Kings + 2 Hearts + 9 Clubs; 1 of the remaining 9s is buried in discardPile
    const botHand = [
      card(13, 'hearts'),
      card(13, 'diamonds'),
      card(13, 'clubs'),
      card(2, 'hearts'),
      card(9, 'clubs'),
    ];
    const rigged: DonkeyGameState = {
      ...state,
      subPhase: 'awaiting-pass',
      activePlayerIndex: 1,
      discardPile: [card(9, 'spades'), card(9, 'diamonds')],
      players: state.players.map((p, idx) =>
        idx === 1 ? { ...p, hand: botHand } : p
      ),
    };

    const obs = createBotDonkeyObservation(rigged, 'seat-2');
    const normalPick = chooseDonkeyBotCardToPass(obs, 'normal', deterministicRng(1));
    const hardPick = chooseDonkeyBotCardToPass(obs, 'hard', deterministicRng(1));

    expect(['hearts-2', 'clubs-9']).toContain(normalPick);
    expect(['hearts-2', 'clubs-9']).toContain(hardPick);
    // Hard bot should recognize two 9s are buried in discardPile and pass clubs-9 over hearts-2
    expect(hardPick).toBe('clubs-9');
  });

  it('differentiates Easy, Normal, and Hard bot reaction delays', () => {
    const easy = planBotReaction('b1', 'easy', false, 5000, () => 0.5);
    const normal = planBotReaction('b2', 'normal', false, 5000, () => 0.5);
    const hard = planBotReaction('b3', 'hard', false, 5000, () => 0.5);

    expect(hard.delayMs).toBeLessThan(normal.delayMs);
    expect(normal.delayMs).toBeLessThan(easy.delayMs);
  });

  it('runs automated bot exchanges cleanly without breaking card conservation', () => {
    const rng = deterministicRng(888);
    let state = createDonkeyGame(
      makeConfig({
        mode: 'mixed',
        seats: [
          { id: 'h1', name: 'Host', type: 'human', difficulty: 'normal' },
          { id: 'b2', name: 'Easy Bot', type: 'bot', difficulty: 'easy' },
          { id: 'b3', name: 'Hard Bot', type: 'bot', difficulty: 'hard' },
        ],
      }),
      rng
    );

    let steps = 0;
    while (state.phase === 'PASSING' && steps < 40) {
      steps += 1;
      const active = state.players[state.activePlayerIndex];
      if (active.type === 'human') {
        if (state.subPhase === 'ready-for-sneak-freeze') {
          state = triggerSneakFreeze(state, active.id, 1000 + steps * 50, rng).state;
        } else if (state.subPhase === 'awaiting-draw') {
          state = drawFromStock(state, active.id, rng).state;
        } else {
          state = submitCardPass(state, active.id, active.hand[0].id).state;
        }
      } else {
        const res = executeBotStep(state, rng, 1000 + steps * 50);
        expect(res.ok).toBe(true);
        state = res.state;
      }

      const conservation = verifyCardConservation(
        state.players.map((p) => p.hand),
        state.stockPile,
        state.discardPile
      );
      expect(conservation.valid).toBe(true);
    }

    expect(['PASSING', 'SNEAK_FREEZE']).toContain(state.phase);
  });
});
