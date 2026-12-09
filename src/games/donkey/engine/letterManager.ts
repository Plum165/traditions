import { BOT_DIFFICULTY_LABELS } from '../../../types/multiplayer';
import type {
  DonkeyLetter,
  DonkeyPlayerState,
  DonkeyStanding,
} from './types';

export const DONKEY_SEQUENCE: readonly DonkeyLetter[] = [
  'D',
  'O',
  'N',
  'K',
  'E',
  'Y',
];

export function getNextDonkeyLetter(
  currentLetters: readonly DonkeyLetter[]
): DonkeyLetter | null {
  if (currentLetters.length >= DONKEY_SEQUENCE.length) {
    return null;
  }
  return DONKEY_SEQUENCE[currentLetters.length];
}

export function hasSpelledDonkey(letters: readonly DonkeyLetter[]): boolean {
  return letters.length >= DONKEY_SEQUENCE.length;
}

export function awardDonkeyLetter(player: DonkeyPlayerState): {
  updatedPlayer: DonkeyPlayerState;
  awardedLetter: DonkeyLetter | null;
  becameDonkey: boolean;
} {
  const nextLetter = getNextDonkeyLetter(player.letters);
  if (!nextLetter) {
    return {
      updatedPlayer: player,
      awardedLetter: null,
      becameDonkey: true,
    };
  }

  const nextLetters = [...player.letters, nextLetter];
  return {
    updatedPlayer: {
      ...player,
      letters: nextLetters,
      roundsLostCount: player.roundsLostCount + 1,
    },
    awardedLetter: nextLetter,
    becameDonkey: hasSpelledDonkey(nextLetters),
  };
}

export function computeDonkeyStandings(
  players: readonly DonkeyPlayerState[]
): DonkeyStanding[] {
  const sorted = [...players].sort((a, b) => {
    if (a.letters.length !== b.letters.length) {
      return a.letters.length - b.letters.length;
    }
    if (b.setsCompletedCount !== a.setsCompletedCount) {
      return b.setsCompletedCount - a.setsCompletedCount;
    }
    return a.roundsLostCount - b.roundsLostCount;
  });

  const minLetters = sorted[0]?.letters.length ?? 0;
  let rank = 1;

  return sorted.map((p, idx) => {
    if (idx > 0 && sorted[idx - 1].letters.length < p.letters.length) {
      rank = idx + 1;
    }
    const isDonkey = hasSpelledDonkey(p.letters);
    return {
      rank,
      playerId: p.id,
      name: p.name,
      type: p.type,
      difficulty: p.difficulty,
      letters: [...p.letters],
      isDonkey,
      isWinner: !isDonkey && p.letters.length === minLetters,
      roundsLostCount: p.roundsLostCount,
      setsCompletedCount: p.setsCompletedCount,
    };
  });
}

export function formatDonkeyProgressLabel(
  player: Pick<DonkeyPlayerState, 'letters' | 'type' | 'difficulty'>
): string {
  const word = player.letters.length > 0 ? player.letters.join('') : 'None';
  const role =
    player.type === 'bot'
      ? `Bot · ${BOT_DIFFICULTY_LABELS[player.difficulty]}`
      : 'Human';
  return `${role} · ${word} (${player.letters.length}/6)`;
}
