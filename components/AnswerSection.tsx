
import React, { useState, useEffect } from 'react';
import { GeneratedResponse, WordTranslation, LearningPoint } from '../types';
import { Lightbulb, Star, Volume2, Loader2, StopCircle, Search, X, Languages, MessageSquare, Type as TypeIcon, Layout, Sparkles, Wand2, Heart, CheckCircle, Bot } from 'lucide-react';
import { PronunciationChecker } from './PronunciationChecker';
import { SelfPractice } from './SelfPractice';
import { generateSpeech, lookupWord, generateAssistantAnswer, translateText } from '../services/geminiService';
import { useAudioPlayer } from '../hooks/useAudioPlayer';

// --- Reusable Components ---

export const InteractiveText: React.FC<{
  text: string;
  onWordClick: (word: string, context: string) => void;
  textStyle?: string;
}> = ({ text, onWordClick, textStyle = "text-gray-700" }) => {
  return (
    <div className={`max-w-none leading-relaxed font-serif ${textStyle}`}>
      {text.split('\n').map((paragraph, idx) => {
        if (!paragraph.trim()) return <div key={idx} className="h-4" />; 
        return (
          <p key={idx} className="mb-4">
            {paragraph.split(' ').map((word, wIdx) => {
              // Simple check if it contains letters
              const isWord = /[a-zA-Z\u00C0-\u00FF]/.test(word);
              return (
                <React.Fragment key={wIdx}>
                  <span 
                    onClick={(e) => {
                      if (isWord) {
                        e.stopPropagation();
                        onWordClick(word, paragraph);
                      }
                    }}
                    className={`
                      rounded px-0.5 transition-colors duration-200
                      ${isWord ? 'cursor-pointer hover:bg-indigo-100 hover:text-indigo-800 hover:font-medium' : ''}
                    `}
                  >
                    {word}
                  </span>
                  {' '}
                </React.Fragment>
              );
            })}
          </p>
        );
      })}
    </div>
  );
};

