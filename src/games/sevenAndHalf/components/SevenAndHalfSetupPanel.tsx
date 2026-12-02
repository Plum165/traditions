import { useState } from 'react';
import {
  MultiplayerSetupForm,
  buildDefaultSeats,
} from '../../../components/games/MultiplayerSetupForm';
import type {
  MultiplayerGameMode,
  PlayDirection,
  PlayerSeatConfig,
} from '../../../types/multiplayer';
import type { CardTexture } from '../../../types/playingCard';
import {
  DEFAULT_SEVEN_AND_HALF_RULES,
  WILD_CARD_LABELS,
} from '../engine/cardValues';
import type {
  SevenAndHalfRulesConfig,
  SevenAndHalfSetupConfig,
  WildCardOption,
} from '../engine/types';

interface SevenAndHalfSetupPanelProps {
  initialConfig?: SevenAndHalfSetupConfig;
  cardTexture: CardTexture;
  onChangeCardTexture: (texture: CardTexture) => void;
  onStartGame: (config: SevenAndHalfSetupConfig) => void;
}

const DELAY_OPTIONS = [
  { label: 'Fast (400ms)', value: 400 },
  { label: 'Normal (700ms)', value: 700 },
  { label: 'Deliberate (1.2s)', value: 1200 },
] as const;

const ROUND_LIMIT_OPTIONS: { label: string; value: number | null }[] = [
  { label: 'Unlimited', value: null },
  { label: '5 Rounds', value: 5 },
  { label: '10 Rounds', value: 10 },
  { label: '15 Rounds', value: 15 },
];

const WILD_OPTIONS: WildCardOption[] = ['diamonds-13', 'hearts-7', 'spades-1'];

