import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { DocumentHead } from '../components/seo/DocumentHead';
import { DonkeyPassDeviceScreen } from '../games/donkey/components/DonkeyPassDeviceScreen';
import { DonkeySetupPanel } from '../games/donkey/components/DonkeySetupPanel';
import { DonkeyTable } from '../games/donkey/components/DonkeyTable';
import {
  confirmPassDevice,
  createDonkeyGame,
  drawFromStock,
  executeBotStep,
  getPublicDonkeyView,
  reactToSneakFreeze,
  resolveReactionTimeout,
  startNextRound,
  submitCardPass,
  triggerSneakFreeze,
  type DonkeyGameState,
  type DonkeySetupConfig,
} from '../games/donkey/engine/gameEngine';
import type { CardTexture } from '../types/playingCard';
import { playGameTone } from '../utils/gameAudio';

const TEXTURE_STORAGE_KEY = 'our-childhood:sevens-card-texture';

function loadInitialCardTexture(): CardTexture {
  try {
    const stored = window.localStorage.getItem(TEXTURE_STORAGE_KEY);
    if (stored === 'classic' || stored === 'archival') {
      return stored;
    }
  } catch {
    // Ignore storage errors
  }
  return 'archival';
}

export function DonkeyPlayPage() {
  const [setupConfig, setSetupConfig] = useState<DonkeySetupConfig | null>(
    null
  );
  const [gameState, setGameState] = useState<DonkeyGameState | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cardTexture, setCardTexture] = useState<CardTexture>(
    loadInitialCardTexture
  );

  const handleCardTextureChange = (texture: CardTexture) => {
    setCardTexture(texture);
    try {
      window.localStorage.setItem(TEXTURE_STORAGE_KEY, texture);
    } catch {
      // Ignore storage errors
    }
  };

  const playOutcomeAudio = (
    prevPhase: DonkeyGameState['phase'] | null,
    nextState: DonkeyGameState
  ) => {
    if (!nextState.rules.soundEnabled) return;
    if (nextState.phase === 'GAME_OVER' && prevPhase !== 'GAME_OVER') {
      playGameTone('victory', true);
      return;
    }
    if (nextState.phase === 'ROUND_OVER' && prevPhase !== 'ROUND_OVER') {
      playGameTone(
        nextState.lastRoundSummary?.twoPlayerSaved ? 'correct' : 'wrong',
        true
      );
      return;
    }
    if (nextState.phase === 'SNEAK_FREEZE' && prevPhase !== 'SNEAK_FREEZE') {
      playGameTone('correct', true);
      return;
    }
    playGameTone('reveal', true);
  };

  const handleStartGame = (config: DonkeySetupConfig) => {
    setSetupConfig(config);
    const created = createDonkeyGame(config);
    setGameState(created);
    setErrorMessage(null);
    if (created.rules.soundEnabled) {
      playGameTone('reveal', true);
    }
  };

  const handlePlayAgain = () => {
    if (!setupConfig) return;
    const created = createDonkeyGame(setupConfig);
    setGameState(created);
    setErrorMessage(null);
  };

  const handleNewGame = () => {
    setGameState(null);
    setErrorMessage(null);
  };

  const handleDrawFromStock = (playerId: string) => {
    if (!gameState) return;
    const res = drawFromStock(gameState, playerId);
    setGameState(res.state);
    setErrorMessage(res.ok ? null : res.error ?? null);
    if (res.ok) {
      playOutcomeAudio(gameState.phase, res.state);
    }
  };

  const handleSubmitPass = (playerId: string, cardId: string) => {
    if (!gameState) return;
    const res = submitCardPass(gameState, playerId, cardId);
    setGameState(res.state);
    setErrorMessage(res.ok ? null : res.error ?? null);
    if (res.ok) {
      playOutcomeAudio(gameState.phase, res.state);
    }
  };

  const handleTriggerSneakFreeze = (playerId: string) => {
    if (!gameState) return;
    const res = triggerSneakFreeze(gameState, playerId, Date.now());
    setGameState(res.state);
    setErrorMessage(res.ok ? null : res.error ?? null);
    if (res.ok) {
      playOutcomeAudio(gameState.phase, res.state);
    }
  };

  const handleReactSneakFreeze = (playerId: string) => {
    if (!gameState) return;
    const res = reactToSneakFreeze(gameState, playerId, Date.now());
    setGameState(res.state);
    setErrorMessage(res.ok ? null : res.error ?? null);
    if (res.ok) {
      playOutcomeAudio(gameState.phase, res.state);
    }
  };

  const handleStartNextRound = () => {
    if (!gameState) return;
    const res = startNextRound(gameState);
    setGameState(res.state);
    setErrorMessage(res.ok ? null : res.error ?? null);
    if (res.ok) {
      playOutcomeAudio(gameState.phase, res.state);
    }
  };

  const handleToggleSound = () => {
    if (!gameState) return;
    setGameState((prev) =>
      prev
        ? {
            ...prev,
            rules: { ...prev.rules, soundEnabled: !prev.rules.soundEnabled },
          }
        : prev
    );
  };

  // Drive automated Bot passing steps during PASSING
  useEffect(() => {
    if (!gameState) return;
    if (gameState.phase !== 'PASSING' || gameState.awaitingPassConfirmation) {
      return;
    }

    const active = gameState.players[gameState.activePlayerIndex];
    if (!active || active.type !== 'bot') return;

    const timerId = window.setTimeout(() => {
      setGameState((prev) => {
        if (!prev || prev.phase !== 'PASSING' || prev.awaitingPassConfirmation) {
          return prev;
        }
        const res = executeBotStep(prev, Math.random, Date.now());
        if (res.ok) {
          playOutcomeAudio(prev.phase, res.state);
        }
        return res.state;
      });
    }, gameState.rules.botThinkingDelayMs);

    return () => window.clearTimeout(timerId);
  }, [gameState]);

  // Drive automated Bot Sneak Freeze reactions & master reaction window timeout
  useEffect(() => {
    if (!gameState || gameState.phase !== 'SNEAK_FREEZE' || !gameState.sneakFreeze) {
      return;
    }

    const freeze = gameState.sneakFreeze;
    const timers: number[] = [];
    const now = Date.now();

    for (const planned of freeze.plannedBotReactions) {
      if (!planned.willReact) continue;
      const alreadyReacted = freeze.reactions.some(
        (r) => r.playerId === planned.playerId
      );
      if (alreadyReacted) continue;

      const targetTimeMs = freeze.startedAtMs + planned.delayMs;
      const remainingMs = Math.max(15, targetTimeMs - now);

      const id = window.setTimeout(() => {
        setGameState((prev) => {
          if (!prev || prev.phase !== 'SNEAK_FREEZE' || !prev.sneakFreeze) {
            return prev;
          }
          const res = reactToSneakFreeze(
            prev,
            planned.playerId,
            prev.sneakFreeze.startedAtMs + planned.delayMs
          );
          if (res.ok) {
            playOutcomeAudio(prev.phase, res.state);
          }
          return res.state;
        });
      }, remainingMs);

      timers.push(id);
    }

    const masterTimeoutRemaining = Math.max(
      25,
      freeze.startedAtMs + freeze.windowMs - now + 40
    );
    const masterId = window.setTimeout(() => {
      setGameState((prev) => {
        if (!prev || prev.phase !== 'SNEAK_FREEZE') {
          return prev;
        }
        const res = resolveReactionTimeout(prev);
        if (res.ok) {
          playOutcomeAudio(prev.phase, res.state);
        }
        return res.state;
      });
    }, masterTimeoutRemaining);
    timers.push(masterId);

    return () => {
      for (const timerId of timers) {
        window.clearTimeout(timerId);
      }
    };
  }, [gameState]);

  const view = gameState ? getPublicDonkeyView(gameState) : null;

  return (
    <>
      <DocumentHead
        title="Play Donkey – Interactive Card Game | Our Childhood"
        description="Play Donkey with 2–4 human or bot players, Four of a Kind or Same Suit matching rules, 2-player and 3–4 player passing chains, Sneak Freeze reaction challenges, and D-O-N-K-E-Y letter tracking."
      />

      <section className="border-b border-[#DDD4C7] bg-[#F4EFE7]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-4">
            <Link
              to="/games/donkey"
              className="inline-flex min-h-[40px] items-center gap-2 text-sm font-medium text-[#524943] hover:text-[#7C2D36]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Donkey Rules</span>
            </Link>
            <span className="hidden text-[#C6B8A6] sm:inline" aria-hidden="true">
              /
            </span>
            <h1 className="font-serif text-xl font-semibold text-[#1E1A18] sm:text-2xl">
              Play Donkey
            </h1>
          </div>

          <Link
            to="/games/donkey#how-to-play"
            className="inline-flex min-h-[40px] items-center justify-center rounded-md border border-[#C6B8A6] bg-[#FAF7F2] px-4 py-2 text-xs font-medium text-[#1E1A18] hover:bg-[#EFE8DC] sm:text-sm"
          >
            Read Full Rules
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-6xl overflow-x-hidden px-3 py-6 sm:px-6 sm:py-10 lg:px-8">
        {!gameState || !view ? (
          <DonkeySetupPanel
            initialConfig={setupConfig ?? undefined}
            cardTexture={cardTexture}
            onChangeCardTexture={handleCardTextureChange}
            onStartGame={handleStartGame}
          />
        ) : view.awaitingPassConfirmation ? (
          <DonkeyPassDeviceScreen
            view={view}
            onConfirmReady={() => {
              const res = confirmPassDevice(gameState);
              setGameState(res.state);
              setErrorMessage(null);
            }}
          />
        ) : (
          <DonkeyTable
            view={view}
            cardTexture={cardTexture}
            errorMessage={errorMessage}
            onChangeCardTexture={handleCardTextureChange}
            onToggleSound={handleToggleSound}
            onDrawFromStock={handleDrawFromStock}
            onSubmitPass={handleSubmitPass}
            onTriggerSneakFreeze={handleTriggerSneakFreeze}
            onReactSneakFreeze={handleReactSneakFreeze}
            onStartNextRound={handleStartNextRound}
            onPlayAgain={handlePlayAgain}
            onNewGame={handleNewGame}
          />
        )}
      </section>
    </>
  );
}
