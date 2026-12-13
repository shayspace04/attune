import type { LittleMomentGameKey } from '../types/models.ts';

export const LITTLE_MOMENTS_TOPICS: readonly string[] = [
  'tic-tac-toe',
  'tic tac toe',
  'memory match',
  'memory game',
  'card match',
  'little moments',
  'light-hearted break',
  'light-hearted game',
  'lighthearted break',
  'lighthearted activity',
  'playful break',
  'play break',
  'interactive game',
  'quick game',
  'short game',
  'non-conversational',
];

/**
 * Shared classifier identifying whether a goal, activity name, or extracted topic
 * corresponds to ATTUNE's Little Moments interactive play category.
 */
export function isLittleMomentsTopic(value: string | null | undefined): boolean {
  if (!value) return false;
  const lower = value.toLowerCase();
  return (
    LITTLE_MOMENTS_TOPICS.some((t) => lower.includes(t)) ||
    /\b(tic[\s-]?tac[\s-]?toe|memory\s*(match|game)|card\s*match|play\s*break|playful|light[- ]?hearted|non[- ]?conversational|quick\s*game)\b/i.test(
      lower,
    )
  );
}

export function normalizeLittleMomentActivity(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const lower = raw.toLowerCase().trim();
  if (/tic[\s-]?tac[\s-]?toe|noughts|\bxo\b/i.test(lower)) return 'tic-tac-toe';
  if (/memory|card\s*match/i.test(lower)) return 'memory match';
  if (/play|light[- ]?hearted|non[- ]?conversational|game|little\s*moments/i.test(lower)) {
    return 'light-hearted game';
  }
  return null;
}

export function resolveGameKeyFromHint(hint: string | null | undefined): LittleMomentGameKey | null {
  if (!hint) return null;
  const lower = hint.toLowerCase();
  if (/memory|card/i.test(lower)) return 'memory_match';
  if (/tic|tac|\bxo\b/i.test(lower)) return 'tic_tac_toe';
  if (isLittleMomentsTopic(lower)) return 'tic_tac_toe';
  return null;
}

// ============================================================================
// Game 1: Tic-Tac-Toe (Human 'X' vs Deterministic Opponent 'O')
// ============================================================================

export type TicTacToeMark = 'X' | 'O';
export type TicTacToeCell = TicTacToeMark | null;
export type TicTacToeWinner = TicTacToeMark | 'draw' | null;

export interface TicTacToeState {
  board: TicTacToeCell[];
  winner: TicTacToeWinner;
  winningLine: number[] | null;
  movesPlayed: number;
}

