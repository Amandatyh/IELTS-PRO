
import React, { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, RefreshCcw, Activity, AlertCircle, Zap, Clock, CheckCircle, Loader2, History, Trash2, Volume2, Play, Pause } from 'lucide-react';

interface PronunciationCheckerProps {
  targetText: string;
}

interface WordMatch {
  word: string;
  matched: boolean;
  cleanWord: string;
}

interface HistoryItem {
  id: string;
  timestamp: number;
  targetText: string;
  transcript: string;
  accuracy: number;
  wpm: number;
  duration: number;
  audioUrl?: string; // Blob URL for current session playback
}

// Levenshtein distance for fuzzy matching
const getLevenshteinDistance = (a: string, b: string) => {
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const matrix = [];

  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }

  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          Math.min(matrix[i][j - 1] + 1, matrix[i - 1][j] + 1)
        );
      }
    }
  }

  return matrix[b.length][a.length];
};

const isFuzzyMatch = (target: string, candidate: string) => {
  if (!target || !candidate) return false;
  if (target === candidate) return true;
  
  const dist = getLevenshteinDistance(target, candidate);
  const len = Math.max(target.length, candidate.length);
  
  // Allow 1 error for short words (3-4 chars), 2 for longer words
  if (len <= 3) return dist === 0;
  if (len <= 5) return dist <= 1;
  return dist <= 2;
};

