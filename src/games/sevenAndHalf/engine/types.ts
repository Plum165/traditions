import type {
  BotDifficulty,
  MultiplayerGameMode,
  PlayDirection,
  PlayerSeatConfig,
} from '../../../types/multiplayer';
import type { CardRank, StandardCard, StandardSuit } from '../../../types/playingCard';

export type SevenAndHalfRank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 11 | 12 | 13;

export type SevenAndHalfSuit = StandardSuit;

export interface SevenAndHalfCard extends StandardCard {
  rank: SevenAndHalfRank;
  baseValue: number;
}

export type SevenAndHalfPlayerStatus =
  | 'waiting'
  | 'active'
  | 'stood'
  | 'bust'
  | 'perfect'
  | 'sat-out';

export type SevenAndHalfSessionMode = 'chips' | 'casual';

export type SevenAndHalfStakeMode = 'variable' | 'fixed';

export type WildCardOption = 'diamonds-13' | 'hearts-7' | 'spades-1';

export interface WildCardRuleConfig {
  enabled: boolean;
  cardKey: WildCardOption;
  allowedValues: number[];
}

export interface NaturalSevenAndHalfConfig {
  enabled: boolean;
  beatsRegularSevenAndHalf: boolean;
  doublePayout: boolean;
  autoTakeoverBank: boolean;
}

export interface PairOfSevensConfig {
  enabled: boolean;
  doublePayout: boolean;
}

export interface SevenAndHalfRulesConfig {
  sessionMode: SevenAndHalfSessionMode;
  dealerWinsTies: boolean;
  dealerChangesOnSevenAndHalf: boolean;
  naturalSevenAndHalf: NaturalSevenAndHalfConfig;
  wildCard: WildCardRuleConfig;
  pairOfSevens: PairOfSevensConfig;
  playerStartingBalance: number;
  dealerStartingBankroll: number;
  minStake: number;
  maxStake: number;
  stakeMode: SevenAndHalfStakeMode;
  roundLimit: number | null;
  allowOptionalCut: boolean;
  botThinkingDelayMs: number;
  soundEnabled: boolean;
}

export interface SevenAndHalfSetupConfig {
  mode: MultiplayerGameMode;
  direction: PlayDirection;
  seats: PlayerSeatConfig[];
  initialDealerChoice: 'random' | number;
  rules: SevenAndHalfRulesConfig;
}

export interface HandEvaluation {
  total: number;
  isBust: boolean;
  isSevenAndHalf: boolean;
  isNaturalSevenAndHalf: boolean;
  isPairOfSevens: boolean;
  wildCardUsed: boolean;
  wildAssignedValue: number | null;
}

export interface SevenAndHalfPlayerState {
  id: string;
  name: string;
  type: 'human' | 'bot';
  difficulty: BotDifficulty;
  balance: number;
  cards: SevenAndHalfCard[];
  initialCardRevealed: boolean;
  total: number;
  evaluation: HandEvaluation;
  status: SevenAndHalfPlayerStatus;
  isDealer: boolean;
  stake: number;
  stakePlaced: boolean;
  handsWon: number;
  handsLost: number;
  handsPushed: number;
  bustCount: number;
  exactSevenAndHalfCount: number;
  biggestWinAmount: number;
  biggestWinningTotal: number;
  roundsAsDealer: number;
}

export interface PublicPlayerView {
  id: string;
  name: string;
  type: 'human' | 'bot';
  difficulty: BotDifficulty;
  balance: number;
  /** Initial hidden card is null unless revealed or currently viewed by its owner */
  cards: (SevenAndHalfCard | null)[];
  initialCardRevealed: boolean;
  visibleTotal: number | null;
  exposedTotal: number;
  cardCount: number;
  status: SevenAndHalfPlayerStatus;
  isDealer: boolean;
  stake: number;
  stakePlaced: boolean;
  handsWon: number;
  handsLost: number;
  handsPushed: number;
  bustCount: number;
  exactSevenAndHalfCount: number;
}

export interface ChipTransaction {
  id: string;
  roundNumber: number;
  description: string;
  playerId: string;
  playerName: string;
  amountDelta: number;
  dealerBankrollDelta: number;
}

export type RoundOutcomeKind =
  | 'player-win'
  | 'dealer-win'
  | 'bust'
  | 'push'
  | 'sat-out';

export interface RoundPlayerOutcome {
  playerId: string;
  playerName: string;
  isDealer: boolean;
  cards: SevenAndHalfCard[];
  finalTotal: number;
  evaluation: HandEvaluation;
  stake: number;
  outcome: RoundOutcomeKind;
  chipChange: number;
  reason: string;
}