const WIN_LINES: readonly [number, number, number][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function createInitialTicTacToeState(): TicTacToeState {
  return {
    board: Array<TicTacToeCell>(9).fill(null),
    winner: null,
    winningLine: null,
    movesPlayed: 0,
  };
}

export function checkTicTacToeWinner(board: readonly TicTacToeCell[]): {
  winner: TicTacToeWinner;
  winningLine: number[] | null;
} {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    const mark = board[a];
    if (mark && mark === board[b] && mark === board[c]) {
      return { winner: mark, winningLine: [...line] };
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { winner: 'draw', winningLine: null };
  }
  return { winner: null, winningLine: null };
}

/**
 * Deterministic opponent move selection for Tic-Tac-Toe ('O'):
 * 1. Take immediate winning 'O' square.
 * 2. Block immediate winning 'X' square.
 * 3. Prefer center (4), then open corners, then open edges.
 */
export function chooseDeterministicBotMove(board: readonly TicTacToeCell[]): number | null {
  const openIndices: number[] = [];
  for (let i = 0; i < 9; i++) {
    if (board[i] === null) openIndices.push(i);
  }
  if (openIndices.length === 0) return null;

  // 1. Win if possible
  for (const idx of openIndices) {
    const test = [...board];
    test[idx] = 'O';
    if (checkTicTacToeWinner(test).winner === 'O') return idx;
  }

  // 2. Block player win
  for (const idx of openIndices) {
    const test = [...board];
    test[idx] = 'X';
    if (checkTicTacToeWinner(test).winner === 'X') return idx;
  }

  // 3. Deterministic positional preference
  for (const preferred of [4, 0, 2, 6, 8, 1, 3, 5, 7]) {
    if (board[preferred] === null) return preferred;
  }

  return openIndices[0];
}

export function playTicTacToeRoundTurn(
  state: TicTacToeState,
  playerCellIndex: number,
): TicTacToeState {
  if (
    state.winner !== null ||
    playerCellIndex < 0 ||
    playerCellIndex >= 9 ||
    state.board[playerCellIndex] !== null
  ) {
    return state;
  }

  const nextBoard = [...state.board];
  nextBoard[playerCellIndex] = 'X';
  let moves = state.movesPlayed + 1;

  const afterPlayer = checkTicTacToeWinner(nextBoard);
  if (afterPlayer.winner !== null) {
    return {
      board: nextBoard,
      winner: afterPlayer.winner,
      winningLine: afterPlayer.winningLine,
      movesPlayed: moves,
    };
  }

  const botIndex = chooseDeterministicBotMove(nextBoard);
  if (botIndex !== null) {
    nextBoard[botIndex] = 'O';
    moves += 1;
  }

  const afterBot = checkTicTacToeWinner(nextBoard);
  return {
    board: nextBoard,
    winner: afterBot.winner,
    winningLine: afterBot.winningLine,
    movesPlayed: moves,
  };
}

// ============================================================================
// Game 2: Memory Match (Shuffled 6-Pair Gentle Card Deck)
// ============================================================================

export type MemorySymbolId = 'leaf' | 'sun' | 'wave' | 'cloud' | 'star' | 'sprout';

export interface MemoryCard {
  id: string;
  symbolId: MemorySymbolId;
  label: string;
}

export interface MemoryMatchState {
  cards: MemoryCard[];
  flippedIndices: number[];
  matchedIndices: number[];
  turns: number;
  mismatchPending: boolean;
  completed: boolean;
}

const MEMORY_SYMBOLS: ReadonlyArray<{ symbolId: MemorySymbolId; label: string }> = [
  { symbolId: 'leaf', label: 'Oak leaf' },
  { symbolId: 'sun', label: 'Warm sun' },
  { symbolId: 'wave', label: 'Calm wave' },
  { symbolId: 'cloud', label: 'Soft cloud' },
  { symbolId: 'star', label: 'Evening star' },
  { symbolId: 'sprout', label: 'Green sprout' },
];

export function createMemoryDeck(randomFn: () => number = Math.random): MemoryCard[] {
  const deck: MemoryCard[] = [];
  for (const sym of MEMORY_SYMBOLS) {
    deck.push({ id: `${sym.symbolId}_a`, symbolId: sym.symbolId, label: sym.label });
    deck.push({ id: `${sym.symbolId}_b`, symbolId: sym.symbolId, label: sym.label });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(randomFn() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

export function createInitialMemoryMatchState(
  randomFn: () => number = Math.random,
): MemoryMatchState {
  return {
    cards: createMemoryDeck(randomFn),
    flippedIndices: [],
    matchedIndices: [],
    turns: 0,
    mismatchPending: false,
    completed: false,
  };
}

export function resolveMemoryMismatch(state: MemoryMatchState): MemoryMatchState {
  if (!state.mismatchPending) return state;
  return {
    ...state,
    flippedIndices: [],
    mismatchPending: false,
  };
}

export function flipMemoryCard(
  currentState: MemoryMatchState,
  cardIndex: number,
): MemoryMatchState {
  const base = currentState.mismatchPending
    ? resolveMemoryMismatch(currentState)
    : currentState;

  if (
    base.completed ||
    cardIndex < 0 ||
    cardIndex >= base.cards.length ||
    base.flippedIndices.includes(cardIndex) ||
    base.matchedIndices.includes(cardIndex) ||
    base.flippedIndices.length >= 2
  ) {
    return base;
  }

  const nextFlipped = [...base.flippedIndices, cardIndex];
  if (nextFlipped.length < 2) {
    return {
      ...base,
      flippedIndices: nextFlipped,
    };
  }

  const [firstIdx, secondIdx] = nextFlipped;
  const firstCard = base.cards[firstIdx];
  const secondCard = base.cards[secondIdx];
  const nextTurns = base.turns + 1;

  if (firstCard.symbolId === secondCard.symbolId) {
    const nextMatched = [...base.matchedIndices, firstIdx, secondIdx];
    const completed = nextMatched.length === base.cards.length;
    return {
      ...base,
      flippedIndices: [],
      matchedIndices: nextMatched,
      turns: nextTurns,
      mismatchPending: false,
      completed,
    };
  }

  return {
    ...base,
    flippedIndices: nextFlipped,
    turns: nextTurns,
    mismatchPending: true,
    completed: false,
  };
}
