/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { GoogleGenAI, Type } from "@google/genai";
import { motion, AnimatePresence } from "motion/react";
import confetti from 'canvas-confetti';
import { 
  BookOpen, 
  ChevronRight, 
  CheckCircle2, 
  XCircle, 
  RotateCcw, 
  Trophy,
  ArrowLeft,
  Sparkles,
  Loader2
} from 'lucide-react';

// --- Types ---

type Level = 1 | 2 | 3 | 4 | 5 | 6;

interface Question {
  id: string;
  text: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  topic: string;
}

interface QuizState {
  questions: Question[];
  currentIndex: number;
  score: number;
  isFinished: boolean;
  userAnswers: (string | null)[];
}

// --- Constants ---

const PRIMARY_LEVELS: Level[] = [1, 2, 3, 4, 5, 6];

const GRAMMAR_TOPICS = [
  "Subject-Verb Agreement",
  "Tenses (Present, Past, Future)",
  "Pronouns",
  "Prepositions",
  "Conjunctions",
  "Adjectives & Adverbs",
  "Countable & Uncountable Nouns",
  "Articles (A, An, The)"
];

// --- AI Service ---

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

async function generateQuestions(level: Level, topic?: string): Promise<Question[]> {
  const prompt = `Generate 50 multiple-choice grammar questions for a Singapore Primary ${level} student. 
  ${topic ? `Focus on the topic: ${topic}.` : "Cover various grammar topics suitable for this level."}
  The questions should follow the Singapore MOE English syllabus style.
  Include a clear explanation for each answer.
  Return the result as a JSON array of objects with fields: text, options (array of 4 strings), correctAnswer (must be one of the options), explanation, and topic.`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              text: { type: Type.STRING },
              options: { 
                type: Type.ARRAY, 
                items: { type: Type.STRING } 
              },
              correctAnswer: { type: Type.STRING },
              explanation: { type: Type.STRING },
              topic: { type: Type.STRING }
            },
            required: ["text", "options", "correctAnswer", "explanation", "topic"]
          }
        }
      }
    });

    const data = JSON.parse(response.text || "[]");
    return data.map((q: any, index: number) => ({
      ...q,
      id: `q-${Date.now()}-${index}`
    }));
  } catch (error) {
    console.error("Error generating questions:", error);
    return [];
  }
}

// --- Components ---