export const LookupModal: React.FC<{
  isLookingUp: boolean;
  error: boolean;
  result: WordTranslation | null;
  onClose: () => void;
}> = ({ isLookingUp, error, result, onClose }) => {
  if (!isLookingUp && !error && !result) return null;

  return (
    <div className="fixed bottom-8 left-4 right-4 md:left-1/2 md:right-auto md:-translate-x-1/2 md:w-[450px] z-50 animate-fade-in-up">
      <div className="bg-white rounded-xl shadow-2xl border border-indigo-100 p-5 relative">
        <button 
          onClick={onClose}
          className="absolute top-3 right-3 text-gray-400 hover:text-gray-600 bg-gray-50 rounded-full p-1"
        >
          <X className="w-4 h-4" />
        </button>

        {isLookingUp ? (
          <div className="flex items-center gap-3 py-2">
            <div className="p-2 bg-indigo-100 text-indigo-600 rounded-full">
              <Loader2 className="w-5 h-5 animate-spin" />
            </div>
            <div>
              <p className="font-semibold text-gray-800">Translating...</p>
              <p className="text-xs text-gray-500">Looking up context and definition</p>
            </div>
          </div>
        ) : error ? (
           <div className="flex items-center gap-3 py-2">
            <div className="p-2 bg-red-100 text-red-600 rounded-full">
              <Search className="w-5 h-5" />
            </div>
            <div>
              <p className="font-semibold text-gray-800">Lookup Failed</p>
              <p className="text-xs text-gray-500">Could not translate this word.</p>
            </div>
          </div>
        ) : result ? (
          <div className="flex gap-4">
             <div className="p-3 bg-indigo-600 text-white rounded-lg h-fit mt-1 shadow-md">
                <Search className="w-6 h-6" />
             </div>
             <div className="flex-1">
                <div className="flex items-baseline gap-2 mb-1 pr-6 flex-wrap">
                  <h4 className="text-xl font-bold text-gray-900 capitalize">{result.word}</h4>
                  <span className="text-sm italic text-indigo-600 font-medium">{result.pos}</span>
                  <span className="text-sm font-mono text-gray-500 bg-gray-100 px-1.5 rounded">/{result.ipa}/</span>
                </div>
                <p className="text-sm text-gray-600 mb-2 leading-snug">{result.definition}</p>
                <div className="pt-2 border-t border-gray-100">
                  <p className="text-lg font-medium text-indigo-700">{result.translation}</p>
                </div>
             </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};

// --- Main Component ---

interface AnswerSectionProps {
  data: GeneratedResponse;
  questionText: string;
  isFavorited?: boolean;
  onToggleFavorite?: () => void;
  simpleMode?: boolean;
  onSaveCustomAnswer?: (text: string, title: string, translation?: string) => void;
}

export const AnswerSection: React.FC<AnswerSectionProps> = ({ 
  data, 
  questionText,
  isFavorited = false,
  onToggleFavorite,
  simpleMode = false,
  onSaveCustomAnswer
}) => {
  const { playAudio, stopAudio, isPlaying } = useAudioPlayer();
  
  const [activeTab, setActiveTab] = useState(0);
  const [showTranslation, setShowTranslation] = useState(false);

  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [activeAudioId, setActiveAudioId] = useState<string | null>(null);

  // Word Lookup State
  const [lookupResult, setLookupResult] = useState<WordTranslation | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState(false);

  // Assistant / Expansion State
  const [assistantInput, setAssistantInput] = useState("");
  const [expandedAnswer, setExpandedAnswer] = useState("");
  const [expandedTranslation, setExpandedTranslation] = useState<string | null>(null);
  const [isExpanding, setIsExpanding] = useState(false);
  const [isTranslatingExpanded, setIsTranslatingExpanded] = useState(false);
  const [assistantSaved, setAssistantSaved] = useState(false);

  useEffect(() => {
    if (!isPlaying) {
      setActiveAudioId(null);
    }
  }, [isPlaying]);

  useEffect(() => {
    setActiveTab(0);
    setShowTranslation(false);
    setAssistantInput("");
    setExpandedAnswer("");
    setExpandedTranslation(null);
    setIsExpanding(false);
    setIsTranslatingExpanded(false);
    setAssistantSaved(false);
  }, [data]);

  const handlePlayAudio = async (id: string, text: string, voice: 'Kore' | 'Puck' = 'Kore') => {
    if (activeAudioId === id && isPlaying) {
      stopAudio();
      setActiveAudioId(null);
      return;
    }

    setLoadingAudioId(id);
    try {
      const audioData = await generateSpeech(text, voice);
      await playAudio(audioData);
      setActiveAudioId(id);
    } catch (error) {
      console.error("Failed to play audio:", error);
      alert("Could not generate audio. Please try again.");
    } finally {
      setLoadingAudioId(null);
    }
  };

  const handleWordClick = async (word: string, context: string) => {
    const cleanWord = word.replace(/[^\w\p{L}'’-]+/gu, '');
    if (!cleanWord || cleanWord.length < 2) return;

    setIsLookingUp(true);
    setLookupResult(null);
    setLookupError(false);
    
    try {
      const result = await lookupWord(cleanWord, context);
      setLookupResult(result);
    } catch (error) {
      console.error("Lookup failed", error);
      setLookupError(true);
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleGenerateAssistant = async () => {
    if (!assistantInput.trim()) return;
    
    setIsExpanding(true);
    setExpandedAnswer("");
    setExpandedTranslation(null);
    setAssistantSaved(false);
    try {
      const result = await generateAssistantAnswer(questionText, assistantInput);
      setExpandedAnswer(result);
    } catch (error) {
      console.error("Assistant generation failed", error);
    } finally {
      setIsExpanding(false);
    }
  };

  const handleTranslateExpanded = async () => {
    if (expandedTranslation) {
      setExpandedTranslation(null);
      return;
    }

    setIsTranslatingExpanded(true);
    try {
      const result = await translateText(expandedAnswer);
      setExpandedTranslation(result);
    } catch (error) {
      console.error("Translation failed", error);
    } finally {
      setIsTranslatingExpanded(false);
    }
  };

  const handleSaveAssistant = () => {
    if (onSaveCustomAnswer && expandedAnswer) {
      onSaveCustomAnswer(expandedAnswer, "AI Coach/Assistant", expandedTranslation || "");
      setAssistantSaved(true);
    }
  };

  const closeLookup = () => {
    setLookupResult(null);
    setIsLookingUp(false);
    setLookupError(false);
  };

  const currentAnswer = data.sampleAnswers[activeTab] || data.sampleAnswers[0];

  const getTabLabel = (fullTitle: string) => {
    let label = fullTitle.replace(/Band\s*/i, '');
    label = label.replace(/\(Version\s*(\d+)\)/i, 'V$1');
    label = label.replace(/\(Expert\/Native\)/i, '');
    label = label.replace(/[()]/g, '');
    return label.trim();
  };

  const LearningCategoryBox = ({ type, items }: { type: 'word' | 'phrase' | 'pattern', items: LearningPoint[] }) => {
    const styles = {
      word: { 
        container: 'bg-white border-emerald-200', 
        headerText: 'text-emerald-800', 
        iconBg: 'bg-emerald-100 text-emerald-600', 
        divider: 'border-emerald-100' 
      },
      phrase: { 
        container: 'bg-white border-blue-200', 
        headerText: 'text-blue-800', 
        iconBg: 'bg-blue-100 text-blue-600', 
        divider: 'border-blue-100'
      },
      pattern: { 
        container: 'bg-white border-purple-200', 
        headerText: 'text-purple-800', 
        iconBg: 'bg-purple-100 text-purple-600', 
        divider: 'border-purple-100'
      },
    }[type];

    const titles = {
        word: { title: "Words", sub: "重点单词", icon: <TypeIcon size={18} /> },
        phrase: { title: "Phrases", sub: "地道短语", icon: <MessageSquare size={18} /> },
        pattern: { title: "Patterns", sub: "高分句型", icon: <Layout size={18} /> }
    }[type];

    if (!items || items.length === 0) return null;

    return (
      <div className={`rounded-xl border ${styles.container} overflow-hidden h-full shadow-sm`}>
        <div className={`px-4 py-3 border-b ${styles.divider} flex items-center gap-2 bg-gray-50/50`}>
           <div className={`p-1.5 rounded-md ${styles.iconBg}`}>
             {titles.icon}
           </div>
           <div>
             <h4 className={`font-bold text-sm ${styles.headerText}`}>{titles.title}</h4>
             <p className="text-[10px] text-gray-500 font-medium uppercase tracking-wide">{titles.sub}</p>
           </div>
        </div>

        <div className="p-5 space-y-5">
           {items.map((item, idx) => {
             const uniqueId = `${type}-${idx}`;
             return (
               <div key={idx} className={`group ${idx !== items.length - 1 ? `border-b ${styles.divider} pb-5` : ''}`}>
                  <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                     <span className="font-bold text-lg text-gray-800">{item.text}</span>
                     {item.subText && (
                       <span className="text-xs font-mono text-gray-500 bg-gray-50 px-1.5 py-0.5 rounded border border-gray-100">
                         {item.subText}
                       </span>
                     )}
                     <button
                        onClick={() => handlePlayAudio(uniqueId, item.text, 'Puck')}
                        disabled={loadingAudioId !== null && loadingAudioId !== uniqueId}
                        className={`
                          p-1.5 rounded-full transition-all ml-1
                          ${activeAudioId === uniqueId && isPlaying 
                             ? 'bg-indigo-100 text-indigo-600 ring-2 ring-indigo-200' 
                             : 'text-gray-300 hover:text-indigo-600 hover:bg-indigo-50'
                          }
                        `}
                        title="Listen to pronunciation"
                      >
                        {loadingAudioId === uniqueId ? (
                           <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (activeAudioId === uniqueId && isPlaying) ? (
                           <StopCircle className="w-3.5 h-3.5" />
                        ) : (
                           <Volume2 className="w-3.5 h-3.5" />
                        )}
                     </button>
                  </div>
                  <div className="mb-2.5">
                    <p className="text-sm text-gray-700 leading-snug">{item.definition}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{item.translation}</p>
                  </div>
                  {(item.example) && (
                    <div className="bg-gray-50 rounded-lg p-3 text-xs border border-gray-100">
                      <p className="text-gray-700 italic mb-1">"{item.example}"</p>
                      <p className="text-gray-400">{item.exampleTranslation}</p>
                    </div>
                  )}
               </div>
             );
           })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-fade-in-up relative pb-20">
      
      {!simpleMode && (
        <div className="bg-gradient-to-br from-amber-50 to-orange-50 rounded-2xl shadow-sm border border-orange-100 overflow-hidden">
          <div className="px-6 py-4 border-b border-orange-100 flex items-center justify-between bg-white/50">
             <h3 className="font-bold text-orange-800 flex items-center gap-2">
               <Bot className="w-5 h-5 text-orange-500" />
               AI Coach & Assistant (智能助手)
             </h3>
             <span className="text-[10px] font-bold uppercase tracking-wider text-orange-400 bg-orange-100 px-2 py-0.5 rounded-full">
               BETA
             </span>
          </div>
          
          <div className="p-6">
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-600 mb-2">
                 Ask for help, ideas, or a custom draft:
              </label>
              <div className="relative">
                <textarea
                  value={assistantInput}
                  onChange={(e) => setAssistantInput(e.target.value)}
                  placeholder="e.g.,&#10;• 'Give me 3 idioms for this topic'&#10;• 'Talk about my grandmother who loves gardening'&#10;• 'How do I start this answer?'"
                  className="w-full p-4 pr-4 rounded-xl border border-orange-200 focus:ring-2 focus:ring-orange-300 focus:border-transparent outline-none resize-none h-32 text-gray-700 placeholder-gray-400 bg-white leading-relaxed"
                />
                <button
                  onClick={handleGenerateAssistant}
                  disabled={isExpanding || !assistantInput.trim()}
                  className={`absolute bottom-3 right-3 flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold text-white transition-all ${
                    isExpanding || !assistantInput.trim() 
                      ? 'bg-orange-300 cursor-not-allowed' 
                      : 'bg-orange-500 hover:bg-orange-600 shadow-md hover:shadow-lg active:scale-95'
                  }`}
                >
                  {isExpanding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                  {isExpanding ? "Thinking..." : "Ask AI"}
                </button>
              </div>
            </div>

            {expandedAnswer && (
               <div className="animate-fade-in mt-6 bg-white rounded-xl border border-orange-200 p-5 shadow-sm relative">
                  <div className="absolute -top-3 left-4 bg-orange-100 text-orange-700 px-2 py-0.5 rounded text-xs font-bold border border-orange-200">
                    AI Response
                  </div>
                  
                  {/* Use InteractiveText for Assistant Response */}
                  <div className="mt-2">
                    <InteractiveText 
                      text={expandedAnswer} 
                      onWordClick={handleWordClick} 
                      textStyle="text-gray-800 italic"
                    />
                  </div>

                  <div className="mt-4 flex justify-end border-t border-dashed border-gray-100 pt-3 gap-2 flex-wrap">
                    {onSaveCustomAnswer && (
                       <button
                          onClick={handleSaveAssistant}
                          disabled={assistantSaved}
                          className={`flex items-center gap-2 text-sm font-medium px-3 py-1.5 rounded-full transition-colors border ${
                             assistantSaved
                             ? 'bg-green-100 text-green-700 border-green-200'
                             : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50 hover:text-pink-500'
                          }`}
                       >
                          {assistantSaved ? <CheckCircle className="w-4 h-4" /> : <Heart className="w-4 h-4" />}
                          {assistantSaved ? 'Saved' : 'Save to Collection'}
                       </button>
                    )}

                    <button 
                      onClick={handleTranslateExpanded}
                      disabled={isTranslatingExpanded}
                      className={`flex items-center gap-2 text-sm font-medium px-3 py-1.5 rounded-full transition-colors border ${
                        expandedTranslation 
                          ? 'bg-orange-100 text-orange-700 border-orange-200' 
                          : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'
                      }`}
                    >
                       {isTranslatingExpanded ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                       ) : (
                          <Languages className="w-4 h-4" />
                       )}
                       {expandedTranslation ? 'Hide Translation' : 'Translate'}
                    </button>

                    <button 
                      onClick={() => handlePlayAudio('expanded-ans', expandedAnswer, 'Puck')}
                      disabled={loadingAudioId !== null && loadingAudioId !== 'expanded-ans'}
                      className="flex items-center gap-2 text-orange-600 hover:text-orange-800 text-sm font-medium bg-orange-50 hover:bg-orange-100 px-3 py-1.5 rounded-full transition-colors"
                    >
                       {loadingAudioId === 'expanded-ans' ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                       ) : (activeAudioId === 'expanded-ans' && isPlaying) ? (
                          <StopCircle className="w-4 h-4" />
                       ) : (
                          <Volume2 className="w-4 h-4" />
                       )}
                       Listen
                    </button>
                  </div>

                  {expandedTranslation && (
                    <div className="mt-4 pt-4 border-t border-dashed border-orange-100 text-gray-600 text-sm leading-relaxed animate-fade-in">
                      {expandedTranslation}
                    </div>
                  )}
               </div>
            )}
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl shadow-lg border border-indigo-50 overflow-hidden relative">
        {onToggleFavorite && (
          <div className="absolute top-3 right-3 z-20">
            <button
              onClick={onToggleFavorite}
              className={`p-1.5 rounded-full backdrop-blur-sm transition-all duration-300 border shadow-sm ${
                isFavorited 
                  ? 'bg-white text-pink-500 border-pink-100' 
                  : 'bg-black/20 text-white/80 border-transparent hover:bg-black/30 hover:text-white'
              }`}
              title={isFavorited ? "Remove from collection" : "Save answer"}
            >
              <Heart className={`w-4 h-4 ${isFavorited ? 'fill-current' : ''}`} />
            </button>
          </div>
        )}

        <div className="bg-gradient-to-r from-indigo-600 to-purple-600 p-4 pr-12">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <h3 className="text-white font-semibold text-lg flex items-center gap-2 shrink-0">
              <Star className="w-5 h-5 fill-current text-yellow-300" />
              Model Answers
            </h3>

            <div className="flex bg-black/20 p-1 rounded-lg w-full md:w-auto overflow-hidden">
              {data.sampleAnswers.map((ans, idx) => (
                <button
                  key={idx}
                  onClick={() => setActiveTab(idx)}
                  className={`
                    flex-1 md:flex-none px-3 py-1.5 text-xs font-bold rounded-md transition-all whitespace-nowrap text-center
                    ${activeTab === idx
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-indigo-100 hover:bg-white/10 hover:text-white'
                    }
                  `}
                  title={ans.title}
                >
                  {getTabLabel(ans.title)}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="p-6 md:p-8">
          <div className="flex items-center justify-end gap-3 mb-6">
             <button 
              onClick={() => setShowTranslation(!showTranslation)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-all border ${
                showTranslation 
                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200' 
                  : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'
              }`}
            >
              <Languages className="w-4 h-4" />
              {showTranslation ? 'Hide Translation' : 'Show Translation'}
            </button>

            <button 
              onClick={() => handlePlayAudio(`ans-${activeTab}`, currentAnswer.english, 'Kore')}
              disabled={loadingAudioId !== null && loadingAudioId !== `ans-${activeTab}`}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg text-sm font-medium transition-all shadow-sm"
            >
              {loadingAudioId === `ans-${activeTab}` ? (
                 <Loader2 className="w-4 h-4 animate-spin" />
              ) : (activeAudioId === `ans-${activeTab}` && isPlaying) ? (
                 <StopCircle className="w-4 h-4" />
              ) : (
                 <Volume2 className="w-4 h-4" />
              )}
              {(activeAudioId === `ans-${activeTab}` && isPlaying) ? 'Stop' : 'Listen'}
            </button>
          </div>

          {/* Render Model Answer with InteractiveText */}
          <InteractiveText 
             text={currentAnswer.english} 
             onWordClick={handleWordClick} 
             textStyle="text-gray-700 text-lg"
          />

          {showTranslation && (
            <div className="mt-6 pt-6 border-t border-dashed border-gray-200 animate-fade-in">
              <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Translation</h4>
              <div className="text-gray-600 leading-relaxed whitespace-pre-line">
                {currentAnswer.chinese}
              </div>
            </div>
          )}

          <div className="mt-8 pt-6 border-t-2 border-gray-100">
             <h4 className="font-bold text-gray-800 mb-4 flex items-center gap-2 text-lg">
               <div className="p-1.5 bg-yellow-100 rounded-md text-yellow-600">
                  <Lightbulb className="w-5 h-5" />
               </div>
               Answer Strategy & Tips (回答思路)
             </h4>
             <div className="bg-yellow-50 p-5 rounded-xl border border-yellow-100 text-gray-700 text-sm leading-relaxed whitespace-pre-line shadow-sm">
                {data.examinerTip}
             </div>
          </div>

        </div>
      </div>

      {!simpleMode && (
        <SelfPractice 
           questionText={questionText} 
           onSave={onSaveCustomAnswer}
        />
      )}

      {!simpleMode && (
        <PronunciationChecker targetText={currentAnswer.english} />
      )}

      <div className="grid grid-cols-1 gap-6 items-start">
          <LearningCategoryBox type="word" items={currentAnswer.vocabHighlights || []} />
          <LearningCategoryBox type="phrase" items={currentAnswer.phraseHighlights || []} />
          <LearningCategoryBox type="pattern" items={currentAnswer.patternHighlights || []} />
      </div>

      {/* Use Reusable Lookup Modal */}
      <LookupModal 
        isLookingUp={isLookingUp} 
        error={lookupError} 
        result={lookupResult} 
        onClose={closeLookup} 
      />
    </div>
  );
};