export const PronunciationChecker: React.FC<PronunciationCheckerProps> = ({ targetText }) => {
  const [isListening, setIsListening] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [matches, setMatches] = useState<WordMatch[]>([]);
  const [accuracy, setAccuracy] = useState(0);
  const [error, setError] = useState<string | null>(null);
  
  // Audio Recording State
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  
  // Playback State for Current Recording
  const [isPlayingCurrent, setIsPlayingCurrent] = useState(false);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);

  // Stats state
  const [showResults, setShowResults] = useState(false);
  const [wpm, setWpm] = useState(0);
  const [duration, setDuration] = useState(0);

  // History State
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [viewHistory, setViewHistory] = useState(false);
  const hasSavedRef = useRef(false);

  // Audio Player State for History
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const historyAudioRef = useRef<HTMLAudioElement | null>(null);

  const recognitionRef = useRef<any>(null);
  const startTimeRef = useRef<number>(0);

  // Load history from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('ielts_pronunciation_history');
      if (saved) {
        // Note: audioUrl (blob:...) will not persist validly across reloads in localStorage
        // We parse it, but audioUrl will likely be invalid for old items.
        setHistory(JSON.parse(saved));
      }
    } catch (e) {
      console.error("Failed to load history", e);
    }
  }, []);

  // Save history to localStorage
  useEffect(() => {
    // We save the history, but we know blob URLs won't work after refresh.
    // In a real app, we'd upload to cloud or use IndexedDB.
    // For now, this preserves text data persistence.
    const serializableHistory = history.map(h => ({
      ...h,
      audioUrl: undefined // Don't save blob URLs to localStorage as they expire
    }));
    localStorage.setItem('ielts_pronunciation_history', JSON.stringify(serializableHistory));
  }, [history]);

  // Initialize Speech Recognition
  useEffect(() => {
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

      recognitionRef.current.onend = () => {
        // Logic handled in stopListening now to sync with MediaRecorder
        if (isListening) { 
             // If it stopped on its own (silence), treat as stop
             handleStopLogic();
        }
      };

      recognitionRef.current.onerror = (event: any) => {
        console.error('Speech recognition error', event.error);
        if (event.error === 'not-allowed') {
          setError("Microphone access denied.");
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
           // Don't show error for 'no-speech' or 'aborted'
           // setError("Error occurred in speech recognition.");
        }
        handleStopLogic();
      };

    } else {
      setError("Browser does not support speech recognition.");
    }

    return () => {
      if (recognitionRef.current) recognitionRef.current.stop();
      if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
    };
  }, []);

  // Reset when target text changes
  useEffect(() => {
    setTranscript('');
    setIsListening(false);
    setIsStopping(false);
    setShowResults(false);
    setMatches([]);
    setAccuracy(0);
    setWpm(0);
    setError(null);
    setAudioUrl(null);
    hasSavedRef.current = false;
    setIsPlayingCurrent(false);
    if (currentAudioRef.current) {
      currentAudioRef.current.pause();
      currentAudioRef.current = null;
    }
    if (recognitionRef.current) recognitionRef.current.abort();
    if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
  }, [targetText]);

  // Auto-save Result & Update Stats
  useEffect(() => {
    if (showResults && !isListening && transcript.trim().length > 0) {
       const wordCount = transcript.trim().split(/\s+/).length;
       const calculatedWpm = duration > 0 ? Math.round((wordCount / duration) * 60) : 0;
       
       // Update WPM State for display
       setWpm(calculatedWpm);

       // Update History
       setHistory(prev => {
          // Case 1: New item needs to be added
          if (!hasSavedRef.current) {
             hasSavedRef.current = true;
             const newItem: HistoryItem = {
               id: Date.now().toString(),
               timestamp: Date.now(),
               targetText,
               transcript,
               accuracy,
               wpm: calculatedWpm,
               duration,
               audioUrl: audioUrl || undefined
             };
             return [newItem, ...prev];
          } 
          // Case 2: Item already added, but Audio URL just arrived (async update)
          else if (audioUrl && prev.length > 0 && !prev[0].audioUrl && prev[0].transcript === transcript) {
             const updated = [...prev];
             updated[0] = { ...updated[0], audioUrl: audioUrl };
             return updated;
          }
          
          return prev;
       });
    }
  }, [showResults, isListening, transcript, accuracy, duration, targetText, audioUrl]);

  // Analysis Logic
  useEffect(() => {
    if (!targetText) return;

    const normalize = (text: string) => text.toLowerCase().replace(/[^\w\s]|_/g, "").replace(/\s+/g, " ").trim();
    
    const targetWords = targetText.split(/\s+/);
    const cleanTargetWords = targetWords.map(w => normalize(w));
    const cleanTranscript = normalize(transcript);
    const transcriptWords = cleanTranscript.split(' ');

    let transcriptCursor = 0;
    let matchCount = 0;

    const results: WordMatch[] = targetWords.map((originalWord, index) => {
      const cleanWord = cleanTargetWords[index];
      if (!cleanWord) return { word: originalWord, matched: false, cleanWord };

      const searchWindow = 12;
      const searchSlice = transcriptWords.slice(transcriptCursor, transcriptCursor + searchWindow);
      
      let foundIndexInSlice = -1;
      foundIndexInSlice = searchSlice.indexOf(cleanWord);

      if (foundIndexInSlice === -1) {
         for (let k = 0; k < searchSlice.length; k++) {
             if (isFuzzyMatch(cleanWord, searchSlice[k])) {
                 foundIndexInSlice = k;
                 break;
             }
         }
      }

      if (foundIndexInSlice !== -1) {
        transcriptCursor += foundIndexInSlice + 1;
        matchCount++;
        return { word: originalWord, matched: true, cleanWord };
      }

      return { word: originalWord, matched: false, cleanWord };
    });

    setMatches(results);
    
    const meaningfulWords = cleanTargetWords.filter(w => w.length > 0).length;
    if (meaningfulWords > 0) {
      setAccuracy(Math.round((matchCount / meaningfulWords) * 100));
    }

  }, [transcript, targetText]);

  const handleStopLogic = () => {
    if (!isListening && !isStopping) return;

    setIsListening(false);
    setIsStopping(false);
    
    const end = Date.now();
    const durSeconds = (end - startTimeRef.current) / 1000;
    setDuration(durSeconds);

    // Stop MediaRecorder
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }

    // Stop Stream Tracks
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    
    setShowResults(true);
  };

  const startRecording = async () => {
    setError(null);
    setTranscript(''); 
    setAudioUrl(null);
    setIsPlayingCurrent(false);
    if (currentAudioRef.current) {
       currentAudioRef.current.pause();
       currentAudioRef.current = null;
    }
    
    audioChunksRef.current = [];
    hasSavedRef.current = false;

    try {
      // 1. Get User Media for Audio Recording
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // 2. Setup MediaRecorder
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
         const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
         const url = URL.createObjectURL(audioBlob);
         setAudioUrl(url);
      };

      mediaRecorder.start();

      // 3. Start Speech Recognition
      recognitionRef.current.start();
      
      startTimeRef.current = Date.now();
      setIsListening(true);
      setIsStopping(false);
      setShowResults(false);

    } catch (err) {
      console.error("Microphone error:", err);
      setError("Could not access microphone. Please check permissions.");
      setIsListening(false);
    }
  };

  const stopRecording = () => {
    setIsStopping(true);
    if (recognitionRef.current) recognitionRef.current.stop();
    // handleStopLogic will be called by onend or manually if needed
    // but calling it here ensures immediate feedback UI
    handleStopLogic(); 
  };

  const toggleListening = () => {
    if (isListening) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  const togglePlayCurrent = () => {
    if (!audioUrl) return;
    
    if (isPlayingCurrent) {
      currentAudioRef.current?.pause();
      setIsPlayingCurrent(false);
    } else {
      const audio = new Audio(audioUrl);
      currentAudioRef.current = audio;
      audio.onended = () => setIsPlayingCurrent(false);
      audio.play();
      setIsPlayingCurrent(true);
    }
  };

  const handlePlayHistoryAudio = (id: string, url?: string) => {
    if (!url) return;
    
    if (playingAudioId === id) {
      historyAudioRef.current?.pause();
      setPlayingAudioId(null);
    } else {
      if (historyAudioRef.current) {
        historyAudioRef.current.pause();
      }
      const audio = new Audio(url);
      audio.onended = () => setPlayingAudioId(null);
      historyAudioRef.current = audio;
      audio.play();
      setPlayingAudioId(id);
    }
  };

  const deleteHistoryItem = (id: string) => {
    setHistory(prev => prev.filter(item => item.id !== id));
  };

  const getFeedback = () => {
    let pacingText = "Natural pacing";
    let pacingColor = "text-green-600";
    
    if (wpm < 90) {
      pacingText = "Too slow";
      pacingColor = "text-orange-600";
    } else if (wpm > 160) {
      pacingText = "Too fast";
      pacingColor = "text-orange-600";
    }

    let fluencyTip = "Great job! Your pronunciation is clear.";
    if (accuracy < 70) fluencyTip = "Try to articulate each word more clearly.";
    else if (wpm < 90) fluencyTip = "Try to connect words more smoothly to improve flow.";
    else if (wpm > 160) fluencyTip = "Slow down slightly to ensure every sound is heard.";

    return { pacingText, pacingColor, fluencyTip };
  };

  const feedback = getFeedback();
  const relevantHistory = history.filter(h => h.targetText === targetText);

  if (!window.SpeechRecognition && !window.webkitSpeechRecognition) {
    return null;
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden animate-fade-in-up">
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
        <h3 className="font-bold text-gray-800 flex items-center gap-2">
          <Activity className="w-5 h-5 text-indigo-600" />
          Pronunciation & Fluency Check
        </h3>
        <button 
          onClick={() => setViewHistory(!viewHistory)}
          className={`flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-lg transition-all ${
             viewHistory 
             ? 'bg-indigo-100 text-indigo-700' 
             : 'bg-white text-gray-500 border border-gray-200 hover:bg-gray-50'
          }`}
        >
           <History className="w-3.5 h-3.5" />
           History ({relevantHistory.length})
        </button>
      </div>

      {viewHistory ? (
         <div className="p-6 min-h-[300px] max-h-[400px] overflow-y-auto custom-scrollbar">
            <div className="flex items-center justify-between mb-4">
               <h4 className="font-bold text-gray-700">Past Attempts for this Answer</h4>
               <button 
                  onClick={() => setViewHistory(false)}
                  className="text-xs text-indigo-600 font-medium hover:underline"
               >
                 Back to Recorder
               </button>
            </div>
            
            {relevantHistory.length === 0 ? (
               <div className="text-center py-12 text-gray-400">
                  <History className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p>No recordings yet for this specific answer.</p>
               </div>
            ) : (
               <div className="space-y-3">
                  {relevantHistory.map((item) => (
                    <div key={item.id} className="bg-slate-50 p-4 rounded-xl border border-slate-100 hover:shadow-md transition-shadow">
                       <div className="flex justify-between items-start mb-3">
                          <div className="flex items-center gap-2 text-sm text-gray-500">
                             <Clock className="w-3.5 h-3.5" />
                             {new Date(item.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                             <span className="text-xs bg-gray-200 px-1.5 rounded text-gray-600">
                               {new Date(item.timestamp).toLocaleDateString()}
                             </span>
                          </div>
                          <button 
                             onClick={() => deleteHistoryItem(item.id)}
                             className="text-gray-300 hover:text-red-500 transition-colors"
                             title="Delete recording"
                          >
                             <Trash2 className="w-4 h-4" />
                          </button>
                       </div>
                       
                       <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-4">
                            <div className="flex items-center gap-1.5">
                                <div className={`w-2 h-2 rounded-full ${item.accuracy >= 80 ? 'bg-green-500' : item.accuracy >= 60 ? 'bg-yellow-500' : 'bg-red-500'}`}></div>
                                <span className="text-lg font-bold text-gray-800">{item.accuracy}%</span>
                                <span className="text-xs text-gray-400">Accuracy</span>
                            </div>
                            <div className="w-px h-8 bg-gray-200"></div>
                            <div className="flex items-center gap-1.5">
                                <span className="text-lg font-bold text-gray-800">{item.wpm}</span>
                                <span className="text-xs text-gray-400">WPM</span>
                            </div>
                          </div>

                          {/* Play Button - Only if audioUrl exists (Session based) */}
                          {item.audioUrl ? (
                            <button
                              onClick={() => handlePlayHistoryAudio(item.id, item.audioUrl)}
                              className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                                playingAudioId === item.id 
                                  ? 'bg-indigo-600 text-white shadow-md' 
                                  : 'bg-white text-indigo-600 border border-indigo-200 hover:bg-indigo-50'
                              }`}
                            >
                              {playingAudioId === item.id ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                              {playingAudioId === item.id ? 'Stop' : 'Play'}
                            </button>
                          ) : (
                            <span className="text-[10px] text-gray-400 italic">Audio expired</span>
                          )}
                       </div>
                       
                       {item.transcript && (
                         <div className="text-xs text-gray-500 italic bg-white p-2 rounded border border-gray-100 line-clamp-2">
                            "{item.transcript}"
                         </div>
                       )}
                    </div>
                  ))}
               </div>
            )}
         </div>
      ) : (
        <div className="p-6">
          {error ? (
            <div className="flex items-center gap-2 text-red-600 bg-red-50 p-4 rounded-lg text-sm">
              <AlertCircle className="w-5 h-5" />
              {error}
            </div>
          ) : (
            <>
              {/* Main Display Area */}
              <div className="mb-6 p-5 bg-slate-50 rounded-xl border border-slate-100 min-h-[100px]">
                {matches.length > 0 ? (
                  <div className="leading-loose text-lg font-serif">
                    {matches.map((m, idx) => (
                      <span 
                        key={idx} 
                        className={`inline-block mr-1.5 transition-colors duration-300 px-1 rounded ${
                          m.matched 
                            ? 'text-emerald-700 bg-emerald-100/50 font-medium' 
                            : 'text-gray-400'
                        }`}
                      >
                        {m.word}
                      </span>
                    ))}
                  </div>
                ) : (
                   <div className="text-gray-400 italic leading-relaxed">
                    {targetText.split('\n').map((line, i) => <p key={i} className="mb-2">{line}</p>)}
                  </div>
                )}
              </div>

              {/* Analysis / Feedback Section */}
              {showResults && transcript.length > 0 && (
                <div className="mb-8 grid grid-cols-1 md:grid-cols-3 gap-4 animate-fade-in">
                  {/* Accuracy Card */}
                  <div className="bg-indigo-50 p-4 rounded-xl border border-indigo-100 flex flex-col items-center justify-center">
                     <div className="text-indigo-500 mb-2"><CheckCircle className="w-6 h-6" /></div>
                     <div className="text-3xl font-bold text-indigo-700">{accuracy}%</div>
                     <div className="text-xs font-bold text-indigo-400 uppercase tracking-wider">Accuracy</div>
                  </div>

                  {/* WPM Card */}
                  <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 flex flex-col items-center justify-center">
                     <div className="text-blue-500 mb-2"><Clock className="w-6 h-6" /></div>
                     <div className="text-3xl font-bold text-blue-700">{wpm}</div>
                     <div className={`text-xs font-bold uppercase tracking-wider ${feedback.pacingColor}`}>
                        WPM ({feedback.pacingText})
                     </div>
                  </div>

                  {/* Feedback Card */}
                  <div className="bg-purple-50 p-4 rounded-xl border border-purple-100 flex flex-col justify-center text-center">
                     <div className="text-purple-500 mb-2 mx-auto"><Zap className="w-6 h-6" /></div>
                     <p className="text-sm text-purple-800 font-medium leading-snug">
                       "{feedback.fluencyTip}"
                     </p>
                  </div>
                </div>
              )}

              {/* Controls */}
              <div className="flex items-center justify-center gap-4">
                
                {/* Play Current Recording Button */}
                {showResults && audioUrl && (
                   <button
                      onClick={togglePlayCurrent}
                      className={`flex items-center justify-center w-12 h-12 rounded-full transition-all ${
                         isPlayingCurrent
                         ? 'bg-indigo-600 text-white shadow-lg ring-4 ring-indigo-100'
                         : 'bg-white text-indigo-600 border border-indigo-100 hover:bg-indigo-50 hover:shadow-md'
                      }`}
                      title="Play Recording"
                   >
                      {isPlayingCurrent ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 pl-0.5" />}
                   </button>
                )}

                <button
                  onClick={toggleListening}
                  disabled={isStopping}
                  className={`flex items-center gap-2 px-8 py-4 rounded-full font-bold transition-all transform active:scale-95 ${
                    isListening || isStopping
                      ? 'bg-red-500 hover:bg-red-600 text-white ring-4 ring-red-100 shadow-lg' 
                      : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xl hover:shadow-2xl hover:-translate-y-0.5'
                  } ${isStopping ? 'opacity-80 cursor-wait' : ''}`}
                >
                  {isStopping ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Stopping...
                    </>
                  ) : isListening ? (
                    <>
                      <MicOff className="w-5 h-5 animate-pulse" />
                      Stop
                    </>
                  ) : (
                    <>
                      <Mic className="w-5 h-5" />
                      {showResults ? 'Record Again' : 'Start Recording'}
                    </>
                  )}
                </button>

                {transcript && !isListening && !isStopping && (
                  <button
                    onClick={() => {
                      setTranscript('');
                      setMatches([]);
                      setAccuracy(0);
                      setShowResults(false);
                      setAudioUrl(null);
                      setIsPlayingCurrent(false);
                    }}
                    className="p-4 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-full transition-all border border-transparent hover:border-indigo-100"
                    title="Reset"
                  >
                    <RefreshCcw className="w-5 h-5" />
                  </button>
                )}
              </div>
              
               <p className="text-center text-xs text-gray-400 mt-4 h-4">
                 {isStopping 
                   ? 'Finalizing analysis...' 
                   : isListening 
                     ? 'Listening... Read the text above.' 
                     : 'Press Start to record your pronunciation.'}
               </p>
            </>
          )}
        </div>
      )}
    </div>
  );
};
