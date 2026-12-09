# Donkey – Engine & Gameplay Architecture

## Module Layout

- `engine/types.ts`: Domain types for 52-card state, `DonkeyMatchingRule` (`four-of-a-kind` | `same-suit`), `DonkeyLetter`, 2-player vs 3–4 player passing chains, `SneakFreezeState`, `BotDonkeyObservation`, and `PublicDonkeyView`.
- `engine/deckManager.ts`: Standard 52-card deck generator (no Jokers), Fisher-Yates shuffle, 4-card opening deal, `drawFromStockWithRecycle` (automatically reshuffling `discardPile` into `stockPile` when exhausted), and strict 52-card conservation verification.
- `engine/matchingEngine.ts`: Detects 4-of-a-kind and 4-same-suit sets (`findMatchingSet`, `extractCompletedSetAndExtraCard`), automatically splitting out any 5th non-matching card upon Sneak Freeze.
- `engine/letterManager.ts`: `D → O → N → K → E → Y` progression, elimination detection (`hasSpelledDonkey`), and overall survival standings.
- `engine/reactionEngine.ts`: Difficulty-scaled bot reaction planning (`planBotReaction`) and reaction order resolution for both 3–4 player tables (slowest player loses) and 2-player tables (defender avoids a letter if reacting before timeout).
- `engine/botStrategy.ts`: Cheat-free `createBotDonkeyObservation` (never accesses `stockPile` or unseen opponent hands) and `Easy`, `Normal`, and `Hard` passing/discarding logic.
- `engine/gameEngine.ts`: Pure immutable transitions (`createDonkeyGame`, `confirmPassDevice`, `drawFromStock`, `submitCardPass`, `triggerSneakFreeze`, `reactToSneakFreeze`, `resolveReactionTimeout`, `executeBotStep`, `startNextRound`, `getPublicDonkeyView`).
- `components/`: `DonkeySetupPanel`, `DonkeyPassDeviceScreen`, `DonkeyVictoryPanel`, and `DonkeyTable`.

## Verification

Run `npx vitest run src/games/donkey/engine/__tests__/donkeyEngine.test.ts` (or `npm test`) to execute the 15 Donkey engine tests.
