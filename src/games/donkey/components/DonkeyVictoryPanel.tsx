import {
  SharedVictoryPanel,
  type VictoryStandingRow,
} from '../../../components/games/SharedVictoryPanel';
import { BOT_DIFFICULTY_LABELS } from '../../../types/multiplayer';
import type { PublicDonkeyView } from '../engine/types';

interface DonkeyVictoryPanelProps {
  view: PublicDonkeyView;
  onPlayAgain: () => void;
  onNewGame: () => void;
}

export function DonkeyVictoryPanel({
  view,
  onPlayAgain,
  onNewGame,
}: DonkeyVictoryPanelProps) {
  const winners = view.standings.filter((s) => s.isWinner);
  const donkeyLoser = view.standings.find((s) => s.isDonkey);
  const isTie = winners.length > 1;

  const winnerSummaryText = isTie
    ? `Survivors Win: ${winners.map((w) => w.name).join(' & ')}`
    : `${winners[0]?.name ?? 'Survivor'} Wins Donkey!`;

  const subtitle = donkeyLoser
    ? `${donkeyLoser.name} completed all six letters (D-O-N-K-E-Y) after ${view.roundNumber} ${
        view.roundNumber === 1 ? 'round' : 'rounds'
      } and became the Donkey.`
    : `Match completed after ${view.roundNumber} rounds.`;

  const standings: VictoryStandingRow[] = view.standings.map((entry) => {
    const lettersLabel =
      entry.letters.length > 0 ? entry.letters.join('-') : 'None';
    return {
      rank: entry.rank,
      playerId: entry.playerId,
      name: entry.name,
      type: entry.type,
      difficultyLabel:
        entry.type === 'bot' ? BOT_DIFFICULTY_LABELS[entry.difficulty] : undefined,
      metricText: entry.isDonkey
        ? `D-O-N-K-E-Y (6/6 — The Donkey) · ${entry.setsCompletedCount} sets`
        : `Letters: ${lettersLabel} (${entry.letters.length}/6) · ${entry.setsCompletedCount} sets · ${entry.roundsLostCount} losses`,
      isWinner: entry.isWinner,
    };
  });

  const historyItems = view.roundHistory.map((item) => ({
    id: `donkey-hist-r${item.roundNumber}`,
    text: item.twoPlayerSaved
      ? `Round ${item.roundNumber}: ${item.initiatorName} completed a set, opponent reacted in time (0 letters)`
      : `Round ${item.roundNumber}: ${item.initiatorName} froze first · ${item.loserName} reacted last (+${item.awardedLetter})`,
  }));

  return (
    <SharedVictoryPanel
      headingId="donkey-victory-heading"
      eyebrow={`Game Over · ${view.roundNumber} ${
        view.roundNumber === 1 ? 'Round' : 'Rounds'
      }`}
      winnerSummaryText={winnerSummaryText}
      subtitle={subtitle}
      boardOnlySubtext={
        donkeyLoser
          ? `Round ${view.roundNumber} · ${donkeyLoser.name} spelled D-O-N-K-E-Y`
          : `Round ${view.roundNumber}`
      }
      standingsTitle="Final Standings & D-O-N-K-E-Y Progress"
      standings={standings}
      isTie={isTie}
      historyTitle="View Round-by-Round Log"
      historyItems={historyItems}
      onPlayAgain={onPlayAgain}
      onNewGame={onNewGame}
    />
  );
}
