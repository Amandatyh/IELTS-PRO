
import React from 'react';
import { MockExamSession } from '../types';
import { Calendar, Clock, ChevronRight, Award, MessageSquare } from 'lucide-react';

interface MockExamHistoryProps {
  sessions: MockExamSession[];
  onSelectSession: (session: MockExamSession) => void;
  onStartNew: () => void;
}

export const MockExamHistory: React.FC<MockExamHistoryProps> = ({ sessions, onSelectSession, onStartNew }) => {
  return (
    <div className="max-w-4xl mx-auto animate-fade-in pb-12">
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-800 serif">Mock Exam History</h2>
          <p className="text-gray-500 mt-1">Review your past performance and feedback.</p>
        </div>
        <button 
          onClick={onStartNew}
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-3 rounded-xl font-bold shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2"
        >
          <MessageSquare className="w-5 h-5" />
          Start New Exam
        </button>
      </div>

      {sessions.length === 0 ? (
        <div className="bg-white rounded-3xl border border-dashed border-gray-200 p-12 text-center">
           <div className="bg-indigo-50 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6 text-indigo-300">
              <Award className="w-10 h-10" />
           </div>
           <h3 className="text-xl font-bold text-gray-700 mb-2">No exams taken yet</h3>
           <p className="text-gray-500 mb-8">Take a full mock exam to get an estimated Band score and detailed feedback.</p>
           <button onClick={onStartNew} className="text-indigo-600 font-bold hover:underline">Start your first exam now</button>
        </div>
      ) : (
        <div className="grid gap-4">
           {sessions.sort((a, b) => b.timestamp - a.timestamp).map((session) => (
             <button 
                key={session.id}
                onClick={() => onSelectSession(session)}
                className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md hover:border-indigo-200 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 group text-left"
             >
                <div className="flex items-start gap-4">
                   <div className={`w-16 h-16 rounded-2xl flex flex-col items-center justify-center shrink-0 ${
                      session.overallFeedback 
                      ? 'bg-gradient-to-br from-indigo-500 to-purple-600 text-white' 
                      : 'bg-gray-100 text-gray-400'
                   }`}>
                      <span className="text-xs font-bold uppercase opacity-80">Band</span>
                      <span className="text-2xl font-bold">{session.overallFeedback?.band || "?"}</span>
                   </div>
                   
                   <div>
                      <h4 className="font-bold text-gray-800 text-lg group-hover:text-indigo-700 transition-colors">
                         {new Date(session.timestamp).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                      </h4>
                      <div className="flex items-center gap-4 mt-2 text-sm text-gray-500">
                         <span className="flex items-center gap-1">
                            <Clock className="w-4 h-4" /> 
                            {new Date(session.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                         </span>
                         <span className="flex items-center gap-1">
                            <MessageSquare className="w-4 h-4" />
                            {session.turns.filter(t => t.role === 'user').length} Answers
                         </span>
                      </div>
                   </div>
                </div>

                <div className="flex items-center gap-2 md:pl-8 md:border-l md:border-gray-100">
                   <span className="text-sm font-bold text-indigo-600 group-hover:translate-x-1 transition-transform">View Report</span>
                   <ChevronRight className="w-5 h-5 text-indigo-400" />
                </div>
             </button>
           ))}
        </div>
      )}
    </div>
  );
};
