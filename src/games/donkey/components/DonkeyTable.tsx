import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Hand,
  Layers,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameCardTile } from '../../../components/games/GameCardTile';
import { BOT_DIFFICULTY_LABELS } from '../../../types/multiplayer';
import type { CardTexture } from '../../../types/playingCard';
import { formatCardLabel } from '../../../types/playingCard';
import { DONKEY_SEQUENCE } from '../engine/letterManager';
import type {
  DonkeyLetter,
  PublicDonkeyPlayerView,
  PublicDonkeyView,
} from '../engine/types';
import { DonkeyVictoryPanel } from './DonkeyVictoryPanel';

interface DonkeyTableProps {
  view: PublicDonkeyView;
  cardTexture: CardTexture;
  errorMessage: string | null;
  onChangeCardTexture: (texture: CardTexture) => void;
  onToggleSound: () => void;
  onDrawFromStock: (playerId: string) => void;
  onSubmitPass: (playerId: string, cardId: string) => void;
  onTriggerSneakFreeze: (playerId: string) => void;
  onReactSneakFreeze: (playerId: string) => void;
  onStartNextRound: () => void;
  onPlayAgain: () => void;
  onNewGame: () => void;
}

function CardBackTile({
  label = 'Face-down card',
  compact = false,
}: {
  label?: string;
  compact?: boolean;
}) {
  return (
    <div
      role="img"
      aria-label={label}
      className={`relative flex shrink-0 flex-col items-center justify-center rounded-md border border-[#5B1E25] bg-[#7C2D36] text-[#FAF7F2] shadow-xs select-none ${
        compact
          ? 'h-12 w-8 p-1'
          : 'h-26 w-[4.5rem] p-1.5 sm:h-28 sm:w-20'
      }`}
    >
      <div className="flex h-full w-full flex-col items-center justify-center rounded-xs border border-[#D8B98E]/45 bg-[#6E252E]">
        <span
          className={`font-serif font-semibold tracking-wide text-[#F4EFE7] ${
            compact ? 'text-[10px]' : 'text-xs sm:text-sm'
          }`}
        >
          D
        </span>
        {!compact && (
          <span className="mt-0.5 text-[9px] tracking-widest text-[#D8B98E] uppercase">
            Hidden
          </span>
        )}
      </div>
    </div>
  );
}

function DonkeyLettersTrack({ letters }: { letters: readonly DonkeyLetter[] }) {
  return (
    <div
      className="flex items-center gap-1"
      aria-label={`DONKEY letters collected: ${
        letters.length > 0 ? letters.join(', ') : 'none'
      } (${letters.length} of 6)`}
    >
      {DONKEY_SEQUENCE.map((letter, idx) => {
        const earned = idx < letters.length;
        return (
          <span
            key={letter}
            className={`inline-flex h-6 w-6 items-center justify-center rounded border font-mono text-xs font-bold tabular-nums sm:h-7 sm:w-7 ${
              earned
                ? 'border-[#5B1E25] bg-[#7C2D36] text-[#FAF7F2]'
                : 'border-[#DDD4C7] bg-[#FAF7F2] text-[#A29587]'
            }`}
          >
            {letter}
          </span>
        );
      })}
      <span className="ml-1.5 font-mono text-[11px] font-semibold text-[#524943] tabular-nums">
        {letters.length}/6
      </span>
    </div>
  );
}

function getTwoPlayerStepDescription(view: PublicDonkeyView): string {
  switch (view.twoPlayerStep) {
    case 'initiator-draw':
      return `${view.activePlayer.name} draws 1 card from the stock pile to start the exchange.`;
    case 'initiator-pass':
      return `${view.activePlayer.name} selects 1 card to pass face-down to the opponent.`;
    case 'opponent-return':
      return `${view.activePlayer.name} returns 1 card face-down to ${
        view.players[view.activePlayerIndex === 0 ? 1 : 0]?.name ?? 'opponent'
      }.`;
    case 'initiator-discard':
      return `${view.activePlayer.name} discards 1 unwanted card, then the opponent leads next.`;
  }
}

