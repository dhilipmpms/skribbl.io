import React from 'react';
import type { GamePhase, WordMode } from '@skribbl/shared';

interface WordBlanksProps {
  phase: GamePhase;
  isDrawer: boolean;
  wordDisplay: string | null;
  wordLengthHint: number | null;
  wordMode: WordMode;
  drawerName: string;
}

export const WordBlanks: React.FC<WordBlanksProps> = ({
  phase,
  isDrawer,
  wordDisplay,
  wordLengthHint,
  wordMode,
  drawerName,
}) => {
  if (phase === 'choosing') {
    return (
      <div className="word-blanks-display">
        <span className="muted-tiny word-blanks-choosing-label">
          {isDrawer ? 'Pick a word to draw!' : `${drawerName} is choosing a word...`}
        </span>
      </div>
    );
  }

  if (phase === 'reveal') {
    return (
      <div className="word-blanks-display word-blanks-reveal">
        <span className="muted-tiny word-blanks-label">The word was</span>
        <span className="word-blanks-text drawer-word">{wordDisplay}</span>
      </div>
    );
  }

  if (phase === 'drawing' && wordDisplay) {
    return (
      <>
        <span className="muted-tiny word-blanks-label">
          {isDrawer
            ? 'Draw this word'
            : wordMode === 'hidden'
              ? 'Hidden length'
              : wordMode === 'two-words'
                ? 'Two words'
                : 'Guess the word'}
        </span>
        <div className="word-blanks-display">
          <span className={`word-blanks-text ${isDrawer ? 'drawer-word' : ''}`}>
            {wordDisplay}
          </span>
          {wordLengthHint !== null && !isDrawer && wordMode !== 'hidden' && (
            <span className="word-len-badge">{wordLengthHint}</span>
          )}
        </div>
      </>
    );
  }

  return null;
};
