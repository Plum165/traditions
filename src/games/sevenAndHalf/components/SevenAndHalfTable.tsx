import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Coins,
  Crown,
  Hand,
  Layers,
  Play,
  RotateCcw,
  Scissors,
  Sparkles,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameCardTile } from '../../../components/games/GameCardTile';
import { BOT_DIFFICULTY_LABELS } from '../../../types/multiplayer';
import type { CardTexture } from '../../../types/playingCard';
import { getMaxAffordableStake } from '../engine/bettingManager';
import { WILD_CARD_LABELS, formatHalfTotal } from '../engine/cardValues';
import type { PublicPlayerView, SevenAndHalfPublicView } from '../engine/types';
import { SevenAndHalfVictoryPanel } from './SevenAndHalfVictoryPanel';

interface SevenAndHalfTableProps {
  view: SevenAndHalfPublicView;
  cardTexture: CardTexture;
  errorMessage: string | null;
  onChangeCardTexture: (texture: CardTexture) => void;
  onToggleSound: () => void;
  onPlaceStake: (playerId: string, amount: number) => void;
  onCutAndDeal: (cutPosition: number | null) => void;
  onHit: (playerId: string) => void;
  onStand: (playerId: string) => void;
  onContinueAfterReveal: () => void;
  onNextRound: () => void;
  onEndSession: () => void;
  onPlayAgain: () => void;
  onNewGame: () => void;
}

function CardBackTile({ label = 'Face-down card' }: { label?: string }) {
  return (
    <div
      role="img"
      aria-label={label}
      className="relative flex h-26 w-[4.5rem] shrink-0 flex-col items-center justify-center rounded-md border border-[#5B1E25] bg-[#7C2D36] p-1.5 text-[#FAF7F2] shadow-xs select-none sm:h-28 sm:w-20"
    >
      <div className="flex h-full w-full flex-col items-center justify-center rounded-xs border border-[#D8B98E]/45 bg-[#6E252E]">
        <span className="font-serif text-sm font-semibold tracking-wide text-[#F4EFE7]">
          7½
        </span>
        <span className="mt-0.5 text-[9px] tracking-widest text-[#D8B98E] uppercase">
          Hidden
        </span>
      </div>
    </div>
  );
}

function getStatusBadgeInfo(player: PublicPlayerView): {
  label: string;
  className: string;
} {
  switch (player.status) {
    case 'active':
      return {
        label: player.isDealer ? 'Dealer Turn' : 'Active Turn',
        className: 'border-[#7C2D36] bg-[#7C2D36] text-[#FAF7F2]',
      };
    case 'perfect':
      return {
        label: 'Exact 7½!',
        className: 'border-[#184E34] bg-[#DCECE1] text-[#14422C]',
      };
    case 'bust':
      return {
        label: 'Bust (Over 7½)',
        className: 'border-[#9B1C2E] bg-[#FBF2F2] text-[#8A1828]',
      };
    case 'stood':
      return {
        label: 'Stood',
        className: 'border-[#8A5A19] bg-[#FBF4E7] text-[#6E4411]',
      };
    case 'sat-out':
      return {
        label: 'Sat Out',
        className: 'border-[#C6B8A6] bg-[#EFE8DC] text-[#524943]',
      };
    default:
      return {
        label: 'Waiting',
        className: 'border-[#DDD4C7] bg-[#F4EFE7] text-[#524943]',
      };
  }
}

