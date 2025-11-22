import React, { useState, useMemo } from 'react';
import { SavedAnswer } from '../types';
import { AnswerSection } from './AnswerSection';
import { QuestionCard } from './QuestionCard'; // Import QuestionCard for consistent formatting
import { Trash2, Calendar, BookOpen, ChevronRight, ArrowLeft, Folder, Search, X, ChevronDown, ChevronUp } from 'lucide-react';

interface FavoritesViewProps {
  favorites: SavedAnswer[];
  onRemove: (id: string) => void;
  onBack: () => void;
}

export const FavoritesView: React.FC<FavoritesViewProps> = ({ favorites, onRemove, onBack }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTopicName, setSelectedTopicName] = useState<string | null>(null);
  const [expandedAnswerId, setExpandedAnswerId] = useState<string | null>(null);

  // 1. Search Logic
  const filteredFavorites = useMemo(() => {
    if (!searchQuery.trim()) return favorites;
    
    const query = searchQuery.toLowerCase();
    return favorites.filter(fav => 
      fav.topicName.toLowerCase().includes(query) ||
      fav.question.text.toLowerCase().includes(query) ||
      fav.answerData.sampleAnswers.some(a => a.english.toLowerCase().includes(query))
    );
  }, [favorites, searchQuery]);

  // 2. Group by Topic
  const groupedFavorites = useMemo(() => {
    const groups: Record<string, SavedAnswer[]> = {};
    filteredFavorites.forEach(fav => {
      if (!groups[fav.topicName]) {
        groups[fav.topicName] = [];
      }
      groups[fav.topicName].push(fav);
    });
    return groups;
  }, [filteredFavorites]);

  const topicNames = Object.keys(groupedFavorites).sort();

  // If a topic is selected, we show the list of cards for that topic
  const activeList = selectedTopicName ? groupedFavorites[selectedTopicName] : [];

  const toggleAnswerExpand = (id: string) => {
    setExpandedAnswerId(prev => prev === id ? null : id);
  };

  // Helper to get a summary of the question text (just the first line)
  const getQuestionSummary = (text: string) => {
    const parts = text.split(/You should say|:/i);
    return parts[0].length > 80 ? parts[0].substring(0, 80) + "..." : parts[0];
  };

  return (
    <div className="max-w-4xl mx-auto animate-fade-in pb-20">
       <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-gray-800 serif">My Collection</h2>
          <div className="text-sm text-gray-500 font-medium bg-white px-3 py-1 rounded-full border border-gray-200">
             {favorites.length} Saved
          </div>
       </div>

       {/* Search Bar */}
       <div className="relative mb-8">
         <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <Search className="h-5 w-5 text-gray-400" />
         </div>
         <input 
           type="text"
           value={searchQuery}
           onChange={(e) => setSearchQuery(e.target.value)}
           placeholder="Search by topic, question, or keyword..."
           className="w-full pl-11 pr-4 py-3 bg-white rounded-xl border border-gray-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:outline-none shadow-sm transition-all text-gray-700 placeholder-gray-400"
         />
         {searchQuery && (
           <button 
             onClick={() => setSearchQuery('')}
             className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-400 hover:text-gray-600"
           >
             <X className="h-5 w-5" />
           </button>
         )}
       </div>

       {favorites.length === 0 ? (
         <div className="text-center py-20 bg-white rounded-3xl border border-dashed border-gray-200">
            <div className="bg-indigo-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-indigo-300">
                <BookOpen className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-gray-600 mb-2">No saved answers yet</h3>
            <p className="text-gray-400">Tap the heart icon on any answer to save it here.</p>
            <button onClick={onBack} className="mt-6 text-indigo-600 font-bold hover:underline">Start Practicing</button>
         </div>
       ) : selectedTopicName ? (
          // --- VIEW 2: QUESTIONS INSIDE A TOPIC FOLDER ---
          <div className="animate-fade-in">
             <button 
               onClick={() => setSelectedTopicName(null)}
               className="flex items-center text-gray-500 hover:text-indigo-600 transition-colors mb-6 font-medium group"
             >
               <ArrowLeft className="w-4 h-4 mr-2 group-hover:-translate-x-1 transition-transform" />
               Back to Folders
             </button>

             <div className="flex items-center gap-3 mb-6">
                <div className="p-3 bg-amber-100 text-amber-600 rounded-xl">
                   <Folder className="w-6 h-6 fill-current" />
                </div>
                <h3 className="text-2xl font-bold text-gray-800">{selectedTopicName}</h3>
                <span className="ml-auto text-xs font-bold text-amber-600 bg-amber-50 px-2 py-1 rounded-full border border-amber-100">
                  {activeList?.length || 0} items
                </span>
             </div>

             <div className="space-y-6">
                {activeList?.map((item) => {
                   const isExpanded = expandedAnswerId === item.id;
                   return (
                     <div key={item.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden transition-all hover:shadow-md">
                        {/* Card Header / Question Summary */}
                        <div 
                          onClick={() => toggleAnswerExpand(item.id)}
                          className="p-5 cursor-pointer flex items-start gap-4 select-none bg-slate-50/50 hover:bg-slate-50"
                        >
                          <div className={`p-2 rounded-lg shrink-0 mt-0.5 transition-colors ${isExpanded ? 'bg-indigo-600 text-white' : 'bg-indigo-100 text-indigo-600'}`}>
                             {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                          </div>
                          <div className="flex-1">
                             <div className="flex items-center gap-2 mb-2">
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wide ${item.part === 'Part 1' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'}`}>
                                  {item.part}
                                </span>
                                <span className="text-xs text-gray-400 flex items-center gap-1">
                                  <Calendar className="w-3 h-3"/> {new Date(item.timestamp).toLocaleDateString()}
                                </span>
                             </div>
                             {/* Summary Text only */}
                             <h4 className={`font-bold text-lg leading-snug transition-colors ${isExpanded ? 'text-indigo-700' : 'text-gray-800'}`}>
                               {getQuestionSummary(item.question.text)}
                             </h4>
                             {item.question.translation && !isExpanded && (
                               <p className="text-sm text-gray-500 mt-1 truncate">{item.question.translation}</p>
                             )}
                          </div>
                          <button 
                             onClick={(e) => {
                               e.stopPropagation();
                               onRemove(item.id);
                               if (activeList.length <= 1) setSelectedTopicName(null); // Go back if last item removed
                             }}
                             className="p-2 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-full transition-colors"
                             title="Remove"
                           >
                             <Trash2 className="w-4 h-4" />
                           </button>
                        </div>

                        {/* Expanded Content */}
                        {isExpanded && (
                           <div className="border-t border-gray-100 p-5 bg-white animate-fade-in space-y-6">
                              
                              {/* Full Formatted Question Card (Identical to Practice Mode) */}
                              <div className="bg-gray-50 rounded-xl border border-gray-200 overflow-hidden">
                                 <QuestionCard question={item.question} isActive={false} />
                              </div>

                              {/* Answer Section (Simple Mode: No Tools, but Content is visible) */}
                              <AnswerSection 
                                data={item.answerData}
                                questionText={item.question.text}
                                isFavorited={true}
                                onToggleFavorite={() => {
                                  onRemove(item.id);
                                  if (activeList.length <= 1) setSelectedTopicName(null);
                                }}
                                simpleMode={true} // Strict simplified view (No Mic/Expander) but keeps Highlights
                              />
                           </div>
                        )}
                     </div>
                   );
                })}
             </div>
          </div>
       ) : (
          // --- VIEW 1: TOPIC FOLDERS GRID ---
          <div>
             {topicNames.length === 0 ? (
               <div className="text-center py-12">
                  <p className="text-gray-500">No matches found for "{searchQuery}".</p>
               </div>
             ) : (
               <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {topicNames.map(topicName => (
                    <button 
                      key={topicName}
                      onClick={() => setSelectedTopicName(topicName)}
                      className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md hover:border-indigo-200 transition-all flex items-center gap-4 group text-left"
                    >
                       <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-500 flex items-center justify-center group-hover:bg-amber-100 group-hover:scale-110 transition-all">
                          <Folder className="w-6 h-6 fill-current" />
                       </div>
                       <div className="flex-1 min-w-0">
                          <h4 className="font-bold text-gray-800 truncate group-hover:text-indigo-700 transition-colors text-lg">
                            {topicName}
                          </h4>
                          <p className="text-sm text-gray-400 mt-0.5">
                             {groupedFavorites[topicName].length} {groupedFavorites[topicName].length === 1 ? 'Answer' : 'Answers'}
                          </p>
                       </div>
                       <ChevronRight className="w-5 h-5 text-gray-300 group-hover:text-indigo-400 group-hover:translate-x-1 transition-all" />
                    </button>
                  ))}
               </div>
             )}
          </div>
       )}
    </div>
  );
};