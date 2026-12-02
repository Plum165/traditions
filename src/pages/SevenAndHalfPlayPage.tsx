import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { DocumentHead } from '../components/seo/DocumentHead';
import { SevenAndHalfPassDeviceScreen } from '../games/sevenAndHalf/components/SevenAndHalfPassDeviceScreen';
import { SevenAndHalfSetupPanel } from '../games/sevenAndHalf/components/SevenAndHalfSetupPanel';
import { SevenAndHalfTable } from '../games/sevenAndHalf/components/SevenAndHalfTable';
import {
  confirmPassDevice,
  continueAfterReveal,
  createSevenAndHalfGame,
  cutAndDealRound,
  endSession,
  executeBotStep,
  getPublicSevenAndHalfView,
  hit,
  placeStake,
  stand,
  startNextRound,
  type SevenAndHalfGameState,
  type SevenAndHalfSetupConfig,
} from '../games/sevenAndHalf/engine/gameEngine';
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

export function SevenAndHalfPlayPage() {
  const [setupConfig, setSetupConfig] =
    useState<SevenAndHalfSetupConfig | null>(null);
  const [gameState, setGameState] = useState<SevenAndHalfGameState | null>(
    null
  );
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
    prevState: SevenAndHalfGameState | null,
    nextState: SevenAndHalfGameState
  ) => {
    if (!nextState.rules.soundEnabled) return;
    if (nextState.phase === 'SESSION_OVER') {
      playGameTone('victory', true);
      return;
    }
    if (
      prevState &&
      nextState.totalBustsCount > prevState.totalBustsCount
    ) {
      playGameTone('wrong', true);
      return;
    }
    if (nextState.phase === 'ROUND_OVER') {
      playGameTone('correct', true);
      return;
    }
    playGameTone('reveal', true);
  };

  const handleStartGame = (config: SevenAndHalfSetupConfig) => {
    setSetupConfig(config);
    const created = createSevenAndHalfGame(config);
    setGameState(created);
    setErrorMessage(null);
    if (created.rules.soundEnabled) {
      playGameTone('reveal', true);
    }
  };

  const handlePlayAgain = () => {
    if (!setupConfig) return;
    setGameState(createSevenAndHalfGame(setupConfig));
    setErrorMessage(null);
  };

  const handleNewGame = () => {
    setGameState(null);
    setErrorMessage(null);
  };

  const handlePlaceStake = (playerId: string, amount: number) => {
    if (!gameState) return;
    const res = placeStake(gameState, playerId, amount);
    setGameState(res.state);
    setErrorMessage(res.ok ? null : res.error ?? null);
    if (res.ok) {
      playOutcomeAudio(gameState, res.state);
    }
  };

  const handleCutAndDeal = (cutPosition: number | null) => {
    if (!gameState) return;
    const res = cutAndDealRound(gameState, cutPosition);
    setGameState(res.state);
    setErrorMessage(res.ok ? null : res.error ?? null);
    if (res.ok) {
      playOutcomeAudio(gameState, res.state);
    }
  };

  const handleHit = (playerId: string) => {
    if (!gameState) return;
    const res = hit(gameState, playerId);
    setGameState(res.state);
    setErrorMessage(res.ok ? null : res.error ?? null);
    if (res.ok) {
      playOutcomeAudio(gameState, res.state);
    }
  };

  const handleStand = (playerId: string) => {
    if (!gameState) return;
    const res = stand(gameState, playerId);
    setGameState(res.state);
    setErrorMessage(res.ok ? null : res.error ?? null);
    if (res.ok) {
      playOutcomeAudio(gameState, res.state);
    }
  };

  const handleContinueAfterReveal = () => {
    if (!gameState) return;
    const res = continueAfterReveal(gameState);
    setGameState(res.state);
    setErrorMessage(null);
  };

  const handleNextRound = () => {
    if (!gameState) return;
    const res = startNextRound(gameState);
    setGameState(res.state);
    setErrorMessage(res.ok ? null : res.error ?? null);
    if (res.ok) {
      playOutcomeAudio(gameState, res.state);
    }
  };

  const handleEndSession = () => {
    if (!gameState) return;
    const ended = endSession(gameState);
    setGameState(ended);
    setErrorMessage(null);
    if (ended.rules.soundEnabled) {
      playGameTone('victory', true);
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

  // Automate bot stakes, player turns, and dealer turns
  useEffect(() => {
    if (!gameState) return;
    if (gameState.awaitingPassConfirmation || gameState.pendingTurnAdvance) {
      return;
    }

    let shouldRunBot = false;
    let delayMs = gameState.rules.botThinkingDelayMs;

    if (gameState.phase === 'BETTING') {
      const pendingBot = gameState.players.some(
        (p) =>
          p.type === 'bot' &&
          !p.isDealer &&
          p.status !== 'sat-out' &&
          !p.stakePlaced
      );
      if (pendingBot) {
        shouldRunBot = true;
        delayMs = Math.max(250, Math.round(delayMs * 0.55));
      }
    } else if (gameState.phase === 'PLAYER_TURNS') {
      const activeIdx = gameState.turnOrderIndices[gameState.turnCursor];
      const active = gameState.players[activeIdx];
      if (active?.type === 'bot') {
        shouldRunBot = true;
      }
    } else if (gameState.phase === 'DEALER_TURN') {
      const dealer = gameState.players[gameState.dealerIndex];
      if (dealer?.type === 'bot') {
        shouldRunBot = true;
      }
    }

    if (!shouldRunBot) return;

    const timerId = window.setTimeout(() => {
      setGameState((prev) => {
        if (!prev || prev.awaitingPassConfirmation || prev.pendingTurnAdvance) {
          return prev;
        }
        const res = executeBotStep(prev);
        if (res.ok) {
          playOutcomeAudio(prev, res.state);
        }
        return res.state;
      });
    }, delayMs);

    return () => window.clearTimeout(timerId);
  }, [gameState]);

  const view = gameState ? getPublicSevenAndHalfView(gameState) : null;

  return (
    <>
      <DocumentHead
        title="Play 7½ (Seven and a Half) – Interactive Card Game | Our Childhood"
        description="Play 7½ (Seven and a Half) with 2–6 human or bot players, Easy/Normal/Hard AI, Pass and Play privacy, virtual chips or casual mode, dealer takeover, and optional house variations."
      />

      <section className="border-b border-[#DDD4C7] bg-[#F4EFE7]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-4">
            <Link
              to="/games/seven-and-a-half"
              className="inline-flex min-h-[40px] items-center gap-2 text-sm font-medium text-[#524943] hover:text-[#7C2D36]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to 7½ Rules</span>
            </Link>
            <span className="hidden text-[#C6B8A6] sm:inline" aria-hidden="true">
              /
            </span>
            <h1 className="font-serif text-xl font-semibold text-[#1E1A18] sm:text-2xl">
              Play 7½ (Seven and a Half)
            </h1>
          </div>

          <Link
            to="/games/seven-and-a-half#card-values-and-deck"
            className="inline-flex min-h-[40px] items-center justify-center rounded-md border border-[#C6B8A6] bg-[#FAF7F2] px-4 py-2 text-xs font-medium text-[#1E1A18] hover:bg-[#EFE8DC] sm:text-sm"
          >
            Read Full Rules
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-6xl overflow-x-hidden px-3 py-6 sm:px-6 sm:py-10 lg:px-8">
        {!gameState || !view ? (
          <SevenAndHalfSetupPanel
            initialConfig={setupConfig ?? undefined}
            cardTexture={cardTexture}
            onChangeCardTexture={handleCardTextureChange}
            onStartGame={handleStartGame}
          />
        ) : view.awaitingPassConfirmation ? (
          <SevenAndHalfPassDeviceScreen
            view={view}
            onConfirmReady={() => {
              const res = confirmPassDevice(gameState);
              setGameState(res.state);
              setErrorMessage(null);
            }}
          />
        ) : (
          <SevenAndHalfTable
            view={view}
            cardTexture={cardTexture}
            errorMessage={errorMessage}
            onChangeCardTexture={handleCardTextureChange}
            onToggleSound={handleToggleSound}
            onPlaceStake={handlePlaceStake}
            onCutAndDeal={handleCutAndDeal}
            onHit={handleHit}
            onStand={handleStand}
            onContinueAfterReveal={handleContinueAfterReveal}
            onNextRound={handleNextRound}
            onEndSession={handleEndSession}
            onPlayAgain={handlePlayAgain}
            onNewGame={handleNewGame}
          />
        )}
      </section>
    </>
  );
}
