
import React, { useState } from 'react';
import { Topic } from '../types';
import { 
  BookOpen, Globe, Heart, Briefcase, Layers, 
  Cpu, Trees, Plane, GraduationCap, Users, Smile, Coffee,
  Search, Sparkles, ArrowRight, Loader2, X, FolderPlus
} from 'lucide-react';

interface TopicSelectorProps {
  topics: Topic[];
  onSelectTopic: (topic: Topic) => void;
  onCustomTopic: (topicName: string) => void;
  onDeleteTopic: (topicId: string) => void;
  isAnalyzing: boolean;
}

export const TopicSelector: React.FC<TopicSelectorProps> = ({ 
  topics,
  onSelectTopic, 
  onCustomTopic, 
  onDeleteTopic,
  isAnalyzing 
}) => {
  const [customInput, setCustomInput] = useState('');
  
  // Group topics by category - Dynamic grouping now
  const categories = Array.from(new Set(topics.map(t => t.category)));

  const getCategoryIcon = (cat: string) => {
    switch(cat) {
      case 'Personal': return <Smile className="w-5 h-5" />;
      case 'Hobbies': return <Heart className="w-5 h-5" />;
      case 'Technology': return <Cpu className="w-5 h-5" />;
      case 'Environment': return <Trees className="w-5 h-5" />;
      case 'Education': return <GraduationCap className="w-5 h-5" />;
      case 'Travel': return <Plane className="w-5 h-5" />;
      case 'Social Issues': return <Users className="w-5 h-5" />;
      default: return <FolderPlus className="w-5 h-5" />; // Fallback for custom categories
    }
  };

  const getCategoryColor = (cat: string) => {
     switch(cat) {
      case 'Personal': return 'text-orange-600';
      case 'Hobbies': return 'text-pink-600';
      case 'Technology': return 'text-blue-600';
      case 'Environment': return 'text-green-600';
      case 'Education': return 'text-indigo-600';
      case 'Travel': return 'text-cyan-600';
      case 'Social Issues': return 'text-purple-600';
      default: return 'text-teal-600'; // Fallback for custom categories
    }
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (customInput.trim()) {
      onCustomTopic(customInput);
      setCustomInput(''); // Clear input after submitting
    }
  };

  return (
    <div className="w-full animate-fade-in pb-12">
      <h2 className="text-2xl font-bold text-gray-800 mb-8 serif text-center">Choose Your Practice Topic</h2>
      
      {/* Custom Topic Input */}
      <div className="max-w-3xl mx-auto mb-12">
        <div className="bg-white p-6 rounded-2xl border border-indigo-100 shadow-lg shadow-indigo-50">
          <h3 className="text-lg font-bold text-indigo-900 mb-4 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-600 fill-indigo-100" />
            Add Custom Topic
          </h3>
          <form onSubmit={handleCustomSubmit} className="flex gap-3">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <Search className="h-5 w-5 text-gray-400" />
              </div>
              <input 
                type="text" 
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                placeholder="Enter any topic (e.g., Cryptocurrency, K-Pop...)"
                className="w-full pl-11 pr-4 py-3.5 bg-gray-50 rounded-xl border border-gray-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:outline-none transition-all text-gray-800 placeholder-gray-400"
                disabled={isAnalyzing}
              />
            </div>
            <button 
              type="submit" 
              disabled={isAnalyzing || !customInput.trim()}
              className={`px-6 py-3.5 rounded-xl font-bold text-white transition-all shadow-md flex items-center gap-2 ${
                isAnalyzing || !customInput.trim()
                  ? 'bg-indigo-300 cursor-not-allowed'
                  : 'bg-indigo-600 hover:bg-indigo-700 hover:shadow-lg active:scale-95'
              }`}
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span className="hidden sm:inline">Analyzing...</span>
                </>
              ) : (
                <>
                  <span className="hidden sm:inline">Add</span>
                  <ArrowRight className="w-5 h-5" />
                </>
              )}
            </button>
          </form>
          <p className="mt-3 text-xs text-gray-500 ml-1">
             Enter a topic. AI will auto-categorize it or create a new category if needed.
          </p>
        </div>
      </div>

      {/* Categories Grid */}
      <div className="space-y-10">
        {categories.map((category) => (
          <div key={category} className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm transition-all hover:shadow-md">
            <div className={`flex items-center space-x-3 mb-5 ${getCategoryColor(category)}`}>
              <div className="p-2 bg-slate-50 rounded-lg">
                {getCategoryIcon(category)}
              </div>
              <h3 className="font-bold text-lg tracking-wide">{category}</h3>
            </div>
            
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {topics.filter(t => t.category === category).map((topic) => (
                <div key={topic.id} className="relative group">
                  <button
                    onClick={() => onSelectTopic(topic)}
                    disabled={isAnalyzing}
                    className={`w-full flex flex-col items-center p-4 bg-slate-50 hover:bg-white rounded-xl border border-transparent hover:border-indigo-200 hover:shadow-md transition-all duration-200 transform hover:-translate-y-1 ${
                      isAnalyzing ? 'opacity-50 cursor-not-allowed' : ''
                    }`}
                  >
                    <span className="text-3xl mb-3 group-hover:scale-110 transition-transform duration-200 filter drop-shadow-sm">
                      {topic.icon}
                    </span>
                    <span className="font-medium text-gray-700 group-hover:text-indigo-700 text-center text-sm leading-snug w-full line-clamp-2">
                      {topic.name}
                    </span>
                  </button>

                  {/* Delete Button - Only show for custom topics or give user control over all */}
                  {/* Allowing delete for all gives user full control */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteTopic(topic.id);
                    }}
                    className="absolute -top-2 -right-2 bg-white text-red-400 hover:text-red-600 hover:bg-red-50 border border-gray-200 rounded-full p-1.5 shadow-sm opacity-0 group-hover:opacity-100 transition-opacity z-10"
                    title="Delete Topic"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
