import { SharedPassDeviceScreen } from '../../../components/games/SharedPassDeviceScreen';
import type { SevenAndHalfPublicView } from '../engine/types';

interface SevenAndHalfPassDeviceScreenProps {
  view: SevenAndHalfPublicView;
  onConfirmReady: () => void;
}

export function SevenAndHalfPassDeviceScreen({
  view,
  onConfirmReady,
}: SevenAndHalfPassDeviceScreenProps) {
  const active = view.activePlayer;
  const contextLines: string[] = [
    `Active Dealer: ${view.dealer.name}`,
    `Remaining Deck: ${view.remainingDeckCount} / 40 cards`,
  ];

  if (view.rules.sessionMode === 'chips') {
    contextLines.push(
      `Your Balance: ${active.balance} chips · Current Stake: ${
        active.isDealer ? 'Banker' : `${active.stake} chips`
      }`
    );
  }

  return (
    <SharedPassDeviceScreen
      headingId="seven-half-pass-heading"
      nextPlayerName={active.name}
      previousPlayerName={view.previousPlayerName}
      turnNumber={view.roundNumber}
      eyebrow={`Round ${view.roundNumber} · 7½ (Seven and a Half)`}
      privacyNote={`Make sure ${
        view.previousPlayerName ?? 'other players'
      } cannot see the screen. ${active.name}’s face-down initial card stays hidden until ${
        active.name
      } taps Ready.`}
      contextLines={contextLines}
      readyLabel={`Ready — Show ${active.name}’s Hand`}
      onConfirmReady={onConfirmReady}
    />
  );
}
