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
import { DEFAULT_DONKEY_RULES } from '../engine/gameEngine';
import type {
  DonkeyMatchingRule,
  DonkeyRulesConfig,
  DonkeySetupConfig,
} from '../engine/types';

interface DonkeySetupPanelProps {
  initialConfig?: DonkeySetupConfig;
  cardTexture: CardTexture;
  onChangeCardTexture: (texture: CardTexture) => void;
  onStartGame: (config: DonkeySetupConfig) => void;
}

const REACTION_WINDOW_OPTIONS = [
  { label: 'Fast (3s)', value: 3000 },
  { label: 'Standard (5s)', value: 5000 },
  { label: 'Relaxed (7s)', value: 7000 },
] as const;

const BOT_PACE_OPTIONS = [
  { label: 'Fast (400ms)', value: 400 },
  { label: 'Normal (650ms)', value: 650 },
  { label: 'Deliberate (1.1s)', value: 1100 },
] as const;

const ANIMATION_OPTIONS = [
  { label: 'Snappy (150ms)', value: 150 },
  { label: 'Smooth (250ms)', value: 250 },
] as const;

export function DonkeySetupPanel({
  initialConfig,
  cardTexture,
  onChangeCardTexture,
  onStartGame,
}: DonkeySetupPanelProps) {
  const [mode, setMode] = useState<MultiplayerGameMode>(
    initialConfig?.mode ?? 'vs-bots'
  );
  const [direction, setDirection] = useState<PlayDirection>(
    initialConfig?.direction ?? 'clockwise'
  );
  const [seats, setSeats] = useState<PlayerSeatConfig[]>(
    initialConfig?.seats ?? buildDefaultSeats('vs-bots', 4, 0, 'normal')
  );
  const [rules, setRules] = useState<DonkeyRulesConfig>({
    ...DEFAULT_DONKEY_RULES,
    ...initialConfig?.rules,
  });

  const handleMatchingRuleChange = (matchingRule: DonkeyMatchingRule) => {
    setRules((prev) => ({ ...prev, matchingRule }));
  };

  const botDescriptions = {
    easy: 'Passes casually and reacts slower (around 900–1600ms) with occasional delayed noticing.',
    normal: 'Tracks immediate pairs/suits, avoids feeding obvious matches, and reacts steadily (550–1000ms).',
    hard: 'Remembers passed and discarded cards to block opponents and reacts rapidly (300–650ms).',
  };

  return (
    <MultiplayerSetupForm
      title="Set up your game of Donkey"
      description="Uses one standard 52-card deck (no Jokers) with 4 cards dealt to each player. Draw from the stock, pass one card face-down along the table, and watch closely for a Sneak Freeze—the last player to place their hand down earns a letter from D-O-N-K-E-Y."
      submitLabel="Deal Round 1"
      mode={mode}
      onChangeMode={setMode}
      direction={direction}
      onChangeDirection={setDirection}
      seats={seats}
      onChangeSeats={setSeats}
      cardTexture={cardTexture}
      onChangeCardTexture={onChangeCardTexture}
      showBotDifficulty={true}
      maxPlayers={4}
      botDifficultyHint="Bot difficulty scales both card-passing strategy and Sneak Freeze reaction speed."
      botDifficultyDescriptions={botDescriptions}
      gameOptionsSlot={
        <fieldset>
          <legend className="text-sm font-semibold text-[#1E1A18]">
            Winning Set Rule
          </legend>
          <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => handleMatchingRuleChange('four-of-a-kind')}
              aria-pressed={rules.matchingRule === 'four-of-a-kind'}
              className={`flex min-h-[68px] flex-col items-start rounded-md border p-3.5 text-left transition-colors ${
                rules.matchingRule === 'four-of-a-kind'
                  ? 'border-[#7C2D36] bg-[#F4EFE7] ring-1 ring-[#7C2D36]'
                  : 'border-[#DDD4C7] bg-[#FAF7F2] hover:bg-[#F4EFE7]/60'
              }`}
            >
              <span className="font-serif text-base font-semibold text-[#1E1A18]">
                Four of a Kind (Standard)
              </span>
              <span className="mt-1 text-xs text-[#524943]">
                Collect four cards of the exact same rank (e.g., four Kings or four 7s).
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleMatchingRuleChange('same-suit')}
              aria-pressed={rules.matchingRule === 'same-suit'}
              className={`flex min-h-[68px] flex-col items-start rounded-md border p-3.5 text-left transition-colors ${
                rules.matchingRule === 'same-suit'
                  ? 'border-[#7C2D36] bg-[#F4EFE7] ring-1 ring-[#7C2D36]'
                  : 'border-[#DDD4C7] bg-[#FAF7F2] hover:bg-[#F4EFE7]/60'
              }`}
            >
              <span className="font-serif text-base font-semibold text-[#1E1A18]">
                Four of the Same Suit (House Rule)
              </span>
              <span className="mt-1 text-xs text-[#524943]">
                Collect any four cards sharing the same suit (e.g., four Hearts or four Spades).
              </span>
            </button>
          </div>
        </fieldset>
      }
      extraSettingsTitle="Reaction Timing, Bot Pace & Audio Options"
      extraSettingsSlot={
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold text-[#1E1A18]">
                Sneak Freeze Reaction Window
              </p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {REACTION_WINDOW_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      setRules((prev) => ({
                        ...prev,
                        reactionWindowMs: opt.value,
                      }))
                    }
                    aria-pressed={rules.reactionWindowMs === opt.value}
                    className={`min-h-[44px] rounded border px-2 py-1.5 text-xs font-medium tabular-nums ${
                      rules.reactionWindowMs === opt.value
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
              <p className="text-xs font-semibold text-[#1E1A18]">
                Bot Passing Speed
              </p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {BOT_PACE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      setRules((prev) => ({
                        ...prev,
                        botThinkingDelayMs: opt.value,
                      }))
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
          </div>

          <div className="grid gap-4 border-t border-[#DDD4C7] pt-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold text-[#1E1A18]">
                Animation Pace
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {ANIMATION_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      setRules((prev) => ({
                        ...prev,
                        animationSpeedMs: opt.value,
                      }))
                    }
                    aria-pressed={rules.animationSpeedMs === opt.value}
                    className={`min-h-[44px] rounded border px-2.5 py-1.5 text-xs font-medium tabular-nums ${
                      rules.animationSpeedMs === opt.value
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
              <p className="text-xs font-semibold text-[#1E1A18]">
                Sound Effects
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setRules((prev) => ({ ...prev, soundEnabled: true }))
                  }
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
                  onClick={() =>
                    setRules((prev) => ({ ...prev, soundEnabled: false }))
                  }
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
          rules,
        })
      }
    />
  );
}
