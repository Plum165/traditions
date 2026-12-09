import { SharedPassDeviceScreen } from '../../../components/games/SharedPassDeviceScreen';
import type { PublicDonkeyView } from '../engine/types';

interface DonkeyPassDeviceScreenProps {
  view: PublicDonkeyView;
  onConfirmReady: () => void;
}

export function DonkeyPassDeviceScreen({
  view,
  onConfirmReady,
}: DonkeyPassDeviceScreenProps) {
  const active = view.activePlayer;
  const letterStatus =
    active.letters.length > 0 ? active.letters.join('-') : 'None yet';

  const contextLines: string[] = [
    `Round ${view.roundNumber} · Exchange Cycle ${view.cycleCount}`,
    `Stock Pile: ${view.stockCount} cards · Discard Pile: ${view.discardCount} cards`,
    `${active.name}’s DONKEY Progress: ${letterStatus} (${active.letters.length}/6)`,
  ];

  return (
    <SharedPassDeviceScreen
      headingId="donkey-pass-heading"
      nextPlayerName={active.name}
      previousPlayerName={view.previousHumanName}
      turnNumber={view.cycleCount}
      eyebrow={`Round ${view.roundNumber} · Donkey`}
      privacyNote={`Make sure ${
        view.previousHumanName ?? 'other players'
      } cannot see the screen. ${active.name}’s cards stay hidden until ${
        active.name
      } taps Ready.`}
      contextLines={contextLines}
      readyLabel={`Ready — Show ${active.name}’s Hand`}
      onConfirmReady={onConfirmReady}
    />
  );
}
