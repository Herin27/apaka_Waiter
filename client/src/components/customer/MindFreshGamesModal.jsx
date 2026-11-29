import { useState } from 'react';
import { Gamepad2, RotateCcw, Sparkles, X } from 'lucide-react';
import { Button, Card } from '../ui';
import { cn } from '../../utils/cn';

const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function checkWinner(board) {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  if (board.every(Boolean)) return 'DRAW';
  return null;
}

export default function MindFreshGamesModal({ open, onClose }) {
  const [gameTab, setGameTab] = useState('ttt');
  const [board, setBoard] = useState(Array(9).fill(null));
  const [tttScore, setTttScore] = useState({ you: 0, chef: 0 });
  const winner = checkWinner(board);

  const [targetIdx, setTargetIdx] = useState(() => Math.floor(Math.random() * 9));
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);

  if (!open) return null;

  const resetTtt = () => setBoard(Array(9).fill(null));

  const handleCellClick = (idx) => {
    if (board[idx] || winner) return;
    const next = [...board];
    next[idx] = 'X';
    const wAfterYou = checkWinner(next);
    if (wAfterYou) {
      setBoard(next);
      if (wAfterYou === 'X') setTttScore((s) => ({ ...s, you: s.you + 1 }));
      return;
    }

    const emptyIndices = next.map((v, i) => (v ? null : i)).filter((v) => v !== null);
    if (emptyIndices.length > 0) {
      const aiPick = emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
      next[aiPick] = 'O';
      const wAfterChef = checkWinner(next);
      if (wAfterChef === 'O') {
        setTttScore((s) => ({ ...s, chef: s.chef + 1 }));
      }
    }
    setBoard(next);
  };

  const handleGridTap = (idx) => {
    if (idx === targetIdx) {
      setHits((h) => h + 1);
      let nextPos = Math.floor(Math.random() * 9);
      if (nextPos === targetIdx) nextPos = (targetIdx + 1) % 9;
      setTargetIdx(nextPos);
    } else {
      setMisses((m) => m + 1);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <Card glow className="max-w-md w-full p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between border-b border-border-subtle pb-3">
          <div className="flex items-center gap-2">
            <Gamepad2 className="h-5 w-5 text-accent" />
            <div>
              <h3 className="text-sm font-extrabold text-white">Mind-Fresh Lounge Games</h3>
              <p className="text-[11px] text-zinc-400">Play while the kitchen prepares your order</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-400 hover:text-white p-1 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setGameTab('ttt')}
            className={cn(
              'flex-1 rounded-xl py-2 font-bold cursor-pointer',
              gameTab === 'ttt' ? 'bg-accent text-white' : 'bg-surface-2 text-zinc-400'
            )}
          >
            Tic-Tac-Toe vs Chef
          </button>
          <button
            type="button"
            onClick={() => setGameTab('reflex')}
            className={cn(
              'flex-1 rounded-xl py-2 font-bold cursor-pointer',
              gameTab === 'reflex' ? 'bg-accent text-white' : 'bg-surface-2 text-zinc-400'
            )}
          >
            Quick Tap Reflex
          </button>
        </div>

        {gameTab === 'ttt' ? (
          <div className="space-y-3 text-center">
            <div className="flex justify-around rounded-xl bg-surface-2 py-2 font-bold">
              <span className="text-accent">You (X): {tttScore.you}</span>
              <span className="text-zinc-300">Chef (O): {tttScore.chef}</span>
            </div>

            <div className="grid grid-cols-3 gap-2 max-w-[230px] mx-auto">
              {board.map((cell, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleCellClick(idx)}
                  className="h-16 rounded-2xl bg-surface-2 hover:bg-surface-3 border border-border-subtle text-xl font-black text-white flex items-center justify-center cursor-pointer"
                >
                  <span className={cell === 'X' ? 'text-accent' : 'text-emerald-400'}>
                    {cell || ''}
                  </span>
                </button>
              ))}
            </div>

            <div className="min-h-[24px] font-bold">
              {winner === 'X' && <span className="text-emerald-400">You beat the Chef!</span>}
              {winner === 'O' && <span className="text-amber-300">Chef won this round!</span>}
              {winner === 'DRAW' && <span className="text-zinc-300">It&apos;s a draw!</span>}
            </div>

            <Button size="sm" variant="secondary" onClick={resetTtt} className="w-full">
              <RotateCcw className="h-3.5 w-3.5" />
              Play Again
            </Button>
          </div>
        ) : (
          <div className="space-y-3 text-center">
            <div className="flex justify-around rounded-xl bg-surface-2 py-2 font-bold">
              <span className="text-emerald-400">Hits: {hits}</span>
              <span className="text-zinc-400">Misses: {misses}</span>
            </div>
            <p className="text-zinc-400">Tap the glowing star badge as fast as you can!</p>
            <div className="grid grid-cols-3 gap-2 max-w-[230px] mx-auto">
              {Array.from({ length: 9 }).map((_, idx) => {
                const isTarget = idx === targetIdx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleGridTap(idx)}
                    className={cn(
                      'h-16 rounded-2xl border font-extrabold text-base flex items-center justify-center cursor-pointer transition',
                      isTarget
                        ? 'bg-accent text-white border-accent shadow-orange-glow scale-[1.02]'
                        : 'bg-surface-2 border-border-subtle text-zinc-600'
                    )}
                  >
                    {isTarget ? <Sparkles className="h-5 w-5" /> : '•'}
                  </button>
                );
              })}
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setHits(0);
                setMisses(0);
              }}
              className="w-full"
            >
              Reset Score
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