export function SevenAndHalfTable({
  view,
  cardTexture,
  errorMessage,
  onChangeCardTexture,
  onToggleSound,
  onPlaceStake,
  onCutAndDeal,
  onHit,
  onStand,
  onContinueAfterReveal,
  onNextRound,
  onEndSession,
  onPlayAgain,
  onNewGame,
}: SevenAndHalfTableProps) {
  const isChips = view.rules.sessionMode === 'chips';

  // First human non-dealer who still needs to place a stake in BETTING phase
  const pendingBetHuman =
    view.phase === 'BETTING'
      ? view.players.find(
          (p) =>
            p.type === 'human' &&
            !p.isDealer &&
            p.status !== 'sat-out' &&
            !p.stakePlaced
        ) ?? null
      : null;

  const committedTotal = view.players.reduce(
    (sum, p) => (p.stakePlaced ? sum + p.stake : sum),
    0
  );

  const pendingMaxStake = pendingBetHuman
    ? getMaxAffordableStake(
        pendingBetHuman.balance,
        view.dealerBankroll,
        committedTotal,
        view.rules
      )
    : view.rules.minStake;

  const [selectedStake, setSelectedStake] = useState<number>(
    view.rules.minStake
  );
  const [cutIndex, setCutIndex] = useState<number>(20);

  useEffect(() => {
    if (!pendingBetHuman) return;
    const min = view.rules.minStake;
    const max = Math.max(min, pendingMaxStake);
    setSelectedStake((prev) => {
      if (view.rules.stakeMode === 'fixed') return min;
      return Math.min(max, Math.max(min, prev));
    });
  }, [
    pendingBetHuman?.id,
    pendingMaxStake,
    view.rules.minStake,
    view.rules.stakeMode,
    view.roundNumber,
  ]);

  const activeTurnPlayer =
    view.phase === 'PLAYER_TURNS' || view.phase === 'DEALER_TURN'
      ? view.activePlayer
      : null;

  const isHumanDecisionReady =
    Boolean(activeTurnPlayer) &&
    activeTurnPlayer?.type === 'human' &&
    !view.pendingTurnAdvance &&
    !view.awaitingPassConfirmation;

  const isBotActing =
    (view.phase === 'BETTING' && !pendingBetHuman) ||
    ((view.phase === 'PLAYER_TURNS' || view.phase === 'DEALER_TURN') &&
      activeTurnPlayer?.type === 'bot' &&
      !view.pendingTurnAdvance &&
      !view.awaitingPassConfirmation);

  const quickStakePresets = Array.from(
    new Set(
      [
        view.rules.minStake,
        Math.min(pendingMaxStake, 10),
        Math.min(pendingMaxStake, 25),
        pendingMaxStake,
      ].filter((v) => v >= view.rules.minStake && v <= pendingMaxStake)
    )
  ).sort((a, b) => a - b);

  const activeWildEnabled = view.rules.wildCard.enabled;
  const activeWildId = view.rules.wildCard.cardKey;

  const visibleActiveFullPlayer =
    activeTurnPlayer && activeTurnPlayer.visibleTotal !== null
      ? activeTurnPlayer
      : null;

  return (
    <div className="space-y-5 overflow-x-hidden">
      {/* Top Status & Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#DDD4C7] bg-[#F4EFE7] px-3.5 py-3 sm:px-5">
        <div className="min-w-0">
          <p className="font-mono text-xs text-[#6B6059] tabular-nums">
            Round {view.roundNumber}
            {view.rules.roundLimit ? ` / ${view.rules.roundLimit}` : ''} ·{' '}
            {view.direction === 'anticlockwise'
              ? 'Counter-Clockwise'
              : 'Clockwise'}{' '}
            ·{' '}
            {view.mode === 'vs-bots'
              ? 'Play Against Bots'
              : view.mode === 'pass-and-play'
                ? 'Pass and Play'
                : 'Mixed Players'}
          </p>
          <p className="mt-0.5 text-sm font-semibold text-[#1E1A18] tabular-nums">
            Dealer: {view.dealer.name}
            {isChips && ` · Bankroll: ${view.dealerBankroll} chips`}
            {' · '}Deck: {view.remainingDeckCount}/40
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-md border border-[#C6B8A6] bg-[#FAF7F2] p-0.5"
            role="group"
            aria-label="Card texture style"
          >
            <button
              type="button"
              onClick={() => onChangeCardTexture('archival')}
              aria-pressed={cardTexture === 'archival'}
              className={`min-h-[36px] rounded-xs px-2.5 text-xs font-medium ${
                cardTexture === 'archival'
                  ? 'bg-[#7C2D36] text-[#FAF7F2]'
                  : 'text-[#1E1A18] hover:bg-[#EFE8DC]'
              }`}
            >
              Archival
            </button>
            <button
              type="button"
              onClick={() => onChangeCardTexture('classic')}
              aria-pressed={cardTexture === 'classic'}
              className={`min-h-[36px] rounded-xs px-2.5 text-xs font-medium ${
                cardTexture === 'classic'
                  ? 'bg-[#7C2D36] text-[#FAF7F2]'
                  : 'text-[#1E1A18] hover:bg-[#EFE8DC]'
              }`}
            >
              Classic
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={
              view.rules.soundEnabled ? 'Mute sound effects' : 'Unmute sound effects'
            }
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-[#C6B8A6] bg-[#FAF7F2] px-2.5 text-xs font-medium text-[#1E1A18] hover:bg-[#EFE8DC]"
          >
            {view.rules.soundEnabled ? (
              <Volume2 className="h-4 w-4 text-[#7C2D36]" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4 text-[#6B6059]" aria-hidden="true" />
            )}
          </button>

          {view.phase !== 'SESSION_OVER' && (
            <button
              type="button"
              onClick={onEndSession}
              className="inline-flex min-h-[40px] items-center rounded-md border border-[#C6B8A6] bg-[#FAF7F2] px-3 py-1.5 text-xs font-medium text-[#1E1A18] hover:bg-[#EFE8DC]"
            >
              End Session
            </button>
          )}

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

      {/* Active House Rules Reminder Line */}
      {(view.rules.naturalSevenAndHalf.enabled ||
        view.rules.wildCard.enabled ||
        view.rules.pairOfSevens.enabled ||
        !view.rules.dealerWinsTies) && (
        <p className="rounded-md border border-[#DDD4C7] bg-[#FAF7F2] px-3.5 py-2 text-xs text-[#524943]">
          <strong className="font-semibold text-[#1E1A18]">Active Rules:</strong>{' '}
          {[
            view.rules.dealerWinsTies ? 'Dealer wins ties' : 'Ties push',
            view.rules.naturalSevenAndHalf.enabled ? 'Natural 7½ (2:1)' : null,
            view.rules.wildCard.enabled
              ? `Wild ${WILD_CARD_LABELS[view.rules.wildCard.cardKey]}`
              : null,
            view.rules.pairOfSevens.enabled ? 'Pair of 7s = 7½' : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}

      {/* Session Victory Panel */}
      {view.phase === 'SESSION_OVER' && (
        <SevenAndHalfVictoryPanel
          view={view}
          onPlayAgain={onPlayAgain}
          onNewGame={onNewGame}
        />
      )}

      {/* Error Alert */}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-[#C98B8D] bg-[#FBF2F2] p-3 text-sm text-[#7C2D36]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Live Action Summary */}
      <div
        aria-live="polite"
        className="rounded-lg border border-[#DDD4C7] bg-[#FAF7F2] px-4 py-3 text-sm text-[#1E1A18]"
      >
        <p className="font-medium">{view.lastActionSummary}</p>
      </div>

      {/* BETTING PHASE PANEL */}
      {view.phase === 'BETTING' && (
        <section
          aria-labelledby="seven-half-betting-heading"
          className="rounded-lg border-2 border-[#7C2D36] bg-[#FAF7F2] p-4 sm:p-6"
        >
          {pendingBetHuman ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-xs tracking-wider text-[#6B6059] uppercase">
                    Betting Phase · Round {view.roundNumber}
                  </p>
                  <h2
                    id="seven-half-betting-heading"
                    className="mt-0.5 font-serif text-xl font-semibold text-[#1E1A18] sm:text-2xl"
                  >
                    {pendingBetHuman.name}, place your stake
                  </h2>
                </div>
                <div className="rounded border border-[#DDD4C7] bg-[#F4EFE7] px-3 py-1.5 text-right tabular-nums">
                  <p className="text-[11px] text-[#6B6059]">Your Balance</p>
                  <p className="font-mono text-sm font-semibold text-[#1E1A18]">
                    {pendingBetHuman.balance} chips
                  </p>
                </div>
              </div>

              {pendingMaxStake < view.rules.minStake ? (
                <p className="rounded border border-[#C98B8D] bg-[#FBF2F2] p-3 text-sm text-[#7C2D36]">
                  Dealer bankroll coverage is too low for another minimum stake this round.
                </p>
              ) : (
                <>
                  {view.rules.stakeMode === 'variable' && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap gap-2">
                        {quickStakePresets.map((preset) => (
                          <button
                            key={`preset-${preset}`}
                            type="button"
                            onClick={() => setSelectedStake(preset)}
                            aria-pressed={selectedStake === preset}
                            className={`min-h-[44px] rounded-md border px-4 py-2 text-sm font-medium tabular-nums transition-colors ${
                              selectedStake === preset
                                ? 'border-[#7C2D36] bg-[#7C2D36] text-[#FAF7F2]'
                                : 'border-[#C6B8A6] bg-[#F4EFE7] text-[#1E1A18] hover:bg-[#EFE8DC]'
                            }`}
                          >
                            {preset} chips
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedStake((s) =>
                              Math.max(view.rules.minStake, s - 5)
                            )
                          }
                          disabled={selectedStake <= view.rules.minStake}
                          className="min-h-[44px] min-w-[44px] rounded-md border border-[#C6B8A6] bg-[#F4EFE7] px-3 text-sm font-semibold text-[#1E1A18] hover:bg-[#EFE8DC] disabled:opacity-40"
                        >
                          -5
                        </button>
                        <label className="flex items-center gap-2 text-sm text-[#1E1A18]">
                          <span>Stake:</span>
                          <input
                            type="number"
                            min={view.rules.minStake}
                            max={pendingMaxStake}
                            step={1}
                            value={selectedStake}
                            onChange={(e) => {
                              const parsed = Number.parseInt(e.target.value, 10);
                              if (!Number.isNaN(parsed)) {
                                setSelectedStake(
                                  Math.min(
                                    pendingMaxStake,
                                    Math.max(view.rules.minStake, parsed)
                                  )
                                );
                              }
                            }}
                            className="min-h-[44px] w-24 rounded-md border border-[#C6B8A6] bg-[#FAF7F2] px-3 py-1.5 font-mono text-sm font-semibold text-[#1E1A18] tabular-nums"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedStake((s) =>
                              Math.min(pendingMaxStake, s + 5)
                            )
                          }
                          disabled={selectedStake >= pendingMaxStake}
                          className="min-h-[44px] min-w-[44px] rounded-md border border-[#C6B8A6] bg-[#F4EFE7] px-3 text-sm font-semibold text-[#1E1A18] hover:bg-[#EFE8DC] disabled:opacity-40"
                        >
                          +5
                        </button>
                        <span className="text-xs text-[#6B6059] tabular-nums">
                          Allowed: {view.rules.minStake}–{pendingMaxStake} chips
                        </span>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      onPlaceStake(
                        pendingBetHuman.id,
                        view.rules.stakeMode === 'fixed'
                          ? view.rules.minStake
                          : selectedStake
                      )
                    }
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-[#7C2D36] px-6 py-3 text-sm font-semibold text-[#FAF7F2] hover:bg-[#64222A] sm:w-auto"
                  >
                    <Coins className="h-4 w-4" aria-hidden="true" />
                    <span>
                      Place{' '}
                      {view.rules.stakeMode === 'fixed'
                        ? view.rules.minStake
                        : selectedStake}
                      -Chip Stake
                    </span>
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-3 text-sm text-[#4A413B]">
              <Bot className="h-5 w-5 text-[#7C2D36]" aria-hidden="true" />
              <span id="seven-half-betting-heading">
                Waiting for bots to place their stakes...
              </span>
            </div>
          )}
        </section>
      )}

      {/* OPTIONAL DECK CUT PHASE */}
      {view.phase === 'CUT_DECK' && (
        <section
          aria-labelledby="seven-half-cut-heading"
          className="rounded-lg border-2 border-[#7C2D36] bg-[#FAF7F2] p-4 sm:p-6"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-mono text-xs tracking-wider text-[#6B6059] uppercase">
                Optional Deck Cut · Round {view.roundNumber}
              </p>
              <h2
                id="seven-half-cut-heading"
                className="mt-0.5 font-serif text-xl font-semibold text-[#1E1A18]"
              >
                Cut the 40-card deck before dealing
              </h2>
              <p className="mt-1 text-xs text-[#524943]">
                Choose where to split the shuffled deck (cards 4–36), or deal directly.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                { label: 'Shallow (8)', val: 8 },
                { label: 'Middle (20)', val: 20 },
                { label: 'Deep (32)', val: 32 },
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => setCutIndex(opt.val)}
                  aria-pressed={cutIndex === opt.val}
                  className={`min-h-[40px] rounded border px-3 py-1.5 text-xs font-medium tabular-nums ${
                    cutIndex === opt.val
                      ? 'border-[#7C2D36] bg-[#7C2D36] text-[#FAF7F2]'
                      : 'border-[#C6B8A6] bg-[#F4EFE7] text-[#1E1A18]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="flex flex-1 items-center gap-3 text-xs font-medium text-[#1E1A18] tabular-nums">
              <span>Cut at card #{cutIndex}</span>
              <input
                type="range"
                min={4}
                max={36}
                value={cutIndex}
                onChange={(e) => setCutIndex(Number(e.target.value))}
                className="flex-1 accent-[#7C2D36]"
              />
            </label>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onCutAndDeal(cutIndex)}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-md bg-[#7C2D36] px-5 py-2.5 text-sm font-semibold text-[#FAF7F2] hover:bg-[#64222A]"
              >
                <Scissors className="h-4 w-4" aria-hidden="true" />
                <span>Cut & Deal Cards</span>
              </button>
              <button
                type="button"
                onClick={() => onCutAndDeal(null)}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-md border border-[#C6B8A6] bg-[#F4EFE7] px-4 py-2.5 text-sm font-medium text-[#1E1A18] hover:bg-[#EFE8DC]"
              >
                <Layers className="h-4 w-4" aria-hidden="true" />
                <span>Skip Cut</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ACTIVE PLAYER OR DEALER ACTION PANEL */}
      {(view.phase === 'PLAYER_TURNS' || view.phase === 'DEALER_TURN') && (
        <section
          aria-labelledby="seven-half-turn-heading"
          className="rounded-lg border-2 border-[#7C2D36] bg-[#FAF7F2] p-4 sm:p-5"
        >
          {view.pendingTurnAdvance ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-mono text-xs tracking-wider text-[#6B6059] uppercase">
                  Hand Reveal
                </p>
                <h2
                  id="seven-half-turn-heading"
                  className="mt-0.5 font-serif text-lg font-semibold text-[#1E1A18] sm:text-xl"
                >
                  {view.lastActionSummary}
                </h2>
              </div>
              <button
                type="button"
                onClick={onContinueAfterReveal}
                className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-md bg-[#7C2D36] px-6 py-3 text-sm font-semibold text-[#FAF7F2] hover:bg-[#64222A]"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>Continue to Next Turn</span>
              </button>
            </div>
          ) : isHumanDecisionReady && activeTurnPlayer ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-mono text-xs tracking-wider text-[#6B6059] uppercase">
                  {view.phase === 'DEALER_TURN'
                    ? 'Dealer’s Final Turn'
                    : 'Player Turn'}
                </p>
                <h2
                  id="seven-half-turn-heading"
                  className="mt-0.5 font-serif text-xl font-semibold text-[#1E1A18] sm:text-2xl"
                >
                  {activeTurnPlayer.name}’s Turn
                  {visibleActiveFullPlayer &&
                    visibleActiveFullPlayer.visibleTotal !== null && (
                      <span className="ml-2 font-mono text-lg text-[#7C2D36] tabular-nums">
                        (Total: {formatHalfTotal(visibleActiveFullPlayer.visibleTotal)})
                      </span>
                    )}
                </h2>
                <p className="mt-1 text-xs text-[#524943]">
                  Hit to receive one face-up card, or Stand to keep your current total.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:flex">
                <button
                  type="button"
                  onClick={() => onHit(activeTurnPlayer.id)}
                  className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-md bg-[#7C2D36] px-6 py-3 text-sm font-semibold text-[#FAF7F2] transition-colors hover:bg-[#64222A]"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Hit (Draw)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onStand(activeTurnPlayer.id)}
                  className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-md border border-[#7C2D36] bg-[#FAF7F2] px-6 py-3 text-sm font-semibold text-[#7C2D36] transition-colors hover:bg-[#F4EFE7]"
                >
                  <Hand className="h-4 w-4" aria-hidden="true" />
                  <span>
                    Stand
                    {visibleActiveFullPlayer &&
                    visibleActiveFullPlayer.visibleTotal !== null
                      ? ` (${formatHalfTotal(visibleActiveFullPlayer.visibleTotal)})`
                      : ''}
                  </span>
                </button>
              </div>
            </div>
          ) : isBotActing && activeTurnPlayer ? (
            <div className="flex items-center gap-3 text-sm text-[#4A413B]">
              <Bot className="h-5 w-5 text-[#7C2D36]" aria-hidden="true" />
              <span id="seven-half-turn-heading">
                {activeTurnPlayer.name} ({BOT_DIFFICULTY_LABELS[activeTurnPlayer.difficulty]} Bot
                {activeTurnPlayer.isDealer ? ' · Dealer' : ''}) is deciding...
              </span>
            </div>
          ) : null}
        </section>
      )}

      {/* ROUND OVER RESULTS SUMMARY */}
      {view.phase === 'ROUND_OVER' && view.lastRoundSummary && (
        <section
          aria-labelledby="seven-half-round-summary-heading"
          className="rounded-lg border-2 border-[#184E34] bg-[#F4EFE7] p-4 sm:p-6"
        >
          <div className="flex flex-col gap-3 border-b border-[#DDD4C7] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-mono text-xs tracking-wider text-[#184E34] uppercase tabular-nums">
                Round {view.lastRoundSummary.roundNumber} Complete
              </p>
              <h2
                id="seven-half-round-summary-heading"
                className="mt-0.5 font-serif text-xl font-semibold text-[#1E1A18] sm:text-2xl"
              >
                {view.lastRoundSummary.dealerChanged
                  ? `New Dealer: ${view.lastRoundSummary.nextDealerName}`
                  : `${view.lastRoundSummary.nextDealerName} Remains Dealer`}
              </h2>
              <p className="mt-1 text-xs text-[#4A413B]">
                Dealer finished with{' '}
                <strong className="tabular-nums">
                  {formatHalfTotal(view.lastRoundSummary.dealerTotal)}
                </strong>
                {view.lastRoundSummary.dealerBusted ? ' (Bust)' : ''}.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={onNextRound}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-md bg-[#7C2D36] px-5 py-2.5 text-sm font-semibold text-[#FAF7F2] hover:bg-[#64222A]"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>Deal Round {view.roundNumber + 1}</span>
              </button>
              <button
                type="button"
                onClick={onEndSession}
                className="inline-flex min-h-[48px] items-center justify-center rounded-md border border-[#C6B8A6] bg-[#FAF7F2] px-4 py-2.5 text-sm font-medium text-[#1E1A18] hover:bg-[#EFE8DC]"
              >
                End Session & View Winner
              </button>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#DDD4C7] text-[#6B6059]">
                  <th className="py-2 pr-3 font-semibold">Player</th>
                  <th className="py-2 pr-3 font-semibold">Final Total</th>
                  <th className="py-2 pr-3 font-semibold">Result</th>
                  {isChips && <th className="py-2 pr-3 font-semibold">Chips</th>}
                  <th className="py-2 font-semibold">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6DED2]">
                {view.lastRoundSummary.outcomes.map((row) => (
                  <tr key={`outcome-${row.playerId}`}>
                    <td className="py-2.5 pr-3 font-medium text-[#1E1A18]">
                      {row.playerName}
                      {row.isDealer ? ' (Dealer)' : ''}
                    </td>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-[#1E1A18] tabular-nums">
                      {row.outcome === 'sat-out'
                        ? '—'
                        : formatHalfTotal(row.finalTotal)}
                      {row.evaluation.isNaturalSevenAndHalf
                        ? ' · Natural'
                        : row.evaluation.isPairOfSevens
                          ? ' · Pair of 7s'
                          : ''}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold">
                      <span
                        className={
                          row.outcome === 'player-win'
                            ? 'text-[#184E34]'
                            : row.outcome === 'bust' || row.outcome === 'dealer-win'
                              ? 'text-[#7C2D36]'
                              : 'text-[#524943]'
                        }
                      >
                        {row.isDealer
                          ? row.evaluation.isBust
                            ? 'Dealer Bust'
                            : 'Dealer Hand'
                          : row.outcome === 'player-win'
                            ? 'Won'
                            : row.outcome === 'dealer-win'
                              ? 'Dealer Won'
                              : row.outcome === 'bust'
                                ? 'Bust'
                                : row.outcome === 'push'
                                  ? 'Push'
                                  : 'Sat Out'}
                      </span>
                    </td>
                    {isChips && (
                      <td className="py-2.5 pr-3 font-mono font-semibold tabular-nums">
                        {row.chipChange > 0
                          ? `+${row.chipChange}`
                          : row.chipChange < 0
                            ? `${row.chipChange}`
                            : '0'}
                      </td>
                    )}
                    <td className="py-2.5 text-xs text-[#4A413B]">{row.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* PLAYER SEATS TABLE GRID */}
      <section aria-label="Players at the table">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {view.players.map((player, idx) => {
            const isActiveSeat =
              (view.phase === 'PLAYER_TURNS' || view.phase === 'DEALER_TURN') &&
              view.activePlayerIndex === idx;
            const badge = getStatusBadgeInfo(player);
            const hasHiddenCard = player.cards[0] === null;

            return (
              <article
                key={player.id}
                aria-label={`${player.name} seat`}
                className={`flex flex-col justify-between rounded-lg border p-4 transition-colors ${
                  isActiveSeat
                    ? 'border-2 border-[#7C2D36] bg-[#FAF7F2] shadow-sm'
                    : player.isDealer
                      ? 'border-[#B9AA98] bg-[#F4EFE7]'
                      : 'border-[#DDD4C7] bg-[#FAF7F2]'
                }`}
              >
                <div>
                  {/* Seat Header */}
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#E6DED2] pb-2.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {player.type === 'human' ? (
                          <User
                            className="h-4 w-4 shrink-0 text-[#7C2D36]"
                            aria-hidden="true"
                          />
                        ) : (
                          <Bot
                            className="h-4 w-4 shrink-0 text-[#6E4411]"
                            aria-hidden="true"
                          />
                        )}
                        <h3 className="truncate font-serif text-base font-semibold text-[#1E1A18]">
                          {player.name}
                        </h3>
                        {player.isDealer && (
                          <span className="inline-flex items-center gap-1 rounded border border-[#8A5A19] bg-[#FBF4E7] px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-[#6E4411] uppercase">
                            <Crown className="h-3 w-3" aria-hidden="true" />
                            Dealer
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#6B6059] tabular-nums">
                        {player.type === 'bot'
                          ? `${BOT_DIFFICULTY_LABELS[player.difficulty]} Bot`
                          : 'Human'}
                        {isChips
                          ? player.isDealer
                            ? ` · Bankroll ${view.dealerBankroll}`
                            : ` · ${player.balance} chips${
                                player.stake > 0 ? ` · Bet ${player.stake}` : ''
                              }`
                          : ` · ${player.handsWon} wins`}
                      </p>
                    </div>

                    <span
                      className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  {/* Cards Area */}
                  <div className="mt-3 min-h-[116px]">
                    {player.cards.length === 0 ? (
                      <div className="flex h-26 items-center justify-center rounded border border-dashed border-[#D8CEC0] bg-[#F4EFE7]/60 px-3 text-center text-xs text-[#6B6059]">
                        {player.status === 'sat-out'
                          ? 'Sitting out (below minimum stake)'
                          : view.phase === 'BETTING'
                            ? player.isDealer
                              ? 'Holding the bank for this round'
                              : player.stakePlaced
                                ? `Stake locked: ${player.stake} chips`
                                : 'Awaiting stake'
                            : 'No cards dealt yet'}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {player.cards.map((card, cIdx) =>
                          card === null ? (
                            <CardBackTile
                              key={`${player.id}-hidden-${cIdx}`}
                              label={`${player.name}'s face-down initial card`}
                            />
                          ) : (
                            <GameCardTile
                              key={card.id}
                              card={card}
                              texture={cardTexture}
                              size="md"
                              highlight={
                                activeWildEnabled && card.id === activeWildId
                              }
                              isNewlyDrawn={
                                cIdx > 0 && cIdx === player.cards.length - 1
                              }
                            />
                          )
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Seat Footer Totals */}
                <div className="mt-3 flex items-center justify-between border-t border-[#E6DED2] pt-2 text-xs text-[#4A413B] tabular-nums">
                  <span>
                    {player.cards.length === 0
                      ? '0 cards'
                      : `${player.cards.length} ${
                          player.cards.length === 1 ? 'card' : 'cards'
                        }`}
                  </span>
                  <span className="font-mono font-semibold text-[#1E1A18]">
                    {player.cards.length === 0
                      ? '—'
                      : player.visibleTotal !== null
                        ? `Total: ${formatHalfTotal(player.visibleTotal)}`
                        : hasHiddenCard
                          ? player.exposedTotal > 0
                            ? `Shown: ${formatHalfTotal(player.exposedTotal)} + Hidden`
                            : '1 Hidden Card'
                          : '—'}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Recent Chip Transactions (Chips Mode Only) */}
      {isChips && view.transactions.length > 0 && (
        <details className="rounded-lg border border-[#DDD4C7] bg-[#F4EFE7] p-4">
          <summary className="cursor-pointer text-xs font-semibold tracking-wider text-[#524943] uppercase">
            Chip Ledger ({view.transactions.length} entries)
          </summary>
          <ul className="mt-3 max-h-48 space-y-1 overflow-y-auto border-t border-[#DDD4C7] pt-3 text-xs text-[#4A413B] tabular-nums">
            {[...view.transactions]
              .reverse()
              .slice(0, 20)
              .map((tx) => (
                <li key={tx.id}>
                  <span className="font-mono text-[#6B6059]">
                    R{tx.roundNumber} ·
                  </span>{' '}
                  {tx.description}
                </li>
              ))}
          </ul>
        </details>
      )}
    </div>
  );
}
