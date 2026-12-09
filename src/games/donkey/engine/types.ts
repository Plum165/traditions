import type {
  BotDifficulty,
  MultiplayerGameMode,
  PlayDirection,
  PlayerSeatConfig,
} from '../../../types/multiplayer';
import type { CardRank, StandardCard, StandardSuit } from '../../../types/playingCard';

export type DonkeyLetter = 'D' | 'O' | 'N' | 'K' | 'E' | 'Y';

export type DonkeyMatchingRule = 'four-of-a-kind' | 'same-suit';

export type DonkeyPhase =
  | 'PASSING'
  | 'SNEAK_FREEZE'
  | 'ROUND_OVER'
  | 'GAME_OVER';

export type DonkeySubPhase =
  | 'awaiting-draw'
  | 'awaiting-pass'
  | 'awaiting-discard'
  | 'ready-for-sneak-freeze';

export interface DonkeyRulesConfig {
  matchingRule: DonkeyMatchingRule;
  reactionWindowMs: number;
  botThinkingDelayMs: number;
  animationSpeedMs: number;
  soundEnabled: boolean;
}

export interface DonkeySetupConfig {
  mode: MultiplayerGameMode;
  direction: PlayDirection;
  seats: PlayerSeatConfig[];
  rules: DonkeyRulesConfig;
}

export interface DonkeyPlayerState {
  id: string;
  name: string;
  type: 'human' | 'bot';
  difficulty: BotDifficulty;
  hand: StandardCard[];
  letters: DonkeyLetter[];
  hasCompletedSet: boolean;
  completedSetCards: StandardCard[];
  setsCompletedCount: number;
  roundsLostCount: number;
  justReceivedCardId: string | null;
}

export interface PublicDonkeyPlayerView {
  id: string;
  name: string;
  type: 'human' | 'bot';
  difficulty: BotDifficulty;
  /** Non-null only for the currently authorized human viewer (or at ROUND_OVER/GAME_OVER) */
  visibleHand: StandardCard[] | null;
  handCount: number;
  letters: DonkeyLetter[];
  hasCompletedSet: boolean;
  completedSetCards: StandardCard[] | null;
  setsCompletedCount: number;
  roundsLostCount: number;
  justReceivedCardId: string | null;
  hasReacted: boolean;
  reactionOffsetMs: number | null;
  timedOutReaction: boolean;
}

export interface ReactionRecord {
  playerId: string;
  playerName: string;
  reactedAtMs: number;
  offsetMs: number;
  timedOut: boolean;
  isInitiator: boolean;
}

export interface PlannedBotReaction {
  playerId: string;
  willReact: boolean;
  delayMs: number;
}

export interface SneakFreezeState {
  initiatorId: string;
  initiatorName: string;
  startedAtMs: number;
  windowMs: number;
  reactions: ReactionRecord[];
  plannedBotReactions: PlannedBotReaction[];
}

export interface ObservedCardMemory {
  roundNumber: number;
  actorId: string;
  recipientId: string | null;
  card: StandardCard;
  kind: 'passed' | 'received' | 'discarded';
}

export interface DonkeyRoundSummary {
  roundNumber: number;
  initiatorId: string;
  initiatorName: string;
  completedSetCards: StandardCard[];
  reactionOrder: ReactionRecord[];
  loserId: string | null;
  loserName: string | null;
  awardedLetter: DonkeyLetter | null;
  twoPlayerSaved: boolean;
  reason: string;
}

export interface DonkeyStanding {
  rank: number;
  playerId: string;
  name: string;
  type: 'human' | 'bot';
  difficulty: BotDifficulty;
  letters: DonkeyLetter[];
  isDonkey: boolean;
  isWinner: boolean;
  roundsLostCount: number;
  setsCompletedCount: number;
}

export interface BotDonkeyObservation {
  ownPlayerId: string;
  ownHand: StandardCard[];
  matchingRule: DonkeyMatchingRule;
  playerCount: number;
  isTwoPlayerMode: boolean;
  direction: PlayDirection;
  subPhase: DonkeySubPhase;
  justReceivedCardId: string | null;
  stockCount: number;
  discardPile: StandardCard[];
  publicPlayers: {
    id: string;
    name: string;
    handCount: number;
    letters: DonkeyLetter[];
    isDealer: boolean;
  }[];
  /** Only events this specific bot observed publicly or directly participated in */
  observedMemories: ObservedCardMemory[];
}

export interface DonkeyGameState {
  mode: MultiplayerGameMode;
  direction: PlayDirection;
  rules: DonkeyRulesConfig;
  phase: DonkeyPhase;
  subPhase: DonkeySubPhase;
  roundNumber: number;
  cycleCount: number;
  stockPile: StandardCard[];
  discardPile: StandardCard[];
  players: DonkeyPlayerState[];
  dealerIndex: number;
  /** Standard 3-4 player chain indices in passing order starting at dealerIndex */
  passingChainIndices: number[];
  chainCursor: number;
  /** Dedicated 2-player exchange tracking */
  twoPlayerInitiatorIndex: number;
  twoPlayerStep: 'initiator-draw' | 'initiator-pass' | 'opponent-return' | 'initiator-discard';
  activePlayerIndex: number;
  sneakFreeze: SneakFreezeState | null;
  awaitingPassConfirmation: boolean;
  previousHumanId: string | null;
  botMemories: Record<string, ObservedCardMemory[]>;
  lastActionSummary: string;
  lastRoundSummary: DonkeyRoundSummary | null;
  roundHistory: DonkeyRoundSummary[];
  donkeyLoserId: string | null;
  winnerIds: string[];
  standings: DonkeyStanding[];
}

export interface PublicDonkeyView {
  mode: MultiplayerGameMode;
  direction: PlayDirection;
  rules: DonkeyRulesConfig;
  phase: DonkeyPhase;
  subPhase: DonkeySubPhase;
  roundNumber: number;
  cycleCount: number;
  stockCount: number;
  discardCount: number;
  topDiscardCard: StandardCard | null;
  players: PublicDonkeyPlayerView[];
  dealerIndex: number;
  activePlayerIndex: number;
  activePlayer: PublicDonkeyPlayerView;
  isTwoPlayerMode: boolean;
  twoPlayerStep: DonkeyGameState['twoPlayerStep'];
  sneakFreeze: {
    initiatorId: string;
    initiatorName: string;
    startedAtMs: number;
    windowMs: number;
    reactions: ReactionRecord[];
  } | null;
  awaitingPassConfirmation: boolean;
  previousHumanName: string | null;
  lastActionSummary: string;
  lastRoundSummary: DonkeyRoundSummary | null;
  roundHistory: DonkeyRoundSummary[];
  donkeyLoserId: string | null;
  winnerIds: string[];
  standings: DonkeyStanding[];
}

export interface DonkeyMoveResult {
  ok: boolean;
  error?: string;
  state: DonkeyGameState;
}

export type CardTargetKey = CardRank | StandardSuit;
