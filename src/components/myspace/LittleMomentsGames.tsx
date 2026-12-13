import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Leaf,
  RotateCcw,
  Sparkles,
  Sprout,
  Star,
  Sun,
  Waves,
  XCircle,
} from 'lucide-react';
import {
  createInitialMemoryMatchState,
  createInitialTicTacToeState,
  flipMemoryCard,
  playTicTacToeRoundTurn,
  resolveMemoryMismatch,
  type MemoryMatchState,
  type MemorySymbolId,
  type TicTacToeState,
} from '../../engine/littleMomentsGames.ts';
import type { FeedbackType, OpportunityCategory } from '../../types/models.ts';

interface SharedGameProps {
  initiallyStarted?: boolean;
  onStartGame: (activityName: string) => void;
  onCompleteGame: (activityName: string, durationMinutes: number) => void;
  onExitGame: (activityName: string) => void;
  onSubmitPostPlayFeedback?: (
    feedbackType: FeedbackType,
    category: OpportunityCategory,
    note: string,
  ) => void;
}

function PostPlayFeedbackStrip({
  feedbackDone,
  onChoose,
}: {
  feedbackDone: string | null;
  onChoose: (type: FeedbackType, label: string) => void;
}) {
  if (feedbackDone) {
    return (
      <div className="rounded-2xl border border-[#C6D8C9] bg-[#EBF2EC] px-4 py-2.5 text-xs text-[#254A42]">
        Thanks—noted &ldquo;{feedbackDone}&rdquo;. Future play invitations will adapt gently.
      </div>
    );
  }

  return (
    <div className="w-full max-w-md rounded-2xl border border-[#E4DFD3] bg-white p-3.5 space-y-2 text-left">
      <div className="text-[11px] font-medium text-[#4D6C65]">
        Optional check-in — how did this little break feel?
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => onChoose('helpful', 'I enjoyed this')}
          className="rounded-xl border border-[#C6D8C9] bg-[#EBF2EC]/70 px-3 py-1.5 text-xs font-medium text-[#254A42] hover:bg-[#EBF2EC]"
        >
          I enjoyed this
        </button>
        <button
          type="button"
          onClick={() => onChoose('not_helpful', 'Not for me')}
          className="rounded-xl border border-[#E8C9B5] bg-[#F9EFE8]/80 px-3 py-1.5 text-xs font-medium text-[#6B3B2B] hover:bg-[#F9EFE8]"
        >
          Not for me
        </button>
        <button
          type="button"
          onClick={() => onChoose('not_now', 'Maybe another time')}
          className="rounded-xl border border-[#D8D1C4] bg-[#F7F5EF] px-3 py-1.5 text-xs font-medium text-[#4D6C65] hover:bg-[#EFECE5]"
        >
          Maybe another time
        </button>
        <button
          type="button"
          onClick={() => onChoose('remind_less', 'Fewer invitations like this')}
          className="rounded-xl border border-[#D8D1C4] bg-[#F7F5EF] px-3 py-1.5 text-xs font-medium text-[#4D6C65] hover:bg-[#EFECE5]"
        >
          Fewer invitations like this
        </button>
      </div>
    </div>
  );
}

