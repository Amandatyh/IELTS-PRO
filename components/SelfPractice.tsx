
import React, { useState, useRef, useEffect } from 'react';
import { Mic, MicOff, Play, Pause, RefreshCw, Sparkles, ChevronRight, CheckCircle, AlertTriangle, Loader2, Volume2, StopCircle, Languages, Heart } from 'lucide-react';
import { analyzeUserPractice, generateSpeech, translateText, lookupWord } from '../services/geminiService';
import { PracticeFeedback, WordTranslation } from '../types';
import { useAudioPlayer } from '../hooks/useAudioPlayer';
import { InteractiveText, LookupModal } from './AnswerSection';

interface SelfPracticeProps {
  questionText: string;
  onSave?: (text: string, title: string, translation?: string) => void;
}

export const SelfPractice: React.FC<SelfPracticeProps> = ({ questionText, onSave }) => {
  // Recording State
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  
  // Analysis State
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [feedback, setFeedback] = useState<PracticeFeedback | null>(null);
  
  // Translation State
  const [translatedVersion, setTranslatedVersion] = useState<string | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);

  // Save State
  const [isSaved, setIsSaved] = useState(false);

  // Word Lookup State (for Native Polish)
  const [lookupResult, setLookupResult] = useState<WordTranslation | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState(false);

  // Audio Refs
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<any>(null);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  
  // Playback State (User recording)
  const [isPlayingUserAudio, setIsPlayingUserAudio] = useState(false);

  // TTS Player (Feedback)
  const { playAudio, stopAudio, isPlaying: isPlayingTTS } = useAudioPlayer();
  const [isLoadingTTS, setIsLoadingTTS] = useState(false);

  useEffect(() => {
    // Reset state when question changes
    setTranscript('');
    setFeedback(null);
    setAudioUrl(null);
    setRecordingDuration(0);
    setTranslatedVersion(null);
    setIsSaved(false);
    setLookupResult(null);
    setIsLookingUp(false);
    setLookupError(false);
  }, [questionText]);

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
    }

    return () => {
       stopRecordingProcess();
    };
  }, []);

  const stopRecordingProcess = () => {
    if (recognitionRef.current) recognitionRef.current.stop();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
    }
    if (timerRef.current) clearInterval(timerRef.current);
    setIsListening(false);
  };

  const startRecording = async () => {
    setFeedback(null);
    setAudioUrl(null);
    setTranscript('');
    setTranslatedVersion(null);
    setIsSaved(false);
    setRecordingDuration(0);
    audioChunksRef.current = [];
    setLookupResult(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(audioBlob);
        setAudioUrl(url);
      };

      mediaRecorder.start();
      if (recognitionRef.current) recognitionRef.current.start();
      
      setIsListening(true);
      
      // Timer
      const start = Date.now();
      timerRef.current = setInterval(() => {
        setRecordingDuration(Math.floor((Date.now() - start) / 1000));
      }, 1000);

    } catch (err) {
      console.error("Microphone error", err);
      alert("Could not access microphone.");
    }
  };

  const handleAnalyze = async () => {
    if (!transcript.trim()) return;
    
    setIsAnalyzing(true);
    try {
      const result = await analyzeUserPractice(questionText, transcript);
      setFeedback(result);
    } catch (err) {
      console.error("Analysis failed", err);
      alert("Failed to analyze answer. Please try again.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleTranslate = async () => {
     if (translatedVersion) {
        setTranslatedVersion(null); // Toggle off
        return;
     }
     if (!feedback?.betterVersion) return;

     setIsTranslating(true);
     try {
        const result = await translateText(feedback.betterVersion);
        setTranslatedVersion(result);
     } catch (e) {
        console.error(e);
     } finally {
        setIsTranslating(false);
     }
  };

  const handleSave = () => {
     if (onSave && feedback?.betterVersion) {
        onSave(feedback.betterVersion, "Native Polish (Practice)", translatedVersion || "");
        setIsSaved(true);
     }
  };

  const toggleUserAudio = () => {
    if (!audioUrl) return;
    
    if (isPlayingUserAudio) {
      currentAudioRef.current?.pause();
      setIsPlayingUserAudio(false);
    } else {
      const audio = new Audio(audioUrl);
      currentAudioRef.current = audio;
      audio.onended = () => setIsPlayingUserAudio(false);
      audio.play();
      setIsPlayingUserAudio(true);
    }
  };

  const handlePlayImproved = async () => {
    if (!feedback?.betterVersion) return;
    
    if (isPlayingTTS) {
      stopAudio();
      return;
    }

    setIsLoadingTTS(true);
    try {
      const audioData = await generateSpeech(feedback.betterVersion, 'Puck');
      await playAudio(audioData);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoadingTTS(false);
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

  const closeLookup = () => {
    setLookupResult(null);
    setIsLookingUp(false);
    setLookupError(false);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-teal-100 overflow-hidden animate-fade-in-up relative">
      {/* Header */}
      <div className="px-6 py-4 border-b border-teal-100 flex items-center gap-2 bg-gradient-to-r from-teal-50 to-white">
         <div className="p-1.5 bg-teal-100 text-teal-600 rounded-lg">
            <Mic className="w-5 h-5" />
         </div>
         <div>
           <h3 className="font-bold text-gray-800">Free Practice (自由练习)</h3>
           <p className="text-xs text-gray-500">Answer in your own words & get AI feedback</p>
         </div>
      </div>

      <div className="p-6">
        
        {/* Recording Controls */}
        <div className="flex flex-col items-center justify-center mb-6">
           <div className="mb-4 text-4xl font-mono font-light text-gray-600 tracking-wider">
             {formatTime(recordingDuration)}
           </div>
           
           <div className="flex items-center gap-4">
              <button
                onClick={isListening ? stopRecordingProcess : startRecording}
                className={`
                   w-16 h-16 rounded-full flex items-center justify-center transition-all shadow-lg
                   ${isListening 
                      ? 'bg-red-500 hover:bg-red-600 text-white ring-4 ring-red-100 animate-pulse' 
                      : 'bg-teal-600 hover:bg-teal-700 text-white hover:scale-105'
                   }
                `}
              >
                 {isListening ? <MicOff className="w-8 h-8" /> : <Mic className="w-8 h-8" />}
              </button>
              
              {audioUrl && !isListening && (
                <button 
                  onClick={toggleUserAudio}
                  className="w-12 h-12 rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200 flex items-center justify-center transition-all"
                  title="Play your recording"
                >
                   {isPlayingUserAudio ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 pl-0.5" />}
                </button>
              )}
           </div>
        </div>

        {/* Transcript Input */}
        <div className="mb-6">
           <label className="block text-sm font-bold text-gray-600 mb-2">Your Answer Transcript:</label>
           <textarea 
             value={transcript}
             onChange={(e) => setTranscript(e.target.value)}
             disabled={isListening}
             placeholder="Start recording to see text here. You can also edit this text manually before analyzing."
             className="w-full p-4 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:ring-2 focus:ring-teal-500 focus:border-transparent transition-all min-h-[100px] resize-none text-gray-700 leading-relaxed"
           />
           
           {!isListening && transcript.trim().length > 3 && !feedback && (
              <button 
                 onClick={handleAnalyze}
                 disabled={isAnalyzing}
                 className="mt-3 w-full py-3 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold shadow-sm hover:shadow flex items-center justify-center gap-2 transition-all"
              >
                 {isAnalyzing ? (
                    <>
                       <Loader2 className="w-5 h-5 animate-spin" />
                       Analyzing...
                    </>
                 ) : (
                    <>
                       <Sparkles className="w-5 h-5" />
                       Analyze My Answer
                    </>
                 )}
              </button>
           )}
        </div>

        {/* Feedback Result */}
        {feedback && (
           <div className="animate-fade-in space-y-6 border-t-2 border-dashed border-teal-100 pt-6">
              
              {/* Band Score & Comment */}
              <div className="bg-gradient-to-br from-slate-800 to-slate-900 text-white p-5 rounded-xl shadow-md relative overflow-hidden">
                 <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full -mr-10 -mt-10 blur-2xl"></div>
                 <div className="flex justify-between items-start relative z-10">
                    <div>
                       <p className="text-teal-300 text-xs font-bold uppercase tracking-wider mb-1">Estimated Score</p>
                       <h4 className="text-3xl font-bold text-white">Band {feedback.estimatedBand}</h4>
                    </div>
                 </div>
                 <div className="mt-4 pt-4 border-t border-white/10 text-sm text-slate-300 leading-relaxed">
                    {feedback.overallComment}
                 </div>
              </div>

              {/* Improvements Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                 
                 {/* Better Version */}
                 <div className="bg-teal-50 rounded-xl p-5 border border-teal-100">
                    <div className="flex items-center justify-between mb-3">
                        <h4 className="text-teal-800 font-bold flex items-center gap-2">
                           <Sparkles className="w-4 h-4" /> Native Polish
                        </h4>
                        
                        {/* Tools: Save, Translate */}
                        <div className="flex gap-1">
                           {onSave && (
                              <button 
                                 onClick={handleSave}
                                 disabled={isSaved}
                                 className={`p-1.5 rounded-md transition-all ${isSaved ? 'text-green-500 bg-green-50' : 'text-gray-400 hover:text-pink-500 hover:bg-white'}`}
                                 title="Save to Collection"
                              >
                                 {isSaved ? <CheckCircle className="w-4 h-4" /> : <Heart className="w-4 h-4" />}
                              </button>
                           )}
                           <button 
                              onClick={handleTranslate}
                              className={`p-1.5 rounded-md transition-all ${translatedVersion ? 'text-teal-600 bg-white' : 'text-gray-400 hover:text-teal-600 hover:bg-white'}`}
                              title="Translate"
                           >
                              {isTranslating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Languages className="w-4 h-4" />}
                           </button>
                        </div>
                    </div>
                    
                    {/* Interactive Text for Better Version */}
                    <div className="mb-4">
                       <InteractiveText 
                          text={feedback.betterVersion} 
                          onWordClick={handleWordClick} 
                          textStyle="text-sm text-gray-700 leading-relaxed italic"
                       />
                    </div>
                    
                    {translatedVersion && (
                       <div className="mb-4 pt-3 border-t border-teal-100/50 animate-fade-in">
                          <p className="text-sm text-teal-800/80 leading-relaxed">
                             {translatedVersion}
                          </p>
                       </div>
                    )}

                    <button 
                       onClick={handlePlayImproved}
                       className="text-xs font-bold flex items-center gap-2 text-teal-700 hover:text-teal-900 bg-white px-3 py-2 rounded-lg shadow-sm border border-teal-100 transition-all"
                    >
                       {isLoadingTTS ? <Loader2 className="w-3 h-3 animate-spin" /> : isPlayingTTS ? <StopCircle className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                       {isPlayingTTS ? "Stop Audio" : "Hear Native Version"}
                    </button>
                 </div>

                 {/* Corrections */}
                 <div className="space-y-3">
                    <h4 className="text-gray-800 font-bold flex items-center gap-2">
                       <RefreshCw className="w-4 h-4 text-orange-500" /> Corrections
                    </h4>
                    {feedback.corrections.length === 0 ? (
                       <div className="text-sm text-gray-500 italic">Great job! No major errors detected.</div>
                    ) : (
                       feedback.corrections.map((item, idx) => (
                          <div key={idx} className="bg-orange-50 p-3 rounded-lg border border-orange-100 text-sm">
                             <div className="flex items-center gap-2 mb-1">
                                <span className="text-red-500 line-through text-xs opacity-70">{item.original}</span>
                                <ChevronRight className="w-3 h-3 text-gray-400" />
                                <span className="text-green-600 font-bold">{item.correction}</span>
                             </div>
                             <p className="text-xs text-gray-500 mt-1">{item.reason}</p>
                          </div>
                       ))
                    )}
                 </div>

              </div>
           </div>
        )}

      </div>

      {/* Lookup Modal for Native Polish section */}
      <LookupModal 
        isLookingUp={isLookingUp} 
        error={lookupError} 
        result={lookupResult} 
        onClose={closeLookup} 
      />
    </div>
  );
};
