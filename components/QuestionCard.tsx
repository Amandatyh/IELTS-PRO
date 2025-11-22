import React, { useState } from 'react';
import { QuestionData } from '../types';
import { MessageCircle, Volume2, Loader2, StopCircle, Languages, ListChecks } from 'lucide-react';
import { generateSpeech } from '../services/geminiService';
import { useAudioPlayer } from '../hooks/useAudioPlayer';

interface QuestionCardProps {
  question: QuestionData;
  isActive: boolean;
}

export const QuestionCard: React.FC<QuestionCardProps> = ({ question, isActive }) => {
  const { playAudio, stopAudio, isPlaying } = useAudioPlayer();
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [showTranslation, setShowTranslation] = useState(false);

  const handlePlayAudio = async (e: React.MouseEvent) => {
    e.stopPropagation();
    
    if (isPlaying) {
      stopAudio();
      return;
    }

    setIsLoadingAudio(true);
    try {
      // Using 'Puck' as the "Examiner" voice
      const audioData = await generateSpeech(question.text, 'Puck');
      await playAudio(audioData);
    } catch (error) {
      console.error("Failed to play audio:", error);
      alert("Could not generate audio. Please try again.");
    } finally {
      setIsLoadingAudio(false);
    }
  };

  const toggleTranslation = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowTranslation(!showTranslation);
  };

  // Parse Cue Card Text to separate "You should say" bullets
  const renderQuestionText = () => {
    if (question.subPart !== 'Cue Card') {
      return <h4 className="text-lg font-medium text-gray-800 font-serif leading-relaxed">{question.text}</h4>;
    }

    // Attempt to split by common cues for Part 2
    // Handles "You should say:" or simply split by newlines if provided by AI
    const splitKeyword = "You should say";
    const parts = question.text.split(new RegExp(`${splitKeyword}:?`, 'i'));

    if (parts.length < 2) {
      // Fallback if format isn't detected
      return <h4 className="text-lg font-medium text-gray-800 font-serif leading-relaxed whitespace-pre-wrap">{question.text}</h4>;
    }

    const mainTopic = parts[0].trim();
    const bullets = parts[1]
      .split(/[,.\n]/) // Split by comma, dot, or newline to find points
      .map(s => s.trim())
      .filter(s => s.length > 0 && s.toLowerCase() !== 'and'); // Filter empty or just 'and'

    return (
      <div className="space-y-4">
        <h4 className="text-lg font-bold text-indigo-900 font-serif leading-relaxed">
          {mainTopic}
        </h4>
        
        <div className="bg-indigo-50/50 p-4 rounded-xl border border-indigo-100">
          <p className="text-xs font-bold text-indigo-500 uppercase tracking-wider mb-2 flex items-center gap-1">
            <ListChecks className="w-3 h-3" /> You should say:
          </p>
          <ul className="space-y-2">
            {bullets.map((point, idx) => (
              <li key={idx} className="flex items-start gap-2 text-gray-700 text-sm">
                <span className="block w-1.5 h-1.5 mt-1.5 rounded-full bg-indigo-400 shrink-0"></span>
                <span className="leading-snug">{point}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  };

  return (
    <div 
      className={`
        relative p-6 rounded-xl transition-all duration-300 border-2
        ${isActive 
          ? 'bg-white border-indigo-500 shadow-md scale-[1.02]' 
          : 'bg-gray-50 border-transparent hover:bg-white hover:border-gray-200 opacity-70 hover:opacity-100'
        }
      `}
    >
      <div className="flex items-start gap-4">
        <div className={`p-2 rounded-lg shrink-0 ${isActive ? 'bg-indigo-100 text-indigo-600' : 'bg-gray-200 text-gray-500'}`}>
          <MessageCircle className="w-6 h-6" />
        </div>
        <div className="flex-1">
          <div className="flex justify-between items-start mb-3">
            <div>
              {question.subPart === 'Cue Card' && (
                <span className="inline-block px-2 py-1 bg-purple-100 text-purple-700 text-xs font-bold rounded">
                  CUE CARD
                </span>
              )}
            </div>
            
            <div className="flex gap-1">
              {/* Translate Button */}
              {question.translation && (
                <button
                  onClick={toggleTranslation}
                  className={`p-2 rounded-full transition-all ${
                    showTranslation 
                      ? 'bg-indigo-100 text-indigo-600' 
                      : 'hover:bg-indigo-50 text-gray-400 hover:text-indigo-600'
                  }`}
                  title="Translate Question"
                >
                  <Languages className="w-5 h-5" />
                </button>
              )}

              {/* Audio Button */}
              <button
                onClick={handlePlayAudio}
                disabled={isLoadingAudio}
                className={`p-2 rounded-full transition-all ${
                  isPlaying 
                    ? 'bg-indigo-100 text-indigo-600' 
                    : 'hover:bg-indigo-50 text-gray-400 hover:text-indigo-600'
                }`}
                title="Hear Examiner Voice"
              >
                {isLoadingAudio ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : isPlaying ? (
                  <StopCircle className="w-5 h-5" />
                ) : (
                  <Volume2 className="w-5 h-5" />
                )}
              </button>
            </div>
          </div>

          {renderQuestionText()}

          {showTranslation && question.translation && (
             <p className="mt-3 text-indigo-700 font-medium text-sm border-t border-dashed border-gray-200 pt-2 animate-fade-in">
               {question.translation}
             </p>
          )}
          
        </div>
      </div>
    </div>
  );
};