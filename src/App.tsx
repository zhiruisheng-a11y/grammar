/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { GoogleGenAI, Type } from "@google/genai";
import { motion, AnimatePresence } from "motion/react";
import confetti from 'canvas-confetti';
import { 
  Home,
  ArrowLeft,
  ChevronRight, 
  RotateCcw, 
  Trophy,
  Sparkles,
  Loader2,
  Volume2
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
  results: (boolean | null)[];
}

// --- Constants ---

const PRIMARY_LEVELS: Level[] = [1, 2, 3, 4, 5, 6];

// --- AI Service ---

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

async function generateBatch(level: Level, count: number, difficulty: string): Promise<Question[]> {
  const prompt = `Generate ${count} ${difficulty} multiple-choice grammar questions for a Singapore Primary ${level} student.
  The questions must strictly follow the Singapore MOE English Paper 2 (Grammar MCQ) format.
  
  Difficulty Level: ${difficulty}
  - If "Foundational": Focus on basic rules and common usage.
  - If "Intermediate": Introduce more complex structures and common pitfalls.
  - If "Advanced": Target high-difficulty areas, specifically PSLE (Primary School Leaving Examination) standard.
  - If "Challenge": Target the most tricky, exam-level questions with subtle distinctions.

  Focus on areas like:
  - Subject-Verb Agreement
  - Tenses (including Perfect Tenses)
  - Relative Pronouns
  - Phrasal Verbs
  - Synthesis & Transformation related grammar
  - Prepositions and conjunctions
  
  Include a clear, pedagogical explanation for each answer.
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
    return data;
  } catch (error) {
    console.error("Error generating batch:", error);
    return [];
  }
}

async function generateQuestions(level: Level): Promise<Question[]> {
  // Parallelize generation into 5 batches of 10 questions with increasing difficulty
  const batchSize = 10;
  const difficulties = [
    "Foundational (Easy)",
    "Intermediate (Medium)",
    "Advanced (Hard)",
    "PSLE Standard (Very Hard)",
    "PSLE Mastery (Challenge)"
  ];
  
  try {
    const batchPromises = difficulties.map(diff => generateBatch(level, batchSize, diff));
    const results = await Promise.all(batchPromises);
    
    const allQuestions = results.flat().map((q: any, index: number) => ({
      ...q,
      id: `q-${Date.now()}-${index}`
    }));

    return allQuestions;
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

  // --- Feedback ---
  const speak = (text: string) => {
    const msg = new SpeechSynthesisUtterance();
    msg.text = text;
    msg.lang = 'en-US';
    window.speechSynthesis.speak(msg);
  };

  const playSound = (type: 'correct' | 'wrong') => {
    const correctSound = new Audio('https://assets.mixkit.co/active_storage/sfx/2013/2013-preview.mp3');
    const wrongSound = new Audio('https://assets.mixkit.co/active_storage/sfx/2571/2571-preview.mp3');
    
    if (type === 'correct') {
      correctSound.play().catch(() => {});
      speak("Correct! Well done!");
    } else {
      wrongSound.play().catch(() => {});
      speak("Oh no, try again next time.");
    }
  };

  const triggerConfetti = () => {
    confetti({
      particleCount: 150,
      spread: 70,
      origin: { y: 0.6 },
      colors: ['#FF69B4', '#FFB6C1', '#1E90FF', '#3CB371', '#FFD700']
    });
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
      results: new Array(questions.length).fill(null)
    });
    setLoading(false);
  }, []);

  const handleAnswer = (option: string) => {
    if (!quiz || showExplanation) return;
    setSelectedOption(option);
    setShowExplanation(true);

    const isCorrect = option === quiz.questions[quiz.currentIndex].correctAnswer;
    
    setQuiz(prev => {
      if (!prev) return null;
      const newResults = [...prev.results];
      newResults[prev.currentIndex] = isCorrect;
      return {
        ...prev,
        score: isCorrect ? prev.score + 1 : prev.score,
        results: newResults
      };
    });

    if (isCorrect) {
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
      triggerConfetti();
      speak(`Great job! You finished the quest with a score of ${quiz.score + (selectedOption === quiz.questions[quiz.currentIndex].correctAnswer ? 1 : 0)} out of ${quiz.questions.length}`);
    }
  };

  const reset = () => {
    setSelectedLevel(null);
    setQuiz(null);
    setShowExplanation(false);
    setSelectedOption(null);
  };

  const optionColors = [
    "bg-[#FF7F50] shadow-[#E67348]", // Coral
    "bg-[#9370DB] shadow-[#8465C5]", // Purple
    "bg-[#3CB371] shadow-[#36A165]", // Green
    "bg-[#1E90FF] shadow-[#1B82E6]"  // Blue
  ];

  return (
    <div className="min-h-screen bg-[#FFF0F5] font-['Comic_Sans_MS','Chalkboard_SE',cursive,sans-serif] flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-[700px] p-8 md:p-12 rounded-[40px] border-[10px] border-[#FF69B4] shadow-[0_20px_0_#FFB6C1] text-center relative overflow-hidden">
        
        <AnimatePresence mode="wait">
          {!selectedLevel ? (
            <motion.div
              key="landing"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="space-y-8"
            >
              <div className="space-y-2">
                <h1 className="text-[#FF69B4] text-5xl md:text-6xl font-bold drop-shadow-[3px_3px_0_#FFB6C1] mb-2">
                  🏆 PSLE Mastery
                </h1>
                <p className="text-[#FF69B4] text-2xl font-bold opacity-80 italic">Grammar Quest SG</p>
              </div>
              <p className="text-slate-400 text-xl font-bold">Targeting Exam-Level Excellence!</p>
              
              <div className="grid grid-cols-2 gap-6 mt-8">
                {PRIMARY_LEVELS.map((level, idx) => (
                  <button
                    key={level}
                    onClick={() => startQuiz(level)}
                    className={`
                      p-6 text-3xl font-bold text-white rounded-[25px] shadow-[0_10px_0_rgba(0,0,0,0.1)]
                      active:translate-y-1 active:shadow-[0_5px_0_rgba(0,0,0,0.1)] transition-all
                      ${idx === 0 ? 'bg-[#FF7F50]' : ''}
                      ${idx === 1 ? 'bg-[#FFD700] !text-[#8B4513]' : ''}
                      ${idx === 2 ? 'bg-[#3CB371]' : ''}
                      ${idx === 3 ? 'bg-[#1E90FF]' : ''}
                      ${idx === 4 ? 'bg-[#9370DB]' : ''}
                      ${idx === 5 ? 'bg-[#FF1493]' : ''}
                    `}
                  >
                    P{level}
                  </button>
                ))}
              </div>
              <div className="pt-4 flex justify-center items-center gap-2 text-[#FF69B4] font-bold">
                <Sparkles className="w-5 h-5" />
                <span>50 Questions per Level!</span>
              </div>
            </motion.div>
          ) : loading ? (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="py-10 space-y-6"
            >
              <div className="flex justify-start">
                <button 
                  onClick={reset}
                  className="flex items-center gap-2 text-[#FF69B4] font-bold hover:scale-105 transition-transform"
                >
                  <ArrowLeft className="w-6 h-6" />
                  <span>Back</span>
                </button>
              </div>
              <Loader2 className="w-16 h-16 text-[#FF69B4] animate-spin mx-auto" />
              <div className="space-y-2">
                <p className="text-2xl font-bold text-[#FF69B4]">Simulating PSLE Exam...</p>
                <p className="text-slate-400 font-bold">Generating 50 High-Difficulty Questions</p>
              </div>
            </motion.div>
          ) : quiz?.isFinished ? (
            <motion.div
              key="result"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-8"
            >
              <h1 className="text-[#FF69B4] text-5xl font-bold drop-shadow-[3px_3px_0_#FFB6C1]">🎉 Finished!</h1>
              <div className="py-8 space-y-6">
                <Trophy className="w-24 h-24 text-amber-400 mx-auto mb-4 drop-shadow-lg" />
                <p className="text-4xl font-bold text-slate-700">
                  You got {quiz.score} / {quiz.questions.length}!
                </p>
                
                <div className="grid grid-cols-1 gap-2 max-w-sm mx-auto text-left">
                  {[
                    { label: "Foundational", range: [0, 10] },
                    { label: "Intermediate", range: [10, 20] },
                    { label: "Advanced", range: [20, 30] },
                    { label: "PSLE Standard", range: [30, 40] },
                    { label: "PSLE Mastery", range: [40, 50] }
                  ].map(s => {
                    const sectionResults = quiz.results.slice(s.range[0], s.range[1]);
                    const correct = sectionResults.filter(r => r === true).length;
                    const total = sectionResults.length;
                    const percentage = Math.round((correct / total) * 100);
                    
                    return (
                      <div key={s.label} className="flex justify-between items-center bg-slate-50 p-3 rounded-xl border border-slate-100">
                        <span className="font-bold text-slate-600">{s.label}</span>
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-bold text-slate-400">{correct}/{total}</span>
                          <span className={`text-sm font-bold px-2 py-1 rounded-lg ${percentage >= 80 ? 'bg-green-100 text-green-600' : percentage >= 50 ? 'bg-yellow-100 text-yellow-600' : 'bg-red-100 text-red-600'}`}>
                            {percentage}%
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="flex flex-col gap-4">
                <button
                  onClick={() => startQuiz(selectedLevel!)}
                  className="bg-[#FF69B4] text-white px-12 py-5 text-2xl font-bold rounded-full shadow-[0_10px_0_#D14D91] active:translate-y-1 active:shadow-[0_5px_0_#D14D91] transition-all flex items-center justify-center gap-3 mx-auto"
                >
                  <RotateCcw className="w-8 h-8" />
                  Try Again
                </button>
                <button
                  onClick={reset}
                  className="bg-white text-[#FF69B4] border-4 border-[#FF69B4] px-12 py-5 text-2xl font-bold rounded-full shadow-[0_10px_0_#FFB6C1] active:translate-y-1 active:shadow-[0_5px_0_#FFB6C1] transition-all flex items-center justify-center gap-3 mx-auto"
                >
                  <Home className="w-8 h-8" />
                  Back to Home
                </button>
              </div>
            </motion.div>
          ) : quiz ? (
            <motion.div
              key="quiz"
              animate={isShaking ? { x: [-15, 15, -15, 15, 0] } : { x: 0 }}
              transition={{ duration: 0.4 }}
              className="space-y-8"
            >
              <div className="flex justify-between items-center mb-4">
                <div className="flex gap-4">
                  <button 
                    onClick={reset} 
                    className="flex items-center gap-2 bg-[#FFF0F5] px-4 py-2 rounded-2xl text-[#FF69B4] font-bold hover:scale-105 transition-transform"
                    title="Back to Levels"
                  >
                    <ArrowLeft className="w-6 h-6" />
                    <span>Back</span>
                  </button>
                  <button 
                    onClick={reset} 
                    className="flex items-center gap-2 bg-[#FFF0F5] px-4 py-2 rounded-2xl text-[#FF69B4] font-bold hover:scale-105 transition-transform"
                    title="Home"
                  >
                    <Home className="w-6 h-6" />
                    <span>Home</span>
                  </button>
                </div>
                <div className="bg-[#FFF0F5] px-6 py-2 rounded-full text-[#FF69B4] font-bold text-xl">
                  Primary {selectedLevel}
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex justify-between items-center text-sm font-bold text-[#FFB6C1] uppercase tracking-widest">
                  <div className="flex flex-col items-start">
                    <span>Question {quiz.currentIndex + 1} / {quiz.questions.length}</span>
                    <span className="text-[10px] text-slate-400 mt-1">
                      Difficulty: {
                        quiz.currentIndex < 10 ? "Foundational" :
                        quiz.currentIndex < 20 ? "Intermediate" :
                        quiz.currentIndex < 30 ? "Advanced" :
                        quiz.currentIndex < 40 ? "PSLE Standard" : "PSLE Mastery"
                      }
                    </span>
                  </div>
                  <div className="flex flex-col items-end">
                    <span>Score: {quiz.score}</span>
                    <span className="text-[10px] text-slate-400 mt-1">Accuracy: {Math.round((quiz.score / (quiz.results.filter(r => r !== null).length || 1)) * 100)}%</span>
                  </div>
                </div>
                
                {/* Visual Progress Tracker (50 Dots) */}
                <div className="flex flex-wrap gap-1 justify-center">
                  {quiz.results.map((res, i) => {
                    const isCurrent = i === quiz.currentIndex;
                    let dotClass = "bg-slate-200";
                    if (res === true) dotClass = "bg-[#3CB371]";
                    else if (res === false) dotClass = "bg-[#FF4500]";
                    else if (isCurrent) dotClass = "bg-[#FF69B4] animate-pulse scale-125 ring-2 ring-[#FFB6C1]";

                    return (
                      <div 
                        key={i} 
                        className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${dotClass}`}
                        title={`Question ${i + 1}`}
                      />
                    );
                  })}
                </div>

                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <motion.div 
                    className="h-full bg-[#FF69B4]"
                    initial={{ width: 0 }}
                    animate={{ width: `${((quiz.currentIndex + 1) / quiz.questions.length) * 100}%` }}
                  />
                </div>
              </div>

              <h2 className="text-3xl md:text-4xl font-bold text-slate-800 leading-tight min-h-[120px] flex items-center justify-center">
                {quiz.questions[quiz.currentIndex].text}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {quiz.questions[quiz.currentIndex].options.map((option, idx) => {
                  const isCorrect = option === quiz.questions[quiz.currentIndex].correctAnswer;
                  const isSelected = option === selectedOption;
                  
                  let stateClass = "";
                  if (showExplanation) {
                    if (isCorrect) stateClass = "!bg-[#3CB371] !shadow-[#36A165] scale-105 z-10";
                    else if (isSelected) stateClass = "!bg-[#FF4500] !shadow-[#D13900] opacity-50";
                    else stateClass = "opacity-30 grayscale";
                  }

                  return (
                    <button
                      key={option}
                      disabled={showExplanation}
                      onClick={() => handleAnswer(option)}
                      className={`
                        p-6 text-2xl font-bold text-white rounded-[20px] shadow-[0_8px_0_rgba(0,0,0,0.1)]
                        transition-all active:translate-y-1 active:shadow-[0_4px_0_rgba(0,0,0,0.1)]
                        ${optionColors[idx % 4]} ${stateClass}
                      `}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>

              <AnimatePresence>
                {showExplanation && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-6"
                  >
                    <div className="text-2xl font-bold" style={{ color: selectedOption === quiz.questions[quiz.currentIndex].correctAnswer ? '#3CB371' : '#FF4500' }}>
                      {selectedOption === quiz.questions[quiz.currentIndex].correctAnswer ? "✅ Correct! Well done!" : `❌ Oops! The answer is: ${quiz.questions[quiz.currentIndex].correctAnswer}`}
                    </div>
                    <div className="p-6 bg-slate-50 rounded-3xl text-lg text-slate-600 font-bold leading-relaxed border-2 border-slate-100">
                      {quiz.questions[quiz.currentIndex].explanation}
                    </div>
                    <button
                      onClick={nextQuestion}
                      className="bg-[#FF69B4] text-white px-10 py-4 text-2xl font-bold rounded-full shadow-[0_8px_0_#D14D91] active:translate-y-1 active:shadow-[0_4px_0_#D14D91] transition-all flex items-center justify-center gap-2 mx-auto"
                    >
                      {quiz.currentIndex < quiz.questions.length - 1 ? "Next Question ➔" : "Finish Quest ➔"}
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}