export function TicTacToeGame({
  initiallyStarted = false,
  onStartGame,
  onCompleteGame,
  onExitGame,
  onSubmitPostPlayFeedback,
}: SharedGameProps) {
  const [gameState, setGameState] = useState<TicTacToeState>(() =>
    createInitialTicTacToeState(),
  );
  const [hasStartedRound, setHasStartedRound] = useState(initiallyStarted);
  const [hasCompletedRound, setHasCompletedRound] = useState(false);
  const [feedbackDone, setFeedbackDone] = useState<string | null>(null);

  const ensureStarted = () => {
    if (!hasStartedRound) {
      setHasStartedRound(true);
      onStartGame('tic-tac-toe');
    }
  };

  const handleCellClick = (index: number) => {
    if (gameState.winner !== null || gameState.board[index] !== null) return;
    ensureStarted();
    const next = playTicTacToeRoundTurn(gameState, index);
    setGameState(next);
    if (next.winner !== null && !hasCompletedRound) {
      setHasCompletedRound(true);
      onCompleteGame('tic-tac-toe', 1);
    }
  };

  const handleRestart = () => {
    setGameState(createInitialTicTacToeState());
    setHasStartedRound(false);
    setHasCompletedRound(false);
    setFeedbackDone(null);
  };

  const handleManualComplete = () => {
    ensureStarted();
    if (!hasCompletedRound) {
      setHasCompletedRound(true);
      onCompleteGame('tic-tac-toe', 1);
    }
  };

  const statusText =
    gameState.winner === 'X'
      ? 'Nice round—you lined up three in a row.'
      : gameState.winner === 'O'
        ? 'ATTUNE lined up three this round. Play again or step away anytime.'
        : gameState.winner === 'draw'
          ? 'A balanced draw—all squares filled calmly.'
          : 'Your move (X). ATTUNE responds gently as O.';

  return (
    <section
      aria-label="Tic-Tac-Toe interactive game"
      className="rounded-3xl border border-[#C6D8C9] bg-[#FCFBF8] p-5 sm:p-7 shadow-xs flex flex-col items-center text-center space-y-4"
    >
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF2EC] px-3 py-1 text-xs font-medium text-[#254A42]">
          <Sparkles className="h-3 w-3" aria-hidden="true" />
          <span>Little Moments • Tic-Tac-Toe</span>
        </span>
        <p className="text-xs text-[#4D6C65]" aria-live="polite">
          {statusText}
        </p>
      </div>

      <div
        role="grid"
        aria-label="Tic-Tac-Toe 3 by 3 board"
        className="grid grid-cols-3 gap-2.5 w-full max-w-[240px]"
      >
        {gameState.board.map((cell, idx) => {
          const row = Math.floor(idx / 3) + 1;
          const col = (idx % 3) + 1;
          const isWinSquare = gameState.winningLine?.includes(idx) ?? false;
          return (
            <button
              key={idx}
              type="button"
              disabled={cell !== null || gameState.winner !== null}
              aria-label={`Row ${row} Column ${col}${cell ? `: ${cell}` : ', empty'}`}
              onClick={() => handleCellClick(idx)}
              className={`aspect-square rounded-2xl border text-2xl font-bold transition flex items-center justify-center ${
                isWinSquare
                  ? 'border-[#254A42] bg-[#EBF2EC] text-[#254A42]'
                  : cell === 'X'
                    ? 'border-[#C6D8C9] bg-white text-[#254A42]'
                    : cell === 'O'
                      ? 'border-[#E8C9B5] bg-[#F9EFE8] text-[#8B4C38]'
                      : 'border-[#D8D1C4] bg-white hover:bg-[#F3EFE6] text-[#254A42]'
              }`}
            >
              {cell ?? ''}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={handleRestart}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4CEC0] bg-white px-3.5 py-2 text-xs font-medium text-[#254A42] hover:bg-[#F7F5EF]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Play again</span>
        </button>
        {!hasCompletedRound && (
          <button
            type="button"
            onClick={handleManualComplete}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#254A42] px-4 py-2 text-xs font-semibold text-[#F7F5EF] hover:bg-[#1B3832]"
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Mark Complete</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onExitGame('tic-tac-toe')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4CEC0] bg-white px-3.5 py-2 text-xs font-medium text-[#4D6C65] hover:bg-[#F9EFE8]"
        >
          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Leave for now</span>
        </button>
      </div>

      {(hasCompletedRound || gameState.winner !== null) && onSubmitPostPlayFeedback && (
        <PostPlayFeedbackStrip
          feedbackDone={feedbackDone}
          onChoose={(type, label) => {
            setFeedbackDone(label);
            onSubmitPostPlayFeedback(type, 'little_moments', label);
          }}
        />
      )}
    </section>
  );
}

function renderMemoryIcon(symbolId: MemorySymbolId) {
  const cls = 'h-5 w-5';
  switch (symbolId) {
    case 'leaf':
      return <Leaf className={cls} aria-hidden="true" />;
    case 'sun':
      return <Sun className={cls} aria-hidden="true" />;
    case 'wave':
      return <Waves className={cls} aria-hidden="true" />;
    case 'cloud':
      return <Cloud className={cls} aria-hidden="true" />;
    case 'star':
      return <Star className={cls} aria-hidden="true" />;
    case 'sprout':
      return <Sprout className={cls} aria-hidden="true" />;
  }
}

export function MemoryMatchGame({
  initiallyStarted = false,
  onStartGame,
  onCompleteGame,
  onExitGame,
  onSubmitPostPlayFeedback,
}: SharedGameProps) {
  const [gameState, setGameState] = useState<MemoryMatchState>(() =>
    createInitialMemoryMatchState(),
  );
  const [hasStartedRound, setHasStartedRound] = useState(initiallyStarted);
  const [hasCompletedRound, setHasCompletedRound] = useState(false);
  const [feedbackDone, setFeedbackDone] = useState<string | null>(null);
  const mismatchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (mismatchTimerRef.current !== null) {
        window.clearTimeout(mismatchTimerRef.current);
      }
    };
  }, []);

  const clearPendingFlipBack = () => {
    if (mismatchTimerRef.current !== null) {
      window.clearTimeout(mismatchTimerRef.current);
      mismatchTimerRef.current = null;
    }
  };

  const ensureStarted = () => {
    if (!hasStartedRound) {
      setHasStartedRound(true);
      onStartGame('memory match');
    }
  };

  const handleCardClick = (index: number) => {
    clearPendingFlipBack();
    ensureStarted();
    const next = flipMemoryCard(gameState, index);
    setGameState(next);

    if (next.mismatchPending) {
      mismatchTimerRef.current = window.setTimeout(() => {
        setGameState((curr) => resolveMemoryMismatch(curr));
        mismatchTimerRef.current = null;
      }, 650);
    }

    if (next.completed && !hasCompletedRound) {
      setHasCompletedRound(true);
      onCompleteGame('memory match', 2);
    }
  };

  const handleRestart = () => {
    clearPendingFlipBack();
    setGameState(createInitialMemoryMatchState());
    setHasStartedRound(false);
    setHasCompletedRound(false);
    setFeedbackDone(null);
  };

  const handleManualComplete = () => {
    ensureStarted();
    if (!hasCompletedRound) {
      setHasCompletedRound(true);
      onCompleteGame('memory match', 2);
    }
  };

  const matchedPairs = gameState.matchedIndices.length / 2;

  return (
    <section
      aria-label="Memory Match interactive game"
      className="rounded-3xl border border-[#DCD8EC] bg-[#FCFBF8] p-5 sm:p-7 shadow-xs flex flex-col items-center text-center space-y-4"
    >
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1 rounded-full bg-[#F3F1FA] px-3 py-1 text-xs font-medium text-[#254A42]">
          <Sparkles className="h-3 w-3" aria-hidden="true" />
          <span>Little Moments • Memory Match</span>
        </span>
        <p className="text-xs text-[#4D6C65]" aria-live="polite">
          {gameState.completed
            ? `All 6 calm pairs matched in ${gameState.turns} turns.`
            : `Turn over two cards at your own pace (${matchedPairs} of 6 pairs matched).`}
        </p>
      </div>

      <div
        role="grid"
        aria-label="Memory Match 4 by 3 card grid"
        className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 w-full max-w-sm"
      >
        {gameState.cards.map((card, idx) => {
          const isMatched = gameState.matchedIndices.includes(idx);
          const isFlipped = gameState.flippedIndices.includes(idx);
          const isFaceUp = isMatched || isFlipped;
          return (
            <button
              key={card.id}
              type="button"
              disabled={isMatched || gameState.completed}
              aria-label={isFaceUp ? `Card ${idx + 1}: ${card.label}` : `Card ${idx + 1}, face down`}
              aria-pressed={isFaceUp}
              onClick={() => handleCardClick(idx)}
              className={`min-h-[68px] rounded-2xl border px-2 py-2.5 transition flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                isMatched
                  ? 'border-[#C6D8C9] bg-[#EBF2EC] text-[#254A42]'
                  : isFlipped
                    ? 'border-[#254A42] bg-white text-[#254A42]'
                    : 'border-[#D8D1C4] bg-[#F3EFE6] text-[#4D6C65] hover:bg-[#EAE4D7]'
              }`}
            >
              {isFaceUp ? (
                <>
                  {renderMemoryIcon(card.symbolId)}
                  <span>{card.label}</span>
                </>
              ) : (
                <span className="text-base" aria-hidden="true">
                  •
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={handleRestart}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4CEC0] bg-white px-3.5 py-2 text-xs font-medium text-[#254A42] hover:bg-[#F7F5EF]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Shuffle new deck</span>
        </button>
        {!hasCompletedRound && (
          <button
            type="button"
            onClick={handleManualComplete}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#254A42] px-4 py-2 text-xs font-semibold text-[#F7F5EF] hover:bg-[#1B3832]"
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Mark Complete</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onExitGame('memory match')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4CEC0] bg-white px-3.5 py-2 text-xs font-medium text-[#4D6C65] hover:bg-[#F9EFE8]"
        >
          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Leave for now</span>
        </button>
      </div>

      {(hasCompletedRound || gameState.completed) && onSubmitPostPlayFeedback && (
        <PostPlayFeedbackStrip
          feedbackDone={feedbackDone}
          onChoose={(type, label) => {
            setFeedbackDone(label);
            onSubmitPostPlayFeedback(type, 'little_moments', label);
          }}
        />
      )}
    </section>
  );
}
