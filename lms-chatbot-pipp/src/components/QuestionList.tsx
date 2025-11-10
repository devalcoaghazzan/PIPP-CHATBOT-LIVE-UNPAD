import React, { useState, useCallback, useEffect } from "react";

interface QuestionListProps {
  questions: string[];
  onSelect: (question: string) => void;
  disableShuffle?: boolean;
}

const QuestionList: React.FC<QuestionListProps> = ({ questions, onSelect, disableShuffle }) => {
  const [displayedQuestions, setDisplayedQuestions] = useState<string[]>([]);

  const shuffleQuestions = useCallback(() => {
    if (disableShuffle) {
      setDisplayedQuestions(questions.slice(0, 4));
    } else {
      const shuffled = [...questions].sort(() => Math.random() - 0.5);
      setDisplayedQuestions(shuffled.slice(0, 4));
    }
  }, [questions, disableShuffle]);

  useEffect(() => {
    shuffleQuestions();
  }, [questions, shuffleQuestions]);

  return (
    <div className="pt-3 px-3 border-top mb-0">
      {displayedQuestions.length > 0 ? (
        displayedQuestions.map((question, index) => (
          <button
            key={index}
            className="btn btn-outline-warning w-100 mb-1 text-start text-dark"
            onClick={() => onSelect(question)}
          >
            {question}
          </button>
        ))
      ) : (
        <p className="text-muted">Tidak ada question tersedia.</p>
      )}

      {!disableShuffle && (
        <div className="d-flex justify-content-between align-items-center mt-2">
          <button
            className="btn btn-sm btn-outline-primary"
            onClick={shuffleQuestions}
            disabled={questions.length === 0}
          >
            ↻ Shuffle
          </button>
        </div>
      )}
    </div>
  );
};

export default QuestionList;