export function DonkeyTable({
  view,
  cardTexture,
  errorMessage,
  onChangeCardTexture,
  onToggleSound,
  onDrawFromStock,
  onSubmitPass,
  onTriggerSneakFreeze,
  onReactSneakFreeze,
  onStartNextRound,
  onPlayAgain,
  onNewGame,
}: DonkeyTableProps) {
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [elapsedFreezeMs, setElapsedFreezeMs] = useState(0);

  // Clear card selection whenever active player or subPhase changes
  useEffect(() => {
    setSelectedCardId(null);
  }, [view.activePlayerIndex, view.subPhase, view.roundNumber, view.phase]);

  // Smooth countdown readout during active SNEAK_FREEZE
  useEffect(() => {
    if (view.phase !== 'SNEAK_FREEZE' || !view.sneakFreeze) {
      setElapsedFreezeMs(0);
      return;
    }

    const startedAt = view.sneakFreeze.startedAtMs;
    const updateElapsed = () => {
      setElapsedFreezeMs(Math.max(0, Date.now() - startedAt));
    };
    updateElapsed();
    const intervalId = window.setInterval(updateElapsed, 50);
    return () => window.clearInterval(intervalId);
  }, [view.phase, view.sneakFreeze]);

  const activePlayer = view.activePlayer;

  // Player whose hand is currently authorized to be displayed during PASSING
  const visibleHumanPlayer: PublicDonkeyPlayerView | null = useMemo(
    () =>
      view.players.find(
        (p) => p.type === 'human' && p.visibleHand !== null
      ) ?? null,
    [view.players]
  );

  const isVisibleHumanActive =
    view.phase === 'PASSING' &&
    visibleHumanPlayer !== null &&
    visibleHumanPlayer.id === activePlayer.id;

  const canSelectHandCard =
    isVisibleHumanActive &&
    !visibleHumanPlayer.hasCompletedSet &&
    (view.subPhase === 'awaiting-pass' || view.subPhase === 'awaiting-discard');

  const completedSetIds = useMemo(() => {
    if (!visibleHumanPlayer?.completedSetCards) return new Set<string>();
    return new Set(visibleHumanPlayer.completedSetCards.map((c) => c.id));
  }, [visibleHumanPlayer]);

  const sneakFreeze = view.sneakFreeze;
  const remainingFreezeMs = sneakFreeze
    ? Math.max(0, sneakFreeze.windowMs - elapsedFreezeMs)
    : 0;
  const remainingFreezePct = sneakFreeze
    ? Math.max(
        0,
        Math.min(100, Math.round((remainingFreezeMs / sneakFreeze.windowMs) * 100))
      )
    : 0;

  const unreachedHumansDuringFreeze =
    view.phase === 'SNEAK_FREEZE'
      ? view.players.filter((p) => p.type === 'human' && !p.hasReacted)
      : [];

  const transitionMs = view.rules.animationSpeedMs;

  return (
    <div className="space-y-5">
      {/* Game Over Victory Panel (never hides final table below) */}
      {view.phase === 'GAME_OVER' && (
        <DonkeyVictoryPanel
          view={view}
          onPlayAgain={onPlayAgain}
          onNewGame={onNewGame}
        />
      )}

      {/* Top Status & Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#DDD4C7] bg-[#F4EFE7] px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4A413B] sm:text-sm">
          <span className="font-serif font-semibold text-[#1E1A18]">
            Round <span className="tabular-nums">{view.roundNumber}</span>
          </span>
          <span className="text-[#B5A897]" aria-hidden="true">
            ·
          </span>
          <span className="tabular-nums">Cycle {view.cycleCount}</span>
          <span className="text-[#B5A897]" aria-hidden="true">
            ·
          </span>
          <span>
            Rule:{' '}
            <strong className="font-semibold text-[#1E1A18]">
              {view.rules.matchingRule === 'four-of-a-kind'
                ? 'Four of a Kind'
                : 'Same Suit'}
            </strong>
          </span>
          <span className="text-[#B5A897]" aria-hidden="true">
            ·
          </span>
          <span className="capitalize">{view.direction}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Card texture"
            className="inline-flex rounded-md border border-[#C6B8A6] bg-[#FAF7F2] p-0.5"
          >
            {(['archival', 'classic'] as const).map((tex) => (
              <button
                key={tex}
                type="button"
                onClick={() => onChangeCardTexture(tex)}
                aria-pressed={cardTexture === tex}
                className={`min-h-[36px] rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                  cardTexture === tex
                    ? 'bg-[#7C2D36] text-[#FAF7F2]'
                    : 'text-[#4A413B] hover:bg-[#EFE8DC]'
                }`}
              >
                {tex}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={view.rules.soundEnabled ? 'Mute sound' : 'Enable sound'}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-[#C6B8A6] bg-[#FAF7F2] px-2.5 text-xs font-medium text-[#1E1A18] hover:bg-[#EFE8DC]"
          >
            {view.rules.soundEnabled ? (
              <Volume2 className="h-4 w-4 text-[#7C2D36]" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4 text-[#6B6059]" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onNewGame}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#C6B8A6] bg-[#FAF7F2] px-3 py-1.5 text-xs font-medium text-[#1E1A18] hover:bg-[#EFE8DC]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New Setup</span>
          </button>
        </div>
      </div>

      {/* Inline Validation / Feedback Error */}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-[#C98B8D] bg-[#FBF2F2] px-4 py-3 text-xs font-medium text-[#7C2D36] sm:text-sm"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Players & D-O-N-K-E-Y Letter Trackers */}
      <section aria-label="Players and DONKEY progress">
        <div
          className={`grid gap-3 ${
            view.players.length === 2
              ? 'sm:grid-cols-2'
              : view.players.length === 3
                ? 'sm:grid-cols-3'
                : 'sm:grid-cols-2 lg:grid-cols-4'
          }`}
        >
          {view.players.map((player, idx) => {
            const isDealer = idx === view.dealerIndex;
            const isActive =
              view.phase === 'PASSING' && idx === view.activePlayerIndex;
            const isInitiator =
              (view.phase === 'SNEAK_FREEZE' || view.phase === 'ROUND_OVER') &&
              sneakFreeze?.initiatorId === player.id;
            const isDonkeyLoser = view.donkeyLoserId === player.id;

            return (
              <div
                key={player.id}
                style={{ transitionDuration: `${transitionMs}ms` }}
                className={`rounded-lg border p-3.5 transition-colors ${
                  isDonkeyLoser
                    ? 'border-[#9B1C2E] bg-[#FBF2F2]'
                    : isInitiator
                      ? 'border-[#184E34] bg-[#EDF5EF] ring-1 ring-[#184E34]/35'
                      : isActive
                        ? 'border-[#7C2D36] bg-[#FAF7F2] ring-2 ring-[#7C2D36]/25'
                        : 'border-[#DDD4C7] bg-[#FAF7F2]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {player.type === 'bot' ? (
                        <Bot
                          className="h-4 w-4 shrink-0 text-[#6E4411]"
                          aria-hidden="true"
                        />
                      ) : (
                        <User
                          className="h-4 w-4 shrink-0 text-[#7C2D36]"
                          aria-hidden="true"
                        />
                      )}
                      <h2 className="truncate font-serif text-base font-semibold text-[#1E1A18]">
                        {player.name}
                      </h2>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#524943]">
                      {player.type === 'bot'
                        ? `Bot · ${BOT_DIFFICULTY_LABELS[player.difficulty]}`
                        : 'Human'}
                      {isDealer ? ' · Dealer' : ''}
                    </p>
                  </div>

                  {/* Crisp rectangular status text */}
                  <div className="shrink-0 text-right font-mono text-[11px] font-semibold">
                    {isDonkeyLoser ? (
                      <span className="inline-block rounded border border-[#9B1C2E] bg-[#7C2D36] px-2 py-0.5 text-[#FAF7F2]">
                        DONKEY
                      </span>
                    ) : view.phase === 'SNEAK_FREEZE' ? (
                      player.hasReacted ? (
                        <span className="inline-block rounded border border-[#184E34] bg-[#DCECE1] px-2 py-0.5 text-[#14422C] tabular-nums">
                          {isInitiator
                            ? 'Hand Down (0ms)'
                            : `Down (+${player.reactionOffsetMs}ms)`}
                        </span>
                      ) : (
                        <span className="inline-block rounded border border-[#C6B8A6] bg-[#F4EFE7] px-2 py-0.5 text-[#524943]">
                          Watching…
                        </span>
                      )
                    ) : isActive ? (
                      <span className="inline-block rounded border border-[#7C2D36] bg-[#7C2D36] px-2 py-0.5 text-[#FAF7F2]">
                        Active
                      </span>
                    ) : (
                      <span className="inline-block rounded border border-[#DDD4C7] bg-[#F4EFE7] px-2 py-0.5 text-[#524943] tabular-nums">
                        {player.handCount} cards
                      </span>
                    )}
                  </div>
                </div>

                {/* Face-down card representation */}
                <div className="mt-3 flex items-center justify-between gap-2">
                  <div
                    className="flex items-center -space-x-2.5"
                    aria-label={`${player.name} holds ${player.handCount} cards`}
                  >
                    {Array.from({ length: player.handCount }, (_, cIdx) => (
                      <CardBackTile
                        key={`${player.id}-back-${cIdx}`}
                        compact
                        label={`Card ${cIdx + 1} in ${player.name}’s hand`}
                      />
                    ))}
                  </div>
                  <span className="font-mono text-xs text-[#6B6059] tabular-nums">
                    {player.handCount} {player.handCount === 1 ? 'card' : 'cards'}
                  </span>
                </div>

                {/* DONKEY 6-letter tracker */}
                <div className="mt-3 border-t border-[#E6DED2] pt-2.5">
                  <DonkeyLettersTrack letters={player.letters} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Center Table: Stock Pile, Discard Pile & Passing Chain Status */}
      <section
        aria-label="Center table piles and turn summary"
        className="rounded-lg border border-[#DDD4C7] bg-[#F4EFE7] p-4 sm:p-5"
      >
        <div className="grid items-center gap-5 md:grid-cols-12">
          {/* Stock + Discard Piles */}
          <div className="flex flex-wrap items-center justify-center gap-5 md:col-span-5 md:justify-start">
            {/* Stock Pile */}
            <div className="flex flex-col items-center">
              <span className="mb-1.5 font-mono text-[11px] font-semibold tracking-wider text-[#524943] uppercase">
                Stock Pile
              </span>
              {view.stockCount > 0 || view.discardCount > 0 ? (
                isVisibleHumanActive && view.subPhase === 'awaiting-draw' ? (
                  <button
                    type="button"
                    onClick={() => onDrawFromStock(activePlayer.id)}
                    aria-label={`Draw 1 card from Stock Pile (${view.stockCount} remaining)`}
                    className="group relative rounded-md focus-visible:outline-2 focus-visible:outline-[#7C2D36]"
                  >
                    <CardBackTile label={`Stock pile with ${view.stockCount} cards`} />
                    <span className="mt-1.5 block font-mono text-xs font-semibold text-[#7C2D36] underline-offset-2 group-hover:underline tabular-nums">
                      Draw ({view.stockCount})
                    </span>
                  </button>
                ) : (
                  <div className="flex flex-col items-center">
                    <CardBackTile label={`Stock pile with ${view.stockCount} cards`} />
                    <span className="mt-1.5 font-mono text-xs text-[#524943] tabular-nums">
                      {view.stockCount} left
                    </span>
                  </div>
                )
              ) : (
                <div className="flex h-26 w-[4.5rem] items-center justify-center rounded-md border border-dashed border-[#B9AA98] bg-[#FAF7F2] text-center text-[11px] text-[#6B6059] sm:h-28 sm:w-20">
                  Empty
                </div>
              )}
            </div>

            {/* Discard Pile */}
            <div className="flex flex-col items-center">
              <span className="mb-1.5 font-mono text-[11px] font-semibold tracking-wider text-[#524943] uppercase">
                Discard Pile
              </span>
              {view.topDiscardCard ? (
                <div className="flex flex-col items-center">
                  <GameCardTile
                    card={view.topDiscardCard}
                    texture={cardTexture}
                    size="md"
                  />
                  <span className="mt-1.5 font-mono text-xs text-[#524943] tabular-nums">
                    {view.discardCount} {view.discardCount === 1 ? 'card' : 'cards'}
                  </span>
                </div>
              ) : (
                <div className="flex flex-col items-center">
                  <div className="flex h-26 w-[4.5rem] flex-col items-center justify-center rounded-md border border-dashed border-[#B9AA98] bg-[#FAF7F2] p-2 text-center text-[11px] text-[#6B6059] sm:h-28 sm:w-20">
                    <Layers className="mb-1 h-4 w-4 text-[#8C7F72]" aria-hidden="true" />
                    <span>Empty</span>
                  </div>
                  <span className="mt-1.5 font-mono text-xs text-[#524943] tabular-nums">
                    0 cards
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Live Status & Passing Sequence */}
          <div className="space-y-3 md:col-span-7">
            <div className="rounded-md border border-[#DDD4C7] bg-[#FAF7F2] p-3.5">
              <p className="font-mono text-[11px] font-semibold tracking-wider text-[#6B6059] uppercase">
                Table Feed
              </p>
              <p className="mt-1 text-sm font-medium text-[#1E1A18]">
                {view.lastActionSummary}
              </p>
              {view.phase === 'PASSING' && (
                <p className="mt-1.5 text-xs text-[#524943]">
                  {view.isTwoPlayerMode
                    ? getTwoPlayerStepDescription(view)
                    : `Passing ${view.direction}: ${view.players
                        .map((p) => p.name)
                        .join(' → ')}`}
                </p>
              )}
            </div>

            {view.topDiscardCard && (
              <p className="text-xs text-[#524943]">
                Last discard:{' '}
                <strong className="font-semibold text-[#1E1A18]">
                  {formatCardLabel(view.topDiscardCard)}
                </strong>{' '}
                (recycles automatically into stock if stock runs empty).
              </p>
            )}
          </div>
        </div>
      </section>

      {/* SNEAK FREEZE REACTION ZONE */}
      {view.phase === 'SNEAK_FREEZE' && sneakFreeze && (
        <section
          aria-live="assertive"
          aria-label="Sneak Freeze Reaction Challenge"
          className="rounded-lg border-2 border-[#7C2D36] bg-[#FAF7F2] p-4 shadow-sm sm:p-6"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-mono text-xs font-semibold tracking-wider text-[#7C2D36] uppercase">
                Sneak Freeze Active
              </p>
              <h2 className="mt-1 font-serif text-xl font-semibold text-[#1E1A18] sm:text-2xl">
                {sneakFreeze.initiatorName} quietly placed their hand face-down!
              </h2>
              <p className="mt-1 text-sm text-[#4A413B]">
                {view.isTwoPlayerMode
                  ? 'Tap immediately to avoid receiving a DONKEY letter!'
                  : 'React quickly—the last player to place their hand down loses the round!'}
              </p>
            </div>

            <div className="flex items-center gap-2 rounded-md border border-[#C6B8A6] bg-[#F4EFE7] px-3.5 py-2 font-mono text-sm font-semibold text-[#1E1A18] tabular-nums">
              <Timer className="h-4 w-4 text-[#7C2D36]" aria-hidden="true" />
              <span>{(remainingFreezeMs / 1000).toFixed(1)}s left</span>
            </div>
          </div>

          {/* Accessible progress meter */}
          <div
            role="progressbar"
            aria-label="Reaction window remaining"
            aria-valuemin={0}
            aria-valuemax={sneakFreeze.windowMs}
            aria-valuenow={remainingFreezeMs}
            className="mt-4 h-2.5 w-full overflow-hidden rounded-full border border-[#DDD4C7] bg-[#EFE8DC]"
          >
            <div
              className="h-full bg-[#7C2D36] transition-[width] duration-75"
              style={{ width: `${remainingFreezePct}%` }}
            />
          </div>

          {/* Human Reaction Buttons */}
          {unreachedHumansDuringFreeze.length > 0 ? (
            <div className="mt-5 flex flex-wrap gap-3">
              {unreachedHumansDuringFreeze.map((human) => (
                <button
                  key={`react-${human.id}`}
                  type="button"
                  onClick={() => onReactSneakFreeze(human.id)}
                  className="inline-flex min-h-[54px] flex-1 items-center justify-center gap-2.5 rounded-md bg-[#7C2D36] px-6 py-3 text-base font-semibold text-[#FAF7F2] shadow-sm transition-colors hover:bg-[#64222A] sm:flex-none"
                >
                  <Hand className="h-5 w-5" aria-hidden="true" />
                  <span>
                    {unreachedHumansDuringFreeze.length === 1
                      ? 'I Noticed! — Place Hand Down'
                      : `${human.name}: Place Hand Down!`}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm font-medium text-[#184E34]">
              Your hand is down—waiting for remaining players to react…
            </p>
          )}

          {/* Live reaction order */}
          <div className="mt-4 border-t border-[#E6DED2] pt-3">
            <p className="font-mono text-[11px] font-semibold tracking-wider text-[#6B6059] uppercase">
              Hands Placed Down ({sneakFreeze.reactions.length} / {view.players.length})
            </p>
            <ul className="mt-2 flex flex-wrap gap-2 text-xs">
              {sneakFreeze.reactions.map((rec, i) => (
                <li
                  key={`rx-${rec.playerId}`}
                  className="inline-flex items-center gap-1.5 rounded border border-[#DDD4C7] bg-[#F4EFE7] px-2.5 py-1 font-medium text-[#1E1A18] tabular-nums"
                >
                  <CheckCircle2
                    className="h-3.5 w-3.5 text-[#184E34]"
                    aria-hidden="true"
                  />
                  <span>
                    {i + 1}. {rec.playerName} (
                    {rec.isInitiator ? 'Set Complete' : `+${rec.offsetMs}ms`})
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* ROUND OVER SUMMARY (Non-terminal) */}
      {view.phase === 'ROUND_OVER' && view.lastRoundSummary && (
        <section
          aria-label={`Round ${view.lastRoundSummary.roundNumber} Summary`}
          className="rounded-lg border-2 border-[#184E34] bg-[#FAF7F2] p-4 sm:p-6"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-2">
              <p className="font-mono text-xs font-semibold tracking-wider text-[#184E34] uppercase">
                Round {view.lastRoundSummary.roundNumber} Complete
              </p>
              <h2 className="font-serif text-xl font-semibold text-[#1E1A18] sm:text-2xl">
                {view.lastRoundSummary.reason}
              </h2>
              <p className="text-sm text-[#4A413B]">
                {view.lastRoundSummary.initiatorName} completed the winning 4-card set:
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                {view.lastRoundSummary.completedSetCards.map((card) => (
                  <GameCardTile
                    key={`winning-set-${card.id}`}
                    card={card}
                    texture={cardTexture}
                    highlight
                    size="sm"
                  />
                ))}
              </div>
            </div>

            <div className="w-full rounded-md border border-[#DDD4C7] bg-[#F4EFE7] p-3.5 lg:max-w-sm">
              <h3 className="font-mono text-[11px] font-semibold tracking-wider text-[#6B6059] uppercase">
                Reaction Order
              </h3>
              <ul className="mt-2 divide-y divide-[#DDD4C7] text-xs">
                {view.lastRoundSummary.reactionOrder.map((rec, idx) => (
                  <li
                    key={`summary-rx-${rec.playerId}`}
                    className="flex items-center justify-between gap-2 py-1.5"
                  >
                    <span className="font-medium text-[#1E1A18]">
                      {idx + 1}. {rec.playerName}
                      {rec.playerId === view.lastRoundSummary?.loserId
                        ? ` (+${view.lastRoundSummary.awardedLetter})`
                        : ''}
                    </span>
                    <span className="font-mono text-[#524943] tabular-nums">
                      {rec.isInitiator
                        ? 'Initiator'
                        : rec.timedOut
                          ? 'Timed out'
                          : `+${rec.offsetMs}ms`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-5 border-t border-[#E6DED2] pt-4">
            <button
              type="button"
              onClick={onStartNextRound}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-[#7C2D36] px-6 py-3 text-sm font-medium text-[#FAF7F2] hover:bg-[#64222A] sm:w-auto"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>Start Round {view.roundNumber + 1}</span>
            </button>
          </div>
        </section>
      )}

      {/* PRIVATE HAND & TURN ACTIONS (PASSING PHASE) */}
      {view.phase === 'PASSING' && (
        <section
          aria-label="Your hand and passing actions"
          className="rounded-lg border border-[#DDD4C7] bg-[#FAF7F2] p-4 sm:p-6"
        >
          {visibleHumanPlayer && visibleHumanPlayer.visibleHand ? (
            <>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-mono text-xs font-semibold tracking-wider text-[#6B6059] uppercase">
                    Private Hand · {visibleHumanPlayer.name}
                  </p>
                  <h2 className="mt-0.5 font-serif text-lg font-semibold text-[#1E1A18] sm:text-xl">
                    {visibleHumanPlayer.hasCompletedSet
                      ? 'Matching Set Complete! Place Your Hand Down'
                      : isVisibleHumanActive
                        ? view.subPhase === 'awaiting-draw'
                          ? 'Step 1: Draw 1 Card from the Stock Pile'
                          : view.subPhase === 'awaiting-discard'
                            ? 'Select 1 Card to Discard'
                            : 'Select 1 Card to Pass Face-Down'
                        : `Waiting for ${activePlayer.name}…`}
                  </h2>
                </div>

                <span className="font-mono text-xs text-[#524943] tabular-nums">
                  {visibleHumanPlayer.visibleHand.length} cards in hand
                </span>
              </div>

              {/* Hand Cards (scrollable row on narrow mobile, wrapped cleanly on tablet/desktop) */}
              <div className="mt-4 flex items-center gap-2.5 overflow-x-auto pt-3 pb-3 sm:flex-wrap sm:overflow-visible">
                {visibleHumanPlayer.visibleHand.map((card) => {
                  const isMatchPart = completedSetIds.has(card.id);
                  const isSelected = selectedCardId === card.id;
                  const isNewlyDrawn =
                    card.id === visibleHumanPlayer.justReceivedCardId;

                  return (
                    <GameCardTile
                      key={card.id}
                      card={card}
                      texture={cardTexture}
                      size="lg"
                      selected={isSelected}
                      highlight={isMatchPart}
                      isNewlyDrawn={isNewlyDrawn}
                      disabled={!canSelectHandCard}
                      onClick={
                        canSelectHandCard
                          ? () =>
                              setSelectedCardId((prev) =>
                                prev === card.id ? null : card.id
                              )
                          : undefined
                      }
                    />
                  );
                })}
              </div>

              {/* Contextual Action Bar */}
              <div className="mt-4 border-t border-[#E6DED2] pt-4">
                {visibleHumanPlayer.hasCompletedSet ? (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="flex items-center gap-2 text-sm font-medium text-[#184E34]">
                      <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        You hold 4 matching cards (passing is locked). Place your hand
                        face-down to start the Sneak Freeze!
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={() => onTriggerSneakFreeze(visibleHumanPlayer.id)}
                      className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-md bg-[#184E34] px-6 py-3 text-sm font-semibold text-[#FAF7F2] hover:bg-[#123B27]"
                    >
                      <Hand className="h-4 w-4" aria-hidden="true" />
                      <span>Place Hand Down (Sneak Freeze)</span>
                    </button>
                  </div>
                ) : isVisibleHumanActive ? (
                  view.subPhase === 'awaiting-draw' ? (
                    <button
                      type="button"
                      onClick={() => onDrawFromStock(visibleHumanPlayer.id)}
                      className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-[#7C2D36] px-6 py-3 text-sm font-medium text-[#FAF7F2] hover:bg-[#64222A] sm:w-auto"
                    >
                      <Layers className="h-4 w-4" aria-hidden="true" />
                      <span>Draw 1 Card from Stock Pile</span>
                    </button>
                  ) : (() => {
                    const selectedCard = selectedCardId
                      ? visibleHumanPlayer.visibleHand.find(
                          (c) => c.id === selectedCardId
                        ) ?? null
                      : null;
                    return (
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs text-[#524943] sm:text-sm">
                          {selectedCard
                            ? `Selected: ${formatCardLabel(selectedCard)}`
                            : 'Tap any card in your hand above to select it.'}
                        </p>
                        <button
                          type="button"
                          disabled={!selectedCard}
                          onClick={() => {
                            if (!selectedCard) return;
                            onSubmitPass(visibleHumanPlayer.id, selectedCard.id);
                          }}
                          className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-md bg-[#7C2D36] px-6 py-3 text-sm font-medium text-[#FAF7F2] hover:bg-[#64222A] disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {view.subPhase === 'awaiting-discard'
                              ? 'Discard Selected Card'
                              : 'Pass Selected Card Face-Down'}
                          </span>
                        </button>
                      </div>
                    );
                  })()
                ) : (
                  <p className="text-sm text-[#524943]">
                    {activePlayer.name} is taking their turn. Keep watching the table!
                  </p>
                )}
              </div>
            </>
          ) : (
            <div className="py-4 text-center">
              <p className="text-sm font-medium text-[#1E1A18]">
                {activePlayer.name} is taking their turn…
              </p>
              <p className="mt-1 text-xs text-[#524943]">
                Private hands remain hidden while bots exchange cards in multi-human play.
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
