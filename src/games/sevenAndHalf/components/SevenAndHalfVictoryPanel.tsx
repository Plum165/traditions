import {
  SharedVictoryPanel,
  type VictoryStandingRow,
} from '../../../components/games/SharedVictoryPanel';
import { BOT_DIFFICULTY_LABELS } from '../../../types/multiplayer';
import { formatHalfTotal } from '../engine/cardValues';
import type { SevenAndHalfPublicView } from '../engine/types';

interface SevenAndHalfVictoryPanelProps {
  view: SevenAndHalfPublicView;
  onPlayAgain: () => void;
  onNewGame: () => void;
}

export function SevenAndHalfVictoryPanel({
  view,
  onPlayAgain,
  onNewGame,
}: SevenAndHalfVictoryPanelProps) {
  const isChips = view.rules.sessionMode === 'chips';

  // In casual mode, rank by handsWon -> exactSevenAndHalfCount
  const sortedStandings = isChips
    ? view.standings
    : [...view.standings].sort((a, b) => {
        if (b.handsWon !== a.handsWon) return b.handsWon - a.handsWon;
        return b.exactSevenAndHalfCount - a.exactSevenAndHalfCount;
      });

  const topMetric = isChips
    ? sortedStandings[0]?.balance ?? 0
    : sortedStandings[0]?.handsWon ?? 0;

  const normalizedStandings = sortedStandings.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
    isWinner: isChips
      ? entry.balance === topMetric
      : entry.handsWon === topMetric,
  }));

  const winners = normalizedStandings.filter((s) => s.isWinner);
  const isTie = winners.length > 1;

  const winnerSummaryText = isTie
    ? `Shared Victory: ${winners.map((w) => w.name).join(' & ')}`
    : `${winners[0]?.name ?? 'Winner'} Wins the 7½ Session!`;

  const subtitleParts: string[] = [
    view.sessionEndReason ?? `Completed ${view.roundNumber} rounds.`,
    `Player wins: ${view.playerWinsCount} · Dealer wins: ${view.dealerWinsCount} · Total busts: ${view.totalBustsCount}.`,
  ];
  if (view.biggestWinningHand) {
    subtitleParts.push(
      `Biggest winning hand: ${view.biggestWinningHand.playerName} (${formatHalfTotal(
        view.biggestWinningHand.total
      )} in Round ${view.biggestWinningHand.roundNumber}).`
    );
  }

  const standings: VictoryStandingRow[] = normalizedStandings.map((entry) => ({
    rank: entry.rank,
    playerId: entry.playerId,
    name: entry.name,
    type: entry.type,
    difficultyLabel:
      entry.type === 'bot' ? BOT_DIFFICULTY_LABELS[entry.difficulty] : undefined,
    metricText: isChips
      ? `${entry.balance} chips · ${entry.handsWon} wins · ${entry.exactSevenAndHalfCount}× 7½ · ${entry.bustCount} busts`
      : `${entry.handsWon} wins · ${entry.exactSevenAndHalfCount}× 7½ · ${entry.bustCount} busts`,
    isWinner: entry.isWinner,
  }));

  const historyItems = [
    ...(isChips
      ? [
          {
            id: 'dealer-bankroll-summary',
            text: `Final Dealer Bankroll Pool (tracked separately): ${view.dealerBankroll} chips`,
          },
        ]
      : []),
    ...view.dealerHistory.map((item) => ({
      id: `dealer-hist-r${item.roundNumber}`,
      text: `Round ${item.roundNumber}: ${item.playerName} held the bank as Dealer`,
    })),
  ];

  return (
    <SharedVictoryPanel
      headingId="seven-half-victory-heading"
      eyebrow={`Session Complete · ${view.roundNumber} ${
        view.roundNumber === 1 ? 'Round' : 'Rounds'
      }`}
      winnerSummaryText={winnerSummaryText}
      subtitle={subtitleParts.join(' ')}
      boardOnlySubtext={
        isChips
          ? `Round ${view.roundNumber} · Dealer Bankroll: ${view.dealerBankroll} chips`
          : `Round ${view.roundNumber} · ${view.playerWinsCount} player wins · ${view.dealerWinsCount} dealer wins`
      }
      standingsTitle={isChips ? 'Final Chip Standings' : 'Final Session Standings'}
      standings={standings}
      isTie={isTie}
      historyTitle="View Dealer History"
      historyItems={historyItems}
      onPlayAgain={onPlayAgain}
      onNewGame={onNewGame}
    />
  );
}
