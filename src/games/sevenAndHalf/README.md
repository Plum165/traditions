# 7½ (Seven and a Half) – Engine & Gameplay Architecture

## Module Layout

- `engine/types.ts`: Domain types for the 40-card deck, player seats, public projections, zero-cheat bot observations, chip transactions, round summaries, and configurable house variations.
- `engine/deck.ts`: Generates the 40-card deck (A, 2–7, J, Q, K; all 8s, 9s, 10s removed), Fisher-Yates shuffle, deck cut, and single-card draw.
- `engine/cardValues.ts`: Evaluates Ace = 1, 2–7 = face value, J/Q/K = 0.5, plus optional Natural 7½ (`7 + ½`), Wild Card (Matta), and Pair of Sevens variants.
- `engine/bettingManager.ts`: Enforces min/max stakes and dealer bankroll coverage, handles immediate bust transfers to the dealer, settles non-bust hands independently, and logs chip transactions while keeping `dealerBankroll` separate from `player.balance`.
- `engine/dealerManager.ts`: Computes counter-clockwise (or clockwise) dealing/turn order with dealer last, and resolves banker takeover on exact 7½.
- `engine/probabilityEngine.ts`: Computes unseen-pool bust, exact 7½, and opponent hand distributions from strictly public information.
- `engine/botStrategy.ts`: Implements `Easy`, `Normal`, and `Hard` AI for both non-dealer player and dealer roles via `createBotObservation` (never reads undealt deck order or hidden opponent cards).
- `engine/gameEngine.ts`: Pure immutable state transitions (`createSevenAndHalfGame`, `placeStake`, `cutAndDealRound`, `hit`, `stand`, `continueAfterReveal`, `confirmPassDevice`, `executeBotStep`, `startNextRound`, `endSession`, `getPublicSevenAndHalfView`).
- `components/`: `SevenAndHalfSetupPanel`, `SevenAndHalfPassDeviceScreen`, `SevenAndHalfVictoryPanel`, and `SevenAndHalfTable`.

## Verification

Run `npx vitest run src/games/sevenAndHalf/engine/__tests__/sevenAndHalfEngine.test.ts` (or `npm test`) to execute the 16 engine unit tests.
