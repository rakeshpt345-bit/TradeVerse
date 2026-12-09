import { BookOpen, CheckCircle2, Play } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Card from '../ui/Card';

const LEARNING_TABS = ['Beginner Guide', 'Trading Strategies', 'Market Basics'];

const QUICK_TOPICS = [
  'What is Stock Market?',
  'How Trading Works?',
  'Buy vs Sell',
  'Risk Management',
];

export default function LearningPreviewCard() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('Beginner Guide');

  return (
    <Card className="p-4 sm:p-5 flex flex-col justify-between h-full">
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-sky-400" />
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Learning Center
            </h3>
          </div>
          <button
            type="button"
            onClick={() => navigate('/learning')}
            className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
          >
            View All →
          </button>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-1.5 mb-3">
          {LEARNING_TABS.map((tab) => {
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all ${
                  active
                    ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/25'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>

        {/* Featured Banner + Topic Checklist */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
          <div
            onClick={() => navigate('/learning')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter') navigate('/learning');
            }}
            className="sm:col-span-7 cursor-pointer relative overflow-hidden rounded-xl p-3.5 min-h-[118px] flex flex-col justify-between bg-gradient-to-br from-[#0e3a38] via-[#0c273b] to-[#0d182f] border border-emerald-500/25 group"
          >
            <div
              className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-emerald-400/20 blur-xl"
              aria-hidden="true"
            />
            <span className="inline-block w-fit px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-semibold">
              {activeTab}
            </span>
            <div className="mt-3 flex items-end justify-between gap-2">
              <div>
                <p className="text-xs sm:text-sm font-display font-bold text-white leading-snug">
                  Stock Market Basics for Beginners
                </p>
                <p className="text-[10px] text-emerald-200/80 mt-1">12 min • Beginner</p>
              </div>
              <span className="h-8 w-8 rounded-full bg-emerald-500/90 group-hover:bg-emerald-400 text-white flex items-center justify-center shrink-0 shadow-lg transition-colors">
                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
              </span>
            </div>
          </div>

          <ul className="sm:col-span-5 space-y-2">
            {QUICK_TOPICS.map((topic) => (
              <li key={topic}>
                <button
                  type="button"
                  onClick={() => navigate('/learning')}
                  className="w-full flex items-center gap-2 text-left text-xs text-slate-700 dark:text-slate-200 hover:text-emerald-500 dark:hover:text-emerald-400 transition-colors"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span className="truncate font-medium">{topic}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Card>
  );
}
