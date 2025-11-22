
export enum IeltsPart {
  Part1 = "Part 1",
  Part2_3 = "Part 2 & 3"
}

export interface WordTranslation {
  word: string;
  pos: string; // Part of speech (e.g., n., v., adj.)
  ipa: string;
  definition: string;
  translation: string;
}

export interface LearningPoint {
  text: string;        // The word, phrase, or pattern
  subText?: string;    // IPA for words, or grammar label (now includes POS)
  definition: string;  // English definition/explanation
  translation: string; // Chinese translation
  example?: string;    // Example sentence
  exampleTranslation?: string; // Example translation
}

export interface SampleAnswer {
  title: string; // e.g., "Band 7.0: Clear & Accurate"
  english: string;
  chinese: string;
  vocabHighlights: LearningPoint[];
  phraseHighlights: LearningPoint[];
  patternHighlights: LearningPoint[];
}

export interface GeneratedResponse {
  sampleAnswers: SampleAnswer[]; // Multiple versions
  examinerTip: string; // Now includes Strategy + Tip (in Chinese)
  cueCard?: string; // Specifically for Part 2 prompt
}

// Changed from union type to string to allow dynamic categories
export type TopicCategory = string;

export interface Topic {
  id: string;
  name: string;
  icon: string; // Emoji or lucide icon name
  category: TopicCategory;
  isCustom?: boolean; // Flag to identify user-added topics
}

export interface QuestionData {
  id: string;
  text: string;
  translation?: string; // Added translation field
  part: IeltsPart;
  subPart?: 'Cue Card' | 'Follow Up'; // For Part 2/3 distinction
}

export interface SavedAnswer {
  id: string; // Unique ID (usually matches question ID)
  timestamp: number;
  question: QuestionData;
  answerData: GeneratedResponse;
  part: IeltsPart;
  topicName: string;
}

export interface Correction {
  original: string;
  correction: string;
  reason: string; // Explanation in Chinese
}

export interface PracticeFeedback {
  estimatedBand: string;
  overallComment: string; // In Chinese
  corrections: Correction[];
  betterVersion: string; // A polished native version of what the user said
}

export interface MockExamTurn {
  id: string;
  role: 'examiner' | 'user';
  text: string;
  audioUrl?: string; // If user recorded audio
  feedback?: PracticeFeedback; // Feedback is attached to USER turns
  stage: 'intro' | 'part1' | 'part2' | 'part3' | 'end';
}

export interface OverallFeedback {
  band: string;
  fluency: string;
  vocabulary: string;
  grammar: string;
  pronunciation: string;
  comment: string;
}

export interface MockExamSession {
  id: string;
  timestamp: number;
  turns: MockExamTurn[];
  overallFeedback?: OverallFeedback;
}

export type LoadingState = 'idle' | 'generating_questions' | 'generating_answer' | 'error' | 'simulating_examiner';

// Add global definitions for Web Speech API
declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}
