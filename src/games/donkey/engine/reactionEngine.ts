import type { BotDifficulty } from '../../../types/multiplayer';
import type {
  DonkeyPlayerState,
  PlannedBotReaction,
  ReactionRecord,
  SneakFreezeState,
} from './types';

export function planBotReaction(
  playerId: string,
  difficulty: BotDifficulty,
  isTwoPlayerMode: boolean,
  windowMs: number,
  rng: () => number = Math.random
): PlannedBotReaction {
  if (isTwoPlayerMode) {
    if (difficulty === 'easy') {
      const miss = rng() < 0.4;
      const delay = Math.round(1050 + rng() * 1150);
      return {
        playerId,
        willReact: !miss && delay <= windowMs,
        delayMs: delay,
      };
    }
    if (difficulty === 'normal') {
      const miss = rng() < 0.22;
      const delay = Math.round(550 + rng() * 850);
      return {
        playerId,
        willReact: !miss && delay <= windowMs,
        delayMs: delay,
      };
    }
    const miss = rng() < 0.1;
    const delay = Math.round(220 + rng() * 480);
    return {
      playerId,
      willReact: !miss && delay <= windowMs,
      delayMs: delay,
    };
  }

  // 3-4 player mode
  if (difficulty === 'easy') {
    const miss = rng() < 0.15;
    const delay = Math.round(900 + rng() * 900);
    return {
      playerId,
      willReact: !miss && delay <= windowMs,
      delayMs: delay,
    };
  }
  if (difficulty === 'normal') {
    const miss = rng() < 0.05;
    const delay = Math.round(450 + rng() * 550);
    return {
      playerId,
      willReact: !miss && delay <= windowMs,
      delayMs: delay,
    };
  }
  const delay = Math.round(180 + rng() * 370);
  return {
    playerId,
    willReact: delay <= windowMs,
    delayMs: delay,
  };
}

export function createSneakFreezeState(
  players: readonly DonkeyPlayerState[],
  initiatorIndex: number,
  startedAtMs: number,
  windowMs: number,
  rng: () => number = Math.random
): SneakFreezeState {
  const initiator = players[initiatorIndex];
  const isTwoPlayerMode = players.length === 2;

  const initialReaction: ReactionRecord = {
    playerId: initiator.id,
    playerName: initiator.name,
    reactedAtMs: startedAtMs,
    offsetMs: 0,
    timedOut: false,
    isInitiator: true,
  };

  const plannedBotReactions: PlannedBotReaction[] = players
    .filter((p) => p.id !== initiator.id && p.type === 'bot')
    .map((bot) =>
      planBotReaction(bot.id, bot.difficulty, isTwoPlayerMode, windowMs, rng)
    );

  return {
    initiatorId: initiator.id,
    initiatorName: initiator.name,
    startedAtMs,
    windowMs,
    reactions: [initialReaction],
    plannedBotReactions,
  };
}

export function recordPlayerReaction(
  sneakFreeze: SneakFreezeState,
  player: DonkeyPlayerState,
  timestampMs: number
): { nextSneakFreeze: SneakFreezeState; alreadyReacted: boolean } {
  if (sneakFreeze.reactions.some((r) => r.playerId === player.id)) {
    return { nextSneakFreeze: sneakFreeze, alreadyReacted: true };
  }

  const rawOffset = Math.max(1, Math.round(timestampMs - sneakFreeze.startedAtMs));
  const timedOut = rawOffset > sneakFreeze.windowMs;
  const clampedOffset = timedOut ? sneakFreeze.windowMs : rawOffset;

  const record: ReactionRecord = {
    playerId: player.id,
    playerName: player.name,
    reactedAtMs: sneakFreeze.startedAtMs + clampedOffset,
    offsetMs: clampedOffset,
    timedOut,
    isInitiator: false,
  };

  return {
    alreadyReacted: false,
    nextSneakFreeze: {
      ...sneakFreeze,
      reactions: [...sneakFreeze.reactions, record],
    },
  };
}

export function finalizeReactionOrder(
  players: readonly DonkeyPlayerState[],
  sneakFreeze: SneakFreezeState
): {
  reactionOrder: ReactionRecord[];
  loserId: string | null;
  loserName: string | null;
  twoPlayerSaved: boolean;
} {
  const inTime = sneakFreeze.reactions
    .filter((r) => !r.timedOut)
    .sort((a, b) => a.offsetMs - b.offsetMs);

  const timedOutRecords = sneakFreeze.reactions.filter((r) => r.timedOut);
  const missingPlayers = players.filter(
    (p) => !sneakFreeze.reactions.some((r) => r.playerId === p.id)
  );

  const missingRecords: ReactionRecord[] = missingPlayers.map((p) => ({
    playerId: p.id,
    playerName: p.name,
    reactedAtMs: sneakFreeze.startedAtMs + sneakFreeze.windowMs,
    offsetMs: sneakFreeze.windowMs,
    timedOut: true,
    isInitiator: false,
  }));

  const reactionOrder = [...inTime, ...timedOutRecords, ...missingRecords];

  if (players.length === 2) {
    const defender = reactionOrder.find((r) => !r.isInitiator) ?? null;
    if (!defender || defender.timedOut) {
      return {
        reactionOrder,
        loserId: defender?.playerId ?? null,
        loserName: defender?.playerName ?? null,
        twoPlayerSaved: false,
      };
    }
    return {
      reactionOrder,
      loserId: null,
      loserName: null,
      twoPlayerSaved: true,
    };
  }

  // 3-4 player mode: last player in reactionOrder loses the round
  const lastReactor = reactionOrder[reactionOrder.length - 1];
  return {
    reactionOrder,
    loserId: lastReactor.playerId,
    loserName: lastReactor.playerName,
    twoPlayerSaved: false,
  };
}