export default function App() {
  const [selectedLevel, setSelectedLevel] = useState<Level | null>(null);
  const [loading, setLoading] = useState(false);
  const [quiz, setQuiz] = useState<QuizState | null>(null);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [showExplanation, setShowExplanation] = useState(false);
  const [isShaking, setIsShaking] = useState(false);

  // --- Sound Effects ---
  const playSound = (type: 'correct' | 'wrong') => {
    // Clapping for correct, Error/Thud for wrong
    const correctSound = new Audio('https://assets.mixkit.co/active_storage/sfx/2013/2013-preview.mp3');
    const wrongSound = new Audio('https://assets.mixkit.co/active_storage/sfx/2571/2571-preview.mp3');
    
    // Encouraging voices (using public assets or similar)
    const encouragementSounds = [
      'https://assets.mixkit.co/active_storage/sfx/2013/2013-preview.mp3', // Clapping
      'https://assets.mixkit.co/active_storage/sfx/1435/1435-preview.mp3', // Success chime
    ];
    
    if (type === 'correct') {
      correctSound.play().catch(e => console.log("Audio play blocked", e));
      // Randomly play an additional success chime
      if (Math.random() > 0.5) {
        new Audio(encouragementSounds[1]).play().catch(() => {});
      }
    } else {
      wrongSound.play().catch(e => console.log("Audio play blocked", e));
    }
  };

  const triggerConfetti = () => {
    const duration = 3 * 1000;
    const animationEnd = Date.now() + duration;
    const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 0 };

    const randomInRange = (min: number, max: number) => Math.random() * (max - min) + min;

    const interval: any = setInterval(function() {
      const timeLeft = animationEnd - Date.now();

      if (timeLeft <= 0) {
        return clearInterval(interval);
      }

      const particleCount = 50 * (timeLeft / duration);
      // since particles fall down, start a bit higher than random
      confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 } });
      confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 } });
    }, 250);
  };

  const startQuiz = useCallback(async (level: Level) => {
    setLoading(true);
    setSelectedLevel(level);
    const questions = await generateQuestions(level);
    setQuiz({
      questions,
      currentIndex: 0,
      score: 0,
      isFinished: false,
      userAnswers: new Array(questions.length).fill(null)
    });
    setLoading(false);
  }, []);

  const handleAnswer = (option: string) => {
    if (!quiz || showExplanation) return;
    setSelectedOption(option);
    setShowExplanation(true);

    const isCorrect = option === quiz.questions[quiz.currentIndex].correctAnswer;
    if (isCorrect) {
      setQuiz(prev => prev ? { ...prev, score: prev.score + 1 } : null);
      playSound('correct');
      triggerConfetti();
    } else {
      playSound('wrong');
      setIsShaking(true);
      setTimeout(() => setIsShaking(false), 500);
    }
  };

  const nextQuestion = () => {
    if (!quiz) return;
    setShowExplanation(false);
    setSelectedOption(null);

    if (quiz.currentIndex < quiz.questions.length - 1) {
      setQuiz(prev => prev ? { ...prev, currentIndex: prev.currentIndex + 1 } : null);
    } else {
      setQuiz(prev => prev ? { ...prev, isFinished: true } : null);
    }
  };

  const reset = () => {
    setSelectedLevel(null);
    setQuiz(null);
    setShowExplanation(false);
    setSelectedOption(null);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 font-sans selection:bg-indigo-100">
      {/* Header */}
      <header className="max-w-4xl mx-auto px-6 py-8 flex items-center justify-between">
        <div className="flex items-center gap-3 cursor-pointer" onClick={reset}>
          <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-200">
            <BookOpen className="text-white w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-slate-800">Grammar Quest</h1>
        </div>
        {selectedLevel && (
          <div className="px-4 py-1.5 bg-white border border-slate-200 rounded-full text-sm font-medium text-slate-600 shadow-sm">
            Primary {selectedLevel}
          </div>
        )}
      </header>

      <main className="max-w-2xl mx-auto px-6 pb-20">
        <AnimatePresence mode="wait">
          {!selectedLevel ? (
            <motion.div
              key="landing"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-8"
            >
              <div className="text-center space-y-4">
                <h2 className="text-4xl font-extrabold text-slate-900 tracking-tight">
                  Master English Grammar
                </h2>
                <p className="text-slate-500 text-lg max-w-md mx-auto leading-relaxed">
                  Personalized training for Singapore primary students. Choose your level to begin your journey.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {PRIMARY_LEVELS.map((level) => (
                  <button
                    key={level}
                    onClick={() => startQuiz(level)}
                    className="group relative bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md hover:border-indigo-300 transition-all text-center overflow-hidden"
                  >
                    <div className="absolute top-0 right-0 p-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <ChevronRight className="w-4 h-4 text-indigo-500" />
                    </div>
                    <span className="block text-3xl font-bold text-slate-800 mb-1">P{level}</span>
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Primary {level}</span>
                  </button>
                ))}
              </div>
              
              <div className="pt-8 flex justify-center">
                <div className="flex items-center gap-2 text-slate-400 text-sm">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>Powered by Gemini AI for dynamic learning</span>
                </div>
              </div>
            </motion.div>
          ) : loading ? (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center justify-center py-20 space-y-6"
            >
              <div className="relative">
                <Loader2 className="w-12 h-12 text-indigo-600 animate-spin" />
                <div className="absolute inset-0 blur-xl bg-indigo-400/20 animate-pulse" />
              </div>
              <div className="text-center">
                <p className="text-slate-600 font-medium">Preparing your quest...</p>
                <p className="text-slate-400 text-sm">Generating MOE-aligned questions</p>
              </div>
            </motion.div>
          ) : quiz?.isFinished ? (
            <motion.div
              key="result"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-white p-10 rounded-3xl border border-slate-200 shadow-xl text-center space-y-8"
            >
              <div className="w-20 h-20 bg-amber-100 rounded-full flex items-center justify-center mx-auto">
                <Trophy className="w-10 h-10 text-amber-500" />
              </div>
              <div className="space-y-2">
                <h2 className="text-3xl font-bold text-slate-900">Quest Complete!</h2>
                <p className="text-slate-500">You've finished the Primary {selectedLevel} grammar set.</p>
              </div>
              
              <div className="flex justify-center gap-8 py-4">
                <div className="text-center">
                  <span className="block text-4xl font-black text-indigo-600">{quiz.score}</span>
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Correct</span>
                </div>
                <div className="w-px bg-slate-100" />
                <div className="text-center">
                  <span className="block text-4xl font-black text-slate-300">{quiz.questions.length}</span>
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Total</span>
                </div>
              </div>

              <div className="flex flex-col gap-3">
                <button
                  onClick={() => startQuiz(selectedLevel)}
                  className="w-full py-4 bg-indigo-600 text-white rounded-xl font-bold shadow-lg shadow-indigo-200 hover:bg-indigo-700 transition-colors flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-5 h-5" />
                  Try Another Set
                </button>
                <button
                  onClick={reset}
                  className="w-full py-4 bg-white text-slate-600 border border-slate-200 rounded-xl font-bold hover:bg-slate-50 transition-colors flex items-center justify-center gap-2"
                >
                  <ArrowLeft className="w-5 h-5" />
                  Back to Levels
                </button>
              </div>
            </motion.div>
          ) : quiz ? (
            <motion.div
              key="quiz"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8"
            >
              {/* Progress Bar */}
              <div className="space-y-2">
                <div className="flex justify-between text-xs font-bold text-slate-400 uppercase tracking-wider">
                  <span>Question {quiz.currentIndex + 1} of {quiz.questions.length}</span>
                  <span>{Math.round(((quiz.currentIndex + 1) / quiz.questions.length) * 100)}%</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <motion.div 
                    className="h-full bg-indigo-600"
                    initial={{ width: 0 }}
                    animate={{ width: `${((quiz.currentIndex + 1) / quiz.questions.length) * 100}%` }}
                  />
                </div>
              </div>

              {/* Question Card */}
              <motion.div 
                animate={isShaking ? { x: [-10, 10, -10, 10, 0] } : { x: 0 }}
                transition={{ duration: 0.4 }}
                className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm space-y-8"
              >
                <div className="space-y-4">
                  <span className="inline-block px-3 py-1 bg-indigo-50 text-indigo-600 text-xs font-bold rounded-full uppercase tracking-wider">
                    {quiz.questions[quiz.currentIndex].topic}
                  </span>
                  <h3 className="text-2xl font-bold text-slate-800 leading-tight">
                    {quiz.questions[quiz.currentIndex].text}
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {quiz.questions[quiz.currentIndex].options.map((option, index) => {
                    const isCorrect = option === quiz.questions[quiz.currentIndex].correctAnswer;
                    const isSelected = option === selectedOption;
                    
                    const optionColors = [
                      "bg-blue-50/50 border-blue-100 text-blue-700 hover:border-blue-300 hover:bg-blue-50",
                      "bg-purple-50/50 border-purple-100 text-purple-700 hover:border-purple-300 hover:bg-purple-50",
                      "bg-teal-50/50 border-teal-100 text-teal-700 hover:border-teal-300 hover:bg-teal-50",
                      "bg-amber-50/50 border-amber-100 text-amber-700 hover:border-amber-300 hover:bg-amber-50"
                    ];

                    let buttonClass = "w-full p-5 rounded-2xl border-2 text-left transition-all flex items-center justify-between group ";
                    
                    if (!showExplanation) {
                      buttonClass += optionColors[index % 4] + " font-medium";
                    } else if (isCorrect) {
                      buttonClass += "border-emerald-500 bg-emerald-50 text-emerald-700 font-bold";
                    } else if (isSelected && !isCorrect) {
                      buttonClass += "border-rose-500 bg-rose-50 text-rose-700 font-bold";
                    } else {
                      buttonClass += "border-slate-100 text-slate-300 opacity-50";
                    }

                    return (
                      <button
                        key={option}
                        disabled={showExplanation}
                        onClick={() => handleAnswer(option)}
                        className={buttonClass}
                      >
                        <span>{option}</span>
                        {showExplanation && isCorrect && <CheckCircle2 className="w-5 h-5 text-emerald-500" />}
                        {showExplanation && isSelected && !isCorrect && <XCircle className="w-5 h-5 text-rose-500" />}
                      </button>
                    );
                  })}
                </div>

                <AnimatePresence>
                  {showExplanation && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      className="pt-6 border-t border-slate-100 space-y-4"
                    >
                      <div className="p-4 bg-slate-50 rounded-2xl">
                        <p className="text-sm text-slate-600 leading-relaxed">
                          <span className="font-bold text-slate-800 block mb-1">Explanation:</span>
                          {quiz.questions[quiz.currentIndex].explanation}
                        </p>
                      </div>
                      <button
                        onClick={nextQuestion}
                        className="w-full py-4 bg-slate-900 text-white rounded-xl font-bold hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
                      >
                        {quiz.currentIndex < quiz.questions.length - 1 ? "Next Question" : "Finish Quest"}
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </main>

      {/* Footer */}
      <footer className="fixed bottom-0 left-0 right-0 bg-white/80 backdrop-blur-md border-t border-slate-100 py-4 px-6">
        <div className="max-w-4xl mx-auto flex justify-between items-center text-[10px] font-bold text-slate-400 uppercase tracking-widest">
          <span>© 2026 Grammar Quest SG</span>
          <span>MOE Syllabus Aligned</span>
        </div>
      </footer>
    </div>
  );
}