export function SevenAndHalfSetupPanel({
  initialConfig,
  cardTexture,
  onChangeCardTexture,
  onStartGame,
}: SevenAndHalfSetupPanelProps) {
  const [mode, setMode] = useState<MultiplayerGameMode>(
    initialConfig?.mode ?? 'vs-bots'
  );
  const [direction, setDirection] = useState<PlayDirection>(
    initialConfig?.direction ?? 'anticlockwise'
  );
  const [seats, setSeats] = useState<PlayerSeatConfig[]>(
    initialConfig?.seats ?? buildDefaultSeats('vs-bots', 3, 0, 'normal')
  );
  const [dealerChoice, setDealerChoice] = useState<'random' | number>(
    initialConfig?.initialDealerChoice ?? 1
  );
  const [rules, setRules] = useState<SevenAndHalfRulesConfig>({
    ...DEFAULT_SEVEN_AND_HALF_RULES,
    ...initialConfig?.rules,
    naturalSevenAndHalf: {
      ...DEFAULT_SEVEN_AND_HALF_RULES.naturalSevenAndHalf,
      ...initialConfig?.rules?.naturalSevenAndHalf,
    },
    wildCard: {
      ...DEFAULT_SEVEN_AND_HALF_RULES.wildCard,
      ...initialConfig?.rules?.wildCard,
    },
    pairOfSevens: {
      ...DEFAULT_SEVEN_AND_HALF_RULES.pairOfSevens,
      ...initialConfig?.rules?.pairOfSevens,
    },
  });

  const handleSeatsChange = (nextSeats: PlayerSeatConfig[]) => {
    setSeats(nextSeats);
    if (typeof dealerChoice === 'number' && dealerChoice >= nextSeats.length) {
      setDealerChoice(nextSeats.length - 1);
    }
  };

  const botDescriptions = {
    easy: 'Uses simple thresholds with occasional risky hits or timid stands.',
    normal: 'Tracks exposed table cards and checks single-draw bust probability.',
    hard: 'Calculates exact unseen-deck EV, bust odds, and dealer coverage.',
  };

  return (
    <MultiplayerSetupForm
      title="Set up your game of 7½ (Seven and a Half)"
      description="Uses a 40-card deck (Ace = 1, 2–7 = face value, J/Q/K = ½; all 8s, 9s, and 10s removed). Compete against the dealer to get closest to 7½ without going bust, or hit exact 7½ to take over the bank."
      submitLabel="Start 7½ Session"
      mode={mode}
      onChangeMode={setMode}
      direction={direction}
      onChangeDirection={setDirection}
      seats={seats}
      onChangeSeats={handleSeatsChange}
      cardTexture={cardTexture}
      onChangeCardTexture={onChangeCardTexture}
      showBotDifficulty={true}
      maxPlayers={6}
      dealerSelection={{
        dealerChoice,
        onChangeDealerChoice: setDealerChoice,
      }}
      botDifficultyHint="Bot levels apply whether a bot sits as a non-dealer player or holds the bank as Dealer."
      botDifficultyDescriptions={botDescriptions}
      gameOptionsSlot={
        <fieldset>
          <legend className="text-sm font-semibold text-[#1E1A18]">
            Session Mode (Chips or Casual)
          </legend>
          <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() =>
                setRules((r) => ({ ...r, sessionMode: 'chips' }))
              }
              aria-pressed={rules.sessionMode === 'chips'}
              className={`flex min-h-[64px] flex-col items-start rounded-md border p-3.5 text-left transition-colors ${
                rules.sessionMode === 'chips'
                  ? 'border-[#7C2D36] bg-[#F4EFE7] ring-1 ring-[#7C2D36]'
                  : 'border-[#DDD4C7] bg-[#FAF7F2] hover:bg-[#F4EFE7]/60'
              }`}
            >
              <span className="font-serif text-base font-semibold text-[#1E1A18]">
                Virtual Chips ({rules.playerStartingBalance} / Dealer {rules.dealerStartingBankroll})
              </span>
              <span className="mt-1 text-xs text-[#524943]">
                Place stakes ({rules.minStake}–{rules.maxStake} chips), bust immediately forfeits to Dealer, even-money payouts.
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setRules((r) => ({ ...r, sessionMode: 'casual' }))
              }
              aria-pressed={rules.sessionMode === 'casual'}
              className={`flex min-h-[64px] flex-col items-start rounded-md border p-3.5 text-left transition-colors ${
                rules.sessionMode === 'casual'
                  ? 'border-[#7C2D36] bg-[#F4EFE7] ring-1 ring-[#7C2D36]'
                  : 'border-[#DDD4C7] bg-[#FAF7F2] hover:bg-[#F4EFE7]/60'
              }`}
            >
              <span className="font-serif text-base font-semibold text-[#1E1A18]">
                Casual Rounds (No Betting)
              </span>
              <span className="mt-1 text-xs text-[#524943]">
                Play straight for hand totals, wins, and 7½ dealer takeovers without chip stakes.
              </span>
            </button>
          </div>
        </fieldset>
      }
      extraSettingsTitle="House Rules, Stakes & Experience Options"
      extraSettingsSlot={
        <div className="space-y-5">
          {/* Core Dealer & Tie Rules */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold text-[#1E1A18]">Tie Resolution</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRules((r) => ({ ...r, dealerWinsTies: true }))}
                  aria-pressed={rules.dealerWinsTies}
                  className={`min-h-[44px] rounded border px-2.5 py-1.5 text-xs font-medium ${
                    rules.dealerWinsTies
                      ? 'border-[#7C2D36] bg-[#7C2D36] text-[#FAF7F2]'
                      : 'border-[#C6B8A6] bg-[#FAF7F2] text-[#1E1A18]'
                  }`}
                >
                  Dealer Wins Ties
                </button>
                <button
                  type="button"
                  onClick={() => setRules((r) => ({ ...r, dealerWinsTies: false }))}
                  aria-pressed={!rules.dealerWinsTies}
                  className={`min-h-[44px] rounded border px-2.5 py-1.5 text-xs font-medium ${
                    !rules.dealerWinsTies
                      ? 'border-[#7C2D36] bg-[#7C2D36] text-[#FAF7F2]'
                      : 'border-[#C6B8A6] bg-[#FAF7F2] text-[#1E1A18]'
                  }`}
                >
                  Ties Push (Return)
                </button>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#1E1A18]">Dealer Rotation on 7½</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setRules((r) => ({ ...r, dealerChangesOnSevenAndHalf: true }))
                  }
                  aria-pressed={rules.dealerChangesOnSevenAndHalf}
                  className={`min-h-[44px] rounded border px-2.5 py-1.5 text-xs font-medium ${
                    rules.dealerChangesOnSevenAndHalf
                      ? 'border-[#7C2D36] bg-[#7C2D36] text-[#FAF7F2]'
                      : 'border-[#C6B8A6] bg-[#FAF7F2] text-[#1E1A18]'
                  }`}
                >
                  Takeover on 7½
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setRules((r) => ({ ...r, dealerChangesOnSevenAndHalf: false }))
                  }
                  aria-pressed={!rules.dealerChangesOnSevenAndHalf}
                  className={`min-h-[44px] rounded border px-2.5 py-1.5 text-xs font-medium ${
                    !rules.dealerChangesOnSevenAndHalf
                      ? 'border-[#7C2D36] bg-[#7C2D36] text-[#FAF7F2]'
                      : 'border-[#C6B8A6] bg-[#FAF7F2] text-[#1E1A18]'
                  }`}
                >
                  Fixed Dealer
                </button>
              </div>
            </div>
          </div>

          {/* Chips & Stake Config */}
          {rules.sessionMode === 'chips' && (
            <div className="grid gap-4 border-t border-[#DDD4C7] pt-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-semibold text-[#1E1A18]">Stake Style</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setRules((r) => ({ ...r, stakeMode: 'variable' }))
                    }
                    aria-pressed={rules.stakeMode === 'variable'}
                    className={`min-h-[44px] rounded border px-2.5 py-1.5 text-xs font-medium ${
                      rules.stakeMode === 'variable'
                        ? 'border-[#7C2D36] bg-[#7C2D36] text-[#FAF7F2]'
                        : 'border-[#C6B8A6] bg-[#FAF7F2] text-[#1E1A18]'
                    }`}
                  >
                    Variable ({rules.minStake}–{rules.maxStake})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setRules((r) => ({ ...r, stakeMode: 'fixed' }))
                    }
                    aria-pressed={rules.stakeMode === 'fixed'}
                    className={`min-h-[44px] rounded border px-2.5 py-1.5 text-xs font-medium ${
                      rules.stakeMode === 'fixed'
                        ? 'border-[#7C2D36] bg-[#7C2D36] text-[#FAF7F2]'
                        : 'border-[#C6B8A6] bg-[#FAF7F2] text-[#1E1A18]'
                    }`}
                  >
                    Fixed ({rules.minStake} chips)
                  </button>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-[#1E1A18]">Stake Bounds</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <label className="flex flex-col text-[11px] text-[#524943]">
                    <span>Min Stake</span>
                    <select
                      value={rules.minStake}
                      onChange={(e) => {
                        const nextMin = Number(e.target.value);
                        setRules((r) => ({
                          ...r,
                          minStake: nextMin,
                          maxStake: Math.max(nextMin, r.maxStake),
                        }));
                      }}
                      className="mt-1 min-h-[40px] rounded border border-[#C6B8A6] bg-[#FAF7F2] px-2 text-xs text-[#1E1A18]"
                    >
                      {[5, 10, 15, 20].map((v) => (
                        <option key={`min-${v}`} value={v}>
                          {v} chips
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col text-[11px] text-[#524943]">
                    <span>Max Stake</span>
                    <select
                      value={rules.maxStake}
                      onChange={(e) => {
                        const nextMax = Number(e.target.value);
                        setRules((r) => ({
                          ...r,
                          maxStake: Math.max(r.minStake, nextMax),
                        }));
                      }}
                      className="mt-1 min-h-[40px] rounded border border-[#C6B8A6] bg-[#FAF7F2] px-2 text-xs text-[#1E1A18]"
                    >
                      {[25, 50, 75, 100].map((v) => (
                        <option key={`max-${v}`} value={v}>
                          {v} chips
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* Optional House Variations (Default Disabled) */}
          <div className="space-y-3 border-t border-[#DDD4C7] pt-4">
            <p className="text-xs font-semibold tracking-wider text-[#6B6059] uppercase">
              Optional House Variations (Standard Rules = All Off)
            </p>

            <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded border border-[#DDD4C7] bg-[#FAF7F2] p-3">
              <input
                type="checkbox"
                checked={rules.naturalSevenAndHalf.enabled}
                onChange={(e) =>
                  setRules((r) => ({
                    ...r,
                    naturalSevenAndHalf: {
                      ...r.naturalSevenAndHalf,
                      enabled: e.target.checked,
                    },
                  }))
                }
                className="mt-0.5 h-4 w-4 accent-[#7C2D36]"
              />
              <span className="text-xs leading-relaxed text-[#1E1A18]">
                <strong className="font-semibold">Natural 7½ (7 + Court Card):</strong>{' '}
                Two-card 7½ beats multi-card 7½, pays double (2:1), and takes over the bank.
              </span>
            </label>

            <div className="rounded border border-[#DDD4C7] bg-[#FAF7F2] p-3">
              <label className="flex min-h-[36px] cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={rules.wildCard.enabled}
                  onChange={(e) =>
                    setRules((r) => ({
                      ...r,
                      wildCard: { ...r.wildCard, enabled: e.target.checked },
                    }))
                  }
                  className="mt-0.5 h-4 w-4 accent-[#7C2D36]"
                />
                <span className="text-xs leading-relaxed text-[#1E1A18]">
                  <strong className="font-semibold">Wild Card (Matta):</strong>{' '}
                  Designated card automatically assumes the optimal value (½ or 1–7) without busting when possible.
                </span>
              </label>

              {rules.wildCard.enabled && (
                <div className="mt-2.5 grid gap-2 pl-7 sm:grid-cols-3">
                  {WILD_OPTIONS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() =>
                        setRules((r) => ({
                          ...r,
                          wildCard: { ...r.wildCard, cardKey: option },
                        }))
                      }
                      aria-pressed={rules.wildCard.cardKey === option}
                      className={`min-h-[40px] rounded border px-2 py-1.5 text-xs font-medium ${
                        rules.wildCard.cardKey === option
                          ? 'border-[#7C2D36] bg-[#7C2D36] text-[#FAF7F2]'
                          : 'border-[#C6B8A6] bg-[#F4EFE7] text-[#1E1A18]'
                      }`}
                    >
                      {WILD_CARD_LABELS[option]}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded border border-[#DDD4C7] bg-[#FAF7F2] p-3">
              <input
                type="checkbox"
                checked={rules.pairOfSevens.enabled}
                onChange={(e) =>
                  setRules((r) => ({
                    ...r,
                    pairOfSevens: {
                      ...r.pairOfSevens,
                      enabled: e.target.checked,
                    },
                  }))
                }
                className="mt-0.5 h-4 w-4 accent-[#7C2D36]"
              />
              <span className="text-xs leading-relaxed text-[#1E1A18]">
                <strong className="font-semibold">Pair of Sevens Special Hand:</strong>{' '}
                Holding two 7s counts as a special 7½ standing hand (instead of busting at 14).
              </span>
            </label>
          </div>

          {/* Round Limit, Cut, Delay & Audio */}
          <div className="grid gap-4 border-t border-[#DDD4C7] pt-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold text-[#1E1A18]">Round Limit</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {ROUND_LIMIT_OPTIONS.map((opt) => (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() =>
                      setRules((r) => ({ ...r, roundLimit: opt.value }))
                    }
                    aria-pressed={rules.roundLimit === opt.value}
                    className={`min-h-[40px] rounded border px-2 py-1.5 text-xs font-medium tabular-nums ${
                      rules.roundLimit === opt.value
                        ? 'border-[#7C2D36] bg-[#7C2D36] text-[#FAF7F2]'
                        : 'border-[#C6B8A6] bg-[#FAF7F2] text-[#1E1A18]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#1E1A18]">Deck Cut Before Deal</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setRules((r) => ({ ...r, allowOptionalCut: true }))
                  }
                  aria-pressed={rules.allowOptionalCut}
                  className={`min-h-[40px] rounded border px-2.5 py-1.5 text-xs font-medium ${
                    rules.allowOptionalCut
                      ? 'border-[#7C2D36] bg-[#7C2D36] text-[#FAF7F2]'
                      : 'border-[#C6B8A6] bg-[#FAF7F2] text-[#1E1A18]'
                  }`}
                >
                  Optional Cut On
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setRules((r) => ({ ...r, allowOptionalCut: false }))
                  }
                  aria-pressed={!rules.allowOptionalCut}
                  className={`min-h-[40px] rounded border px-2.5 py-1.5 text-xs font-medium ${
                    !rules.allowOptionalCut
                      ? 'border-[#7C2D36] bg-[#7C2D36] text-[#FAF7F2]'
                      : 'border-[#C6B8A6] bg-[#FAF7F2] text-[#1E1A18]'
                  }`}
                >
                  Deal Directly
                </button>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold text-[#1E1A18]">Bot Thinking Delay</p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {DELAY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      setRules((r) => ({ ...r, botThinkingDelayMs: opt.value }))
                    }
                    aria-pressed={rules.botThinkingDelayMs === opt.value}
                    className={`min-h-[44px] rounded border px-2 py-1.5 text-xs font-medium tabular-nums ${
                      rules.botThinkingDelayMs === opt.value
                        ? 'border-[#7C2D36] bg-[#7C2D36] text-[#FAF7F2]'
                        : 'border-[#C6B8A6] bg-[#FAF7F2] text-[#1E1A18]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#1E1A18]">Sound Effects</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRules((r) => ({ ...r, soundEnabled: true }))}
                  aria-pressed={rules.soundEnabled}
                  className={`min-h-[44px] rounded border px-3 py-1.5 text-xs font-medium ${
                    rules.soundEnabled
                      ? 'border-[#7C2D36] bg-[#7C2D36] text-[#FAF7F2]'
                      : 'border-[#C6B8A6] bg-[#FAF7F2] text-[#1E1A18]'
                  }`}
                >
                  Sound On
                </button>
                <button
                  type="button"
                  onClick={() => setRules((r) => ({ ...r, soundEnabled: false }))}
                  aria-pressed={!rules.soundEnabled}
                  className={`min-h-[44px] rounded border px-3 py-1.5 text-xs font-medium ${
                    !rules.soundEnabled
                      ? 'border-[#7C2D36] bg-[#7C2D36] text-[#FAF7F2]'
                      : 'border-[#C6B8A6] bg-[#FAF7F2] text-[#1E1A18]'
                  }`}
                >
                  Sound Off
                </button>
              </div>
            </div>
          </div>
        </div>
      }
      onSubmitValid={(validatedSeats) =>
        onStartGame({
          mode,
          direction,
          seats: validatedSeats,
          initialDealerChoice: dealerChoice,
          rules,
        })
      }
    />
  );
}
