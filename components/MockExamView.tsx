
import React, { useState, useRef, useEffect } from 'react';
import { User, Mic, MicOff, Send, Play, Pause, CheckCircle, Sparkles, RefreshCw, ChevronRight, Languages, Loader2, Volume2, StopCircle, Heart, X, FileText, Award } from 'lucide-react';
import { MockExamTurn, PracticeFeedback, OverallFeedback, SavedAnswer, QuestionData, GeneratedResponse, IeltsPart, MockExamSession } from '../types';
import { runMockExamTurn, generateSpeech, generateOverallFeedback, lookupWord } from '../services/geminiService';
import { useAudioPlayer } from '../hooks/useAudioPlayer';
import { InteractiveText, LookupModal } from './AnswerSection';

interface MockExamViewProps {
  onExit: () => void;
  onSaveSession: (session: MockExamSession) => void;
  onSaveToFavorites: (saved: SavedAnswer) => void;
  initialSession?: MockExamSession; // If provided, we are in read-only review mode
}

export const MockExamView: React.FC<MockExamViewProps> = ({ onExit, onSaveSession, onSaveToFavorites, initialSession }) => {
  const [turns, setTurns] = useState<MockExamTurn[]>(initialSession?.turns || []);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [currentStage, setCurrentStage] = useState<'intro' | 'part1' | 'part2' | 'part3' | 'end'>('intro');
  
  // Overall Feedback State
  const [overallFeedback, setOverallFeedback] = useState<OverallFeedback | null>(initialSession?.overallFeedback || null);
  const [loadingOverall, setLoadingOverall] = useState(false);

  // Read-only mode flag
  const isReadOnly = !!initialSession;

  // User Audio Recording
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<any>(null);
  
  // Audio Playback
  const { playAudio, stopAudio, isPlaying } = useAudioPlayer();
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);

  // Word Lookup
  const [lookupResult, setLookupResult] = useState<any>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState(false);

  // Scroll ref
  const bottomRef = useRef<HTMLDivElement>(null);

  // Track saved turns to avoid duplicates
  const [savedTurnIds, setSavedTurnIds] = useState<Set<string>>(new Set());

  // Initialize Exam
  useEffect(() => {
    if (!isReadOnly && turns.length === 0) {
      startExam();
    }
    
    if (!isReadOnly) {
        // Setup Speech Recognition
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SpeechRecognition) {
          recognitionRef.current = new SpeechRecognition();
          recognitionRef.current.continuous = true;
          recognitionRef.current.interimResults = true;
          recognitionRef.current.lang = 'en-US';

          recognitionRef.current.onresult = (event: any) => {
            let currentTranscript = '';
            for (let i = 0; i < event.results.length; i++) {
              currentTranscript += event.results[i][0].transcript + ' ';
            }
            setTranscript(currentTranscript);
          };
        }
    }
    
    return () => {
        if (recognitionRef.current) recognitionRef.current.stop();
    };
  }, []);

  useEffect(() => {
    // Auto-scroll to bottom
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns, isProcessing, overallFeedback]);

  const startExam = async () => {
    setIsProcessing(true);
    try {
      // Initial "Turn" to kick off the AI (empty user input)
      const result = await runMockExamTurn([], "");
      
      const initialTurn: MockExamTurn = {
        id: 'init-examiner',
        role: 'examiner',
        text: result.nextExaminerText,
        stage: result.nextStage
      };
      
      setTurns([initialTurn]);
      setCurrentStage(result.nextStage);
      
      // Auto-play intro
      handlePlayMessageAudio(initialTurn.id, result.nextExaminerText);

    } catch (e) {
      console.error(e);
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePlayMessageAudio = async (id: string, text: string) => {
    if (isPlaying && playingMessageId === id) {
      stopAudio();
      setPlayingMessageId(null);
      return;
    }

    setLoadingAudioId(id);
    try {
      const audioData = await generateSpeech(text, 'Puck');
      await playAudio(audioData);
      setPlayingMessageId(id);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingAudioId(null);
    }
  };

  const startRecording = async () => {
    setTranscript('');
    audioChunksRef.current = [];
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      mediaRecorder.start();
      recognitionRef.current?.start();
      setIsListening(true);
    } catch (e) {
      console.error("Mic error", e);
      alert("Could not access microphone");
    }
  };

  const stopRecording = () => {
    setIsListening(false);
    recognitionRef.current?.stop();
    mediaRecorderRef.current?.stop();
  };

  const finishExam = async (finalTurns: MockExamTurn[]) => {
     setLoadingOverall(true);
     try {
        const report = await generateOverallFeedback(finalTurns);
        setOverallFeedback(report);
        
        // Auto-Save Session
        const newSession: MockExamSession = {
           id: `session-${Date.now()}`,
           timestamp: Date.now(),
           turns: finalTurns,
           overallFeedback: report
        };
        onSaveSession(newSession);

     } catch (e) {
        console.error("Failed to generate report", e);
     } finally {
        setLoadingOverall(false);
     }
  };

  const handleSubmitAnswer = async () => {
    if (!transcript.trim()) return;

    const userTurn: MockExamTurn = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: transcript,
      stage: currentStage
    };

    const updatedTurns = [...turns, userTurn];
    setTurns(updatedTurns);
    setTranscript('');
    setIsProcessing(true);

    try {
      const result = await runMockExamTurn(turns, userTurn.text); 
      
      // Update the USER turn with the feedback received
      const turnsWithFeedback = updatedTurns.map(t => 
        t.id === userTurn.id ? { ...t, feedback: result.feedback || undefined } : t
      );
      setTurns(turnsWithFeedback);

      // If exam ended
      if (result.nextStage === 'end') {
         setCurrentStage('end');
         await finishExam(turnsWithFeedback);
         return;
      }

      // Add Examiner Turn
      const examinerTurn: MockExamTurn = {
        id: `examiner-${Date.now()}`,
        role: 'examiner',
        text: result.nextExaminerText,
        stage: result.nextStage
      };

      setTurns([...turnsWithFeedback, examinerTurn]);
      setCurrentStage(result.nextStage);
      
      handlePlayMessageAudio(examinerTurn.id, result.nextExaminerText);

    } catch (e) {
      console.error(e);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSaveQandA = (turn: MockExamTurn, index: number) => {
     // To save, we need the question (previous examiner turn) and the answer (this user turn's better version)
     // Find the examiner turn before this user turn
     let questionText = "Unknown Question";
     for (let i = index - 1; i >= 0; i--) {
        if (turns[i].role === 'examiner') {
           questionText = turns[i].text;
           break;
        }
     }

     if (!turn.feedback?.betterVersion) return;

     const savedItem: SavedAnswer = {
        id: `mock-${turn.id}`,
        timestamp: Date.now(),
        part: turn.stage === 'part1' ? IeltsPart.Part1 : IeltsPart.Part2_3,
        topicName: 'Mock Exam Practice',
        question: {
           id: `q-${turn.id}`,
           text: questionText,
           part: turn.stage === 'part1' ? IeltsPart.Part1 : IeltsPart.Part2_3,
           subPart: turn.stage === 'part2' ? 'Cue Card' : 'Follow Up'
        },
        answerData: {
           sampleAnswers: [{
              title: `Band ${turn.feedback.estimatedBand} (Polished)`,
              english: turn.feedback.betterVersion,
              chinese: "Translation available via lookup",
              vocabHighlights: [],
              phraseHighlights: [],
              patternHighlights: []
           }],
           examinerTip: "From Mock Exam Session: " + turn.feedback.overallComment,
           cueCard: turn.stage === 'part2' ? questionText : undefined
        }
     };

     onSaveToFavorites(savedItem);
     setSavedTurnIds(prev => new Set(prev).add(turn.id));
  };

  const handleWordClick = async (word: string, context: string) => {
     const cleanWord = word.replace(/[^\w\p{L}'’-]+/gu, '');
     if (!cleanWord) return;
     setIsLookingUp(true);
     setLookupResult(null);
     setLookupError(false);
     try {
       const res = await lookupWord(cleanWord, context);
       setLookupResult(res);
     } catch(e) { setLookupError(true); }
     finally { setIsLookingUp(false); }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-50 flex flex-col">
      
      {/* Full Width Header */}
      <div className="bg-indigo-900 text-white px-4 md:px-8 py-4 flex items-center justify-between shadow-lg shrink-0 z-10">
         <div className="flex items-center gap-4">
           <div className="p-2.5 bg-white/10 rounded-full backdrop-blur-sm border border-white/10">
             {isReadOnly ? <FileText className="w-6 h-6" /> : <User className="w-6 h-6" />}
           </div>
           <div>
             <h2 className="font-bold text-xl leading-none tracking-tight">
                {isReadOnly ? 'Exam Review' : 'IELTS Examiner'}
             </h2>
             <p className="text-xs text-indigo-300 mt-1 uppercase tracking-wider font-bold flex items-center gap-2">
               {currentStage === 'end' || isReadOnly 
                  ? <span className="flex items-center gap-1"><CheckCircle className="w-3 h-3"/> Completed</span> 
                  : <span className="flex items-center gap-1"><span className="w-2 h-2 bg-red-500 rounded-full animate-pulse"/> Live - {currentStage.replace('part', 'Part ')}</span>
               }
             </p>
           </div>
         </div>
         <button 
           onClick={onExit}
           className="bg-white/10 hover:bg-white/20 text-white p-2 rounded-full transition-all"
         >
           <X className="w-6 h-6" />
         </button>
      </div>

      {/* Main Scrollable Area */}
      <div className="flex-1 overflow-y-auto p-4 md:p-8 space-y-8 custom-scrollbar bg-slate-100">
         <div className="max-w-3xl mx-auto space-y-8">
             {turns.map((turn, index) => (
               <div key={turn.id} className={`flex flex-col ${turn.role === 'user' ? 'items-end' : 'items-start'}`}>
                  
                  {/* Bubble */}
                  <div className={`max-w-[90%] md:max-w-[80%] rounded-2xl p-5 shadow-sm border relative text-lg ${
                     turn.role === 'user' 
                     ? 'bg-white border-indigo-50 rounded-tr-none' 
                     : 'bg-indigo-600 text-white border-indigo-500 rounded-tl-none'
                  }`}>
                     {/* Examiner Audio Button */}
                     {turn.role === 'examiner' && (
                        <button
                           onClick={() => handlePlayMessageAudio(turn.id, turn.text)}
                           className="absolute -top-3 -left-2 bg-white text-indigo-600 p-2 rounded-full shadow-md border border-indigo-100 hover:scale-110 transition-transform"
                           title="Listen"
                        >
                           {loadingAudioId === turn.id ? <Loader2 className="w-4 h-4 animate-spin" /> : (playingMessageId === turn.id && isPlaying) ? <StopCircle className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                        </button>
                     )}

                     {turn.role === 'examiner' ? (
                        <p className="leading-relaxed whitespace-pre-line font-medium">{turn.text}</p>
                     ) : (
                        <div className="text-gray-800">
                           <p className="text-xs text-gray-400 mb-2 text-right font-bold uppercase tracking-wider">You said</p>
                           <p className="leading-relaxed">"{turn.text}"</p>
                        </div>
                     )}
                  </div>

                  {/* Feedback Block (Attached to User Turns) */}
                  {turn.role === 'user' && turn.feedback && (
                     <div className="mt-4 max-w-[90%] md:max-w-[80%] bg-orange-50 rounded-xl border border-orange-200 p-5 animate-fade-in shadow-sm relative group">
                        
                        <div className="flex justify-between items-start mb-4">
                           <h4 className="text-orange-900 font-bold flex items-center gap-2">
                              <Award className="w-5 h-5 text-orange-500" /> Examiner Feedback
                           </h4>
                           <div className="flex items-center gap-2">
                              <span className="text-xs font-bold bg-white text-orange-600 px-2.5 py-1 rounded-full border border-orange-100 shadow-sm">
                                 Band {turn.feedback.estimatedBand}
                              </span>
                              {/* Save Button */}
                              <button 
                                 onClick={() => handleSaveQandA(turn, index)}
                                 disabled={savedTurnIds.has(turn.id)}
                                 className={`p-1.5 rounded-full transition-all border shadow-sm ${
                                    savedTurnIds.has(turn.id)
                                    ? 'bg-pink-50 text-pink-500 border-pink-200'
                                    : 'bg-white text-gray-400 border-gray-200 hover:text-pink-500 hover:border-pink-200'
                                 }`}
                                 title="Save this Q&A to Collection"
                              >
                                 <Heart className={`w-4 h-4 ${savedTurnIds.has(turn.id) ? 'fill-current' : ''}`} />
                              </button>
                           </div>
                        </div>
                        
                        {/* Corrections */}
                        {turn.feedback.corrections.length > 0 && (
                           <div className="space-y-2 mb-4">
                              {turn.feedback.corrections.map((c, idx) => (
                                 <div key={idx} className="text-sm bg-white p-3 rounded-lg border border-orange-100/50 flex flex-col sm:flex-row sm:items-center gap-2">
                                    <span className="text-red-400 line-through decoration-red-300 decoration-2">{c.original}</span>
                                    <ChevronRight className="w-4 h-4 text-gray-300 hidden sm:block" />
                                    <span className="text-emerald-600 font-bold">{c.correction}</span>
                                 </div>
                              ))}
                           </div>
                        )}

                        {/* Better Version with Lookup */}
                        <div className="bg-white/60 p-4 rounded-xl border border-orange-100">
                           <p className="text-xs text-orange-400 font-bold uppercase mb-2 flex items-center gap-1">
                              <Sparkles className="w-3 h-3" /> Native Version
                           </p>
                           <InteractiveText 
                              text={turn.feedback.betterVersion}
                              onWordClick={handleWordClick}
                              textStyle="text-base text-gray-800 italic leading-relaxed"
                           />
                        </div>
                     </div>
                  )}
               </div>
             ))}

             {isProcessing && (
                <div className="flex justify-start animate-pulse">
                   <div className="bg-indigo-50 border border-indigo-100 rounded-2xl rounded-tl-none p-4 flex items-center gap-2 text-indigo-400 text-sm font-medium">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Examiner is thinking...
                   </div>
                </div>
             )}
             
             {/* Overall Report Card */}
             {currentStage === 'end' && overallFeedback && (
                <div className="mt-12 mb-8 animate-fade-in-up">
                   <div className="bg-gradient-to-br from-slate-900 to-indigo-900 text-white rounded-3xl p-8 shadow-2xl relative overflow-hidden">
                      <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -mr-20 -mt-20 blur-3xl"></div>
                      
                      <div className="relative z-10 text-center mb-8">
                         <h3 className="text-2xl font-serif mb-2">Final Exam Report</h3>
                         <div className="inline-block p-4 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 mt-2">
                            <span className="block text-sm text-indigo-200 font-bold uppercase tracking-widest mb-1">Overall Band</span>
                            <span className="text-5xl font-bold text-white">{overallFeedback.band}</span>
                         </div>
                         <p className="mt-6 text-indigo-100 max-w-2xl mx-auto leading-relaxed">
                           {overallFeedback.comment}
                         </p>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 relative z-10">
                         {[
                           { label: "Fluency & Coherence", val: overallFeedback.fluency },
                           { label: "Lexical Resource", val: overallFeedback.vocabulary },
                           { label: "Grammar Range", val: overallFeedback.grammar },
                           { label: "Pronunciation", val: overallFeedback.pronunciation },
                         ].map((metric, i) => (
                            <div key={i} className="bg-white/5 p-4 rounded-xl border border-white/10 hover:bg-white/10 transition-colors">
                               <h4 className="text-indigo-300 text-xs font-bold uppercase tracking-wider mb-1">{metric.label}</h4>
                               <p className="text-sm font-medium text-white">{metric.val}</p>
                            </div>
                         ))}
                      </div>

                      {!isReadOnly && (
                         <div className="mt-8 text-center">
                           <button onClick={onExit} className="bg-white text-indigo-900 px-8 py-3 rounded-full font-bold hover:bg-indigo-50 transition-colors shadow-lg">
                              Close Exam
                           </button>
                         </div>
                      )}
                   </div>
                </div>
             )}

             {loadingOverall && (
                <div className="flex flex-col items-center justify-center py-12 space-y-4 animate-fade-in">
                   <div className="w-16 h-16 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
                   <p className="text-indigo-600 font-bold animate-pulse">Generating Final Report...</p>
                </div>
             )}
             
             <div ref={bottomRef} className="h-4" />
         </div>
      </div>

      {/* Footer Controls (Only active during exam) */}
      {!isReadOnly && currentStage !== 'end' && (
         <div className="bg-white border-t border-gray-200 p-4 md:p-6 shrink-0 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] z-20">
            <div className="max-w-3xl mx-auto flex flex-col gap-4">
               <div className="relative">
                  <textarea
                     value={transcript}
                     onChange={(e) => setTranscript(e.target.value)}
                     placeholder={isListening ? "Listening..." : "Type your answer or record audio..."}
                     disabled={isListening || isProcessing}
                     className="w-full pl-5 pr-14 py-4 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none resize-none h-16 text-lg shadow-inner transition-all"
                  />
                  <button
                     onClick={handleSubmitAnswer}
                     disabled={!transcript.trim() || isProcessing || isListening}
                     className={`absolute right-2 top-2 bottom-2 w-12 flex items-center justify-center rounded-xl transition-all ${
                        transcript.trim() && !isProcessing 
                        ? 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-md' 
                        : 'bg-gray-200 text-gray-400'
                     }`}
                  >
                     <Send className="w-5 h-5" />
                  </button>
               </div>

               <div className="flex justify-center">
                  <button
                     onClick={isListening ? stopRecording : startRecording}
                     disabled={isProcessing}
                     className={`flex items-center gap-3 px-8 py-4 rounded-full font-bold text-lg transition-all shadow-lg transform hover:-translate-y-1 ${
                        isListening 
                        ? 'bg-red-500 text-white animate-pulse ring-4 ring-red-100' 
                        : 'bg-slate-800 text-white hover:bg-slate-900 hover:shadow-xl'
                     } ${isProcessing ? 'opacity-50 cursor-not-allowed transform-none' : ''}`}
                  >
                     {isListening ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
                     {isListening ? "Stop Recording" : "Start Speaking"}
                  </button>
               </div>
            </div>
         </div>
      )}
      
      <LookupModal 
         isLookingUp={isLookingUp} 
         error={lookupError} 
         result={lookupResult} 
         onClose={() => {setIsLookingUp(false); setLookupResult(null);}} 
      />
    </div>
  );
};
