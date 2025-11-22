
import React, { useState, useEffect, useRef } from 'react';
import { TopicSelector } from './components/TopicSelector';
import { LoadingSpinner } from './components/LoadingSpinner';
import { QuestionCard } from './components/QuestionCard';
import { AnswerSection } from './components/AnswerSection';
import { FavoritesView } from './components/FavoritesView';
import { MockExamView } from './components/MockExamView';
import { MockExamHistory } from './components/MockExamHistory'; // Import History
import { generateQuestionsForTopic, generateIeltsAnswer, categorizeTopic } from './services/geminiService';
import { IeltsPart, Topic, QuestionData, GeneratedResponse, LoadingState, SavedAnswer, MockExamSession } from './types';
import { TOPICS as INITIAL_TOPICS } from './constants';
import { GraduationCap, ChevronLeft, RefreshCw, Heart, MessagesSquare } from 'lucide-react';

function App() {
  // App State
  const [viewMode, setViewMode] = useState<'practice' | 'favorites' | 'mock_exam' | 'mock_active' | 'mock_review'>('practice');
  const [currentPart, setCurrentPart] = useState<IeltsPart>(IeltsPart.Part1);
  
  // Lifted Topic State to support adding/deleting
  const [allTopics, setAllTopics] = useState<Topic[]>(INITIAL_TOPICS);
  const [selectedTopic, setSelectedTopic] = useState<Topic | null>(null);
  
  const [questions, setQuestions] = useState<QuestionData[]>([]);
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);
  const [generatedAnswer, setGeneratedAnswer] = useState<GeneratedResponse | null>(null);
  const [loadingState, setLoadingState] = useState<LoadingState>('idle');
  const [error, setError] = useState<string | null>(null);

  // Favorites State
  const [savedAnswers, setSavedAnswers] = useState<SavedAnswer[]>(() => {
    try {
      const saved = localStorage.getItem('ielts_favorites');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      console.error("Failed to load favorites", e);
      return [];
    }
  });

  // Mock Exam History State
  const [mockSessions, setMockSessions] = useState<MockExamSession[]>(() => {
    try {
      const saved = localStorage.getItem('ielts_mock_sessions');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      console.error("Failed to load mock sessions", e);
      return [];
    }
  });
  
  const [selectedSession, setSelectedSession] = useState<MockExamSession | undefined>(undefined);

  // Persist data
  useEffect(() => {
    localStorage.setItem('ielts_favorites', JSON.stringify(savedAnswers));
  }, [savedAnswers]);

  useEffect(() => {
    localStorage.setItem('ielts_mock_sessions', JSON.stringify(mockSessions));
  }, [mockSessions]);

  // Ref to track the latest question requested to avoid race conditions
  const latestQuestionIdRef = useRef<string | null>(null);

  // Handlers
  const handlePartChange = (part: IeltsPart) => {
    setViewMode('practice'); // Switch back to practice mode
    setCurrentPart(part);
    // Reset state when switching parts
    setSelectedTopic(null);
    setQuestions([]);
    setGeneratedAnswer(null);
    setActiveQuestionId(null);
    setError(null);
    latestQuestionIdRef.current = null;
  };

  const handleGenerateAnswer = async (question: QuestionData) => {
    latestQuestionIdRef.current = question.id;
    setLoadingState('generating_answer');
    setError(null);
    setGeneratedAnswer(null); // Clear previous answer

    try {
      const response = await generateIeltsAnswer(question.text, currentPart, question.subPart);
      
      // Only update state if the response corresponds to the currently active request
      if (latestQuestionIdRef.current === question.id) {
        setGeneratedAnswer(response);
        setLoadingState('idle');
      }
    } catch (err) {
      if (latestQuestionIdRef.current === question.id) {
        console.error(err);
        setError("Failed to generate answer. Please try again.");
        setLoadingState('idle');
      }
    }
  };

  const handleTopicSelect = async (topic: Topic) => {
    setSelectedTopic(topic);
    setLoadingState('generating_questions');
    setError(null);
    setGeneratedAnswer(null);
    
    try {
      const newQuestions = await generateQuestionsForTopic(topic.name, currentPart);
      setQuestions(newQuestions);
      
      // Automatically select and generate answer for the first question
      if (newQuestions.length > 0) {
        const firstQuestion = newQuestions[0];
        setActiveQuestionId(firstQuestion.id);
        handleGenerateAnswer(firstQuestion);
      } else {
        setLoadingState('idle');
      }
    } catch (err) {
      console.error(err);
      setError("Failed to generate questions. Please verify your API key or try again.");
      setLoadingState('error');
      setSelectedTopic(null); // Go back
    }
  };

  const handleCustomTopic = async (input: string) => {
    setLoadingState('generating_questions'); // Reusing this state to show spinner
    setError(null);
    
    try {
      // Get list of current unique categories to pass to Gemini
      const currentCategories = Array.from(new Set(allTopics.map(t => t.category)));

      // 1. Analyze and categorize the raw input, allowing new categories
      const customTopic = await categorizeTopic(input, currentCategories);
      
      // 2. Add to local list of topics (if it doesn't exist with same ID/Name ideally, but we use timestamp ID)
      setAllTopics(prev => [customTopic, ...prev]);

      // 3. Set as selected topic immediately
      setSelectedTopic(customTopic);
      
      // 4. Generate questions for the refined topic name
      const newQuestions = await generateQuestionsForTopic(customTopic.name, currentPart);
      setQuestions(newQuestions);
      
      // 5. Proceed to generate answer for the first question
      if (newQuestions.length > 0) {
        const firstQuestion = newQuestions[0];
        setActiveQuestionId(firstQuestion.id);
        handleGenerateAnswer(firstQuestion);
      } else {
        setLoadingState('idle');
      }
    } catch (err) {
      console.error(err);
      setError("Failed to process custom topic. Please try again.");
      setLoadingState('idle');
      setSelectedTopic(null);
    }
  };

  const handleDeleteTopic = (topicId: string) => {
    setAllTopics(prev => prev.filter(t => t.id !== topicId));
    
    // If deleting the currently selected topic, go back
    if (selectedTopic?.id === topicId) {
      handleBackToTopics();
    }
  };

  const handleBackToTopics = () => {
    setSelectedTopic(null);
    setQuestions([]);
    setGeneratedAnswer(null);
    setActiveQuestionId(null);
    latestQuestionIdRef.current = null;
  };

  // Favorites Logic
  const toggleFavorite = () => {
    if (!activeQuestionId || !generatedAnswer || !selectedTopic) return;

    const question = questions.find(q => q.id === activeQuestionId);
    if (!question) return;

    setSavedAnswers(prev => {
      const exists = prev.some(p => p.id === question.id);
      if (exists) {
        return prev.filter(p => p.id !== question.id);
      } else {
        return [...prev, {
          id: question.id,
          timestamp: Date.now(),
          question: question,
          answerData: generatedAnswer,
          part: currentPart,
          topicName: selectedTopic.name
        }];
      }
    });
  };

  const handleSaveCustomAnswer = (text: string, title: string, translation: string = "") => {
    if (!activeQuestionId || !selectedTopic) return;
    const activeQ = questions.find(q => q.id === activeQuestionId);
    if (!activeQ) return;

    const customSave: SavedAnswer = {
      id: `${activeQ.id}-custom-${Date.now()}`, // Unique ID
      timestamp: Date.now(),
      question: activeQ,
      answerData: {
        sampleAnswers: [{
          title: title,
          english: text,
          chinese: translation || "Translation available via button in detailed view",
          vocabHighlights: [],
          phraseHighlights: [],
          patternHighlights: []
        }],
        examinerTip: "User generated custom answer or native polish.",
        cueCard: activeQ.subPart === 'Cue Card' ? activeQ.text : undefined
      },
      part: currentPart,
      topicName: selectedTopic.name
    };
    
    setSavedAnswers(prev => [...prev, customSave]);
  };

  // Mock Exam Logic
  const handleSaveMockSession = (session: MockExamSession) => {
    setMockSessions(prev => [session, ...prev]);
  };

  const handleSaveMockQandA = (savedItem: SavedAnswer) => {
    setSavedAnswers(prev => [...prev, savedItem]);
  };

  const isCurrentQuestionSaved = savedAnswers.some(s => s.id === activeQuestionId);

  const activeQuestion = questions.find(q => q.id === activeQuestionId);

  return (
    <div className="min-h-screen bg-slate-50 text-gray-800">
      
      {/* FULL SCREEN OVERLAYS FOR EXAM */}
      {viewMode === 'mock_active' && (
         <MockExamView 
            onExit={() => setViewMode('mock_exam')} 
            onSaveSession={handleSaveMockSession}
            onSaveToFavorites={handleSaveMockQandA}
         />
      )}

      {viewMode === 'mock_review' && selectedSession && (
         <MockExamView 
            onExit={() => setViewMode('mock_exam')}
            onSaveSession={() => {}} // Read only, won't resave
            onSaveToFavorites={handleSaveMockQandA}
            initialSession={selectedSession}
         />
      )}

      {/* Standard Header */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-slate-200 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <button onClick={() => setViewMode('practice')} className="flex items-center gap-2 text-indigo-700 hover:opacity-80">
              <GraduationCap className="w-8 h-8" />
              <span className="font-bold text-xl tracking-tight serif">IELTS Pro</span>
            </button>

            {/* Tab Switcher */}
            <div className="flex bg-slate-100 p-1 rounded-lg overflow-x-auto no-scrollbar max-w-[200px] sm:max-w-none">
              <button
                onClick={() => handlePartChange(IeltsPart.Part1)}
                className={`px-3 sm:px-4 py-1.5 rounded-md text-sm font-medium transition-all whitespace-nowrap ${
                  viewMode === 'practice' && currentPart === IeltsPart.Part1
                    ? 'bg-white text-indigo-600 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Part 1
              </button>
              <button
                onClick={() => handlePartChange(IeltsPart.Part2_3)}
                className={`px-3 sm:px-4 py-1.5 rounded-md text-sm font-medium transition-all whitespace-nowrap ${
                  viewMode === 'practice' && currentPart === IeltsPart.Part2_3
                    ? 'bg-white text-indigo-600 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Part 2&3
              </button>
              
              <div className="w-px bg-gray-300 mx-1 my-1"></div>
              
              {/* Mock Exam Tab */}
              <button
                onClick={() => setViewMode('mock_exam')}
                 className={`px-3 sm:px-4 py-1.5 rounded-md text-sm font-medium transition-all whitespace-nowrap flex items-center gap-1.5 ${
                  viewMode === 'mock_exam' || viewMode === 'mock_active' || viewMode === 'mock_review'
                    ? 'bg-white text-indigo-700 shadow-sm ring-1 ring-indigo-100'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                <MessagesSquare className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Mock Exam</span>
              </button>

              <div className="w-px bg-gray-300 mx-1 my-1"></div>

              <button
                onClick={() => setViewMode('favorites')}
                className={`px-3 sm:px-4 py-1.5 rounded-md text-sm font-medium transition-all flex items-center gap-1.5 ${
                  viewMode === 'favorites'
                    ? 'bg-white text-pink-600 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                <Heart className={`w-4 h-4 ${viewMode === 'favorites' ? 'fill-current' : ''}`} />
                <span className="hidden sm:inline">Collection</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {error && (
           <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded relative" role="alert">
            <strong className="font-bold">Error: </strong>
            <span className="block sm:inline">{error}</span>
          </div>
        )}

        {/* VIEW: MOCK EXAM LOBBY */}
        {viewMode === 'mock_exam' && (
          <MockExamHistory 
             sessions={mockSessions}
             onStartNew={() => setViewMode('mock_active')}
             onSelectSession={(s) => {
                setSelectedSession(s);
                setViewMode('mock_review');
             }}
          />
        )}

        {/* VIEW: FAVORITES */}
        {viewMode === 'favorites' && (
          <FavoritesView 
            favorites={savedAnswers}
            onRemove={(id) => setSavedAnswers(prev => prev.filter(p => p.id !== id))}
            onBack={() => setViewMode('practice')}
          />
        )}

        {/* VIEW: PRACTICE */}
        {viewMode === 'practice' && (
          <>
            {/* Sub-View: Topic Selection */}
            {!selectedTopic && !loadingState.includes('generating_questions') && (
              <TopicSelector 
                topics={allTopics}
                onSelectTopic={handleTopicSelect} 
                onCustomTopic={handleCustomTopic}
                onDeleteTopic={handleDeleteTopic}
                isAnalyzing={loadingState === 'generating_questions'}
              />
            )}

            {/* Sub-View: Loading */}
            {loadingState === 'generating_questions' && (
              <LoadingSpinner 
                message={
                  selectedTopic 
                    ? `Generating ${currentPart} questions for "${selectedTopic.name}"...` 
                    : "Analyzing topic, classifying, and generating questions..."
                } 
              />
            )}

            {/* Sub-View: Question & Answer Interface */}
            {selectedTopic && questions.length > 0 && loadingState !== 'generating_questions' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-fade-in">
                
                {/* Sidebar: Question List */}
                <div className="lg:col-span-4 space-y-6">
                  <button 
                    onClick={handleBackToTopics}
                    className="flex items-center text-gray-500 hover:text-indigo-600 transition-colors mb-4"
                  >
                    <ChevronLeft className="w-4 h-4 mr-1" />
                    Back to Topics
                  </button>

                  <div className="space-y-4">
                    <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider">
                      {currentPart} - {selectedTopic.name}
                    </h3>
                    
                    {questions.map((q) => (
                      <div 
                        key={q.id} 
                        onClick={() => {
                          if (activeQuestionId !== q.id) {
                            setActiveQuestionId(q.id);
                            handleGenerateAnswer(q);
                          }
                        }}
                        className="cursor-pointer"
                      >
                        <QuestionCard 
                          question={q} 
                          isActive={activeQuestionId === q.id}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Main Area: Answer Display */}
                <div className="lg:col-span-8">
                  {loadingState === 'generating_answer' ? (
                    <LoadingSpinner message="Drafting a Band 8.0 model answer & analyzing vocabulary..." />
                  ) : generatedAnswer && activeQuestion ? (
                    <AnswerSection 
                      data={generatedAnswer} 
                      questionText={activeQuestion.text}
                      isFavorited={isCurrentQuestionSaved}
                      onToggleFavorite={toggleFavorite}
                      onSaveCustomAnswer={handleSaveCustomAnswer}
                    />
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center text-center p-12 bg-white rounded-2xl border border-dashed border-gray-300 text-gray-400 min-h-[400px]">
                      <div className="bg-slate-50 p-4 rounded-full mb-4">
                        <RefreshCw className="w-8 h-8 text-gray-300" />
                      </div>
                      <p className="text-lg font-medium">Select a question to view the model answer</p>
                      <p className="text-sm">AI will create a high-scoring answer with vocabulary breakdown.</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default App;