export interface RoundSummary {
  roundNumber: number;
  dealerId: string;
  dealerName: string;
  dealerCards: SevenAndHalfCard[];
  dealerTotal: number;
  dealerBusted: boolean;
  dealerReachedSevenAndHalf: boolean;
  nextDealerId: string;
  nextDealerName: string;
  dealerChanged: boolean;
  outcomes: RoundPlayerOutcome[];
  transactions: ChipTransaction[];
}

export type SevenAndHalfPhase =
  | 'BETTING'
  | 'CUT_DECK'
  | 'PLAYER_TURNS'
  | 'DEALER_TURN'
  | 'ROUND_OVER'
  | 'SESSION_OVER';

export interface BotPlayerObservation {
  playerId: string;
  name: string;
  isDealer: boolean;
  visibleCards: SevenAndHalfCard[];
  exposedTotal: number;
  cardCount: number;
  hasHiddenInitialCard: boolean;
  status: SevenAndHalfPlayerStatus;
  stake: number;
}

export interface BotObservation {
  role: 'player' | 'dealer';
  ownPlayerId: string;
  ownCards: SevenAndHalfCard[];
  ownTotal: number;
  ownEvaluation: HandEvaluation;
  visibleCards: SevenAndHalfCard[];
  remainingCardCount: number;
  unknownHiddenInitialCardCount: number;
  players: BotPlayerObservation[];
  currentRound: number;
  dealerBankroll: number;
  rules: SevenAndHalfRulesConfig;
}

export type BotAction = { type: 'HIT' } | { type: 'STAND' };

export interface SevenAndHalfStanding {
  rank: number;
  playerId: string;
  name: string;
  type: 'human' | 'bot';
  difficulty: BotDifficulty;
  balance: number;
  handsWon: number;
  exactSevenAndHalfCount: number;
  bustCount: number;
  isWinner: boolean;
}

export interface SevenAndHalfGameState {
  mode: MultiplayerGameMode;
  direction: PlayDirection;
  rules: SevenAndHalfRulesConfig;
  phase: SevenAndHalfPhase;
  roundNumber: number;
  deck: SevenAndHalfCard[];
  cutPosition: number | null;
  players: SevenAndHalfPlayerState[];
  dealerIndex: number;
  turnOrderIndices: number[];
  turnCursor: number;
  dealerBankroll: number;
  dealerWinsCount: number;
  playerWinsCount: number;
  totalBustsCount: number;
  biggestWinningHand: {
    playerName: string;
    total: number;
    roundNumber: number;
    cards: SevenAndHalfCard[];
  } | null;
  dealerHistory: { roundNumber: number; playerId: string; playerName: string }[];
  awaitingPassConfirmation: boolean;
  pendingTurnAdvance: boolean;
  previousHumanId: string | null;
  seenPrivateInRoundIds: string[];
  transactions: ChipTransaction[];
  lastRoundSummary: RoundSummary | null;
  lastActionSummary: string;
  sessionEndReason: string | null;
  standings: SevenAndHalfStanding[];
}

export interface SevenAndHalfPublicView {
  mode: MultiplayerGameMode;
  direction: PlayDirection;
  rules: SevenAndHalfRulesConfig;
  phase: SevenAndHalfPhase;
  roundNumber: number;
  remainingDeckCount: number;
  players: PublicPlayerView[];
  dealerIndex: number;
  dealer: PublicPlayerView;
  activePlayerIndex: number;
  activePlayer: PublicPlayerView;
  dealerBankroll: number;
  dealerWinsCount: number;
  playerWinsCount: number;
  totalBustsCount: number;
  biggestWinningHand: SevenAndHalfGameState['biggestWinningHand'];
  dealerHistory: SevenAndHalfGameState['dealerHistory'];
  awaitingPassConfirmation: boolean;
  pendingTurnAdvance: boolean;
  previousPlayerName: string | null;
  visiblePrivatePlayerId: string | null;
  transactions: ChipTransaction[];
  lastRoundSummary: RoundSummary | null;
  lastActionSummary: string;
  sessionEndReason: string | null;
  standings: SevenAndHalfStanding[];
}

export interface SevenAndHalfMoveResult {
  ok: boolean;
  error?: string;
  state: SevenAndHalfGameState;
}

export function isSevenAndHalfRank(rank: CardRank): rank is SevenAndHalfRank {
  return rank !== 8 && rank !== 9 && rank !== 10;
}
