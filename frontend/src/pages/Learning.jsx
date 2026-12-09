import { BookOpen, CheckCircle2, Clock, GraduationCap, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import Card from '../components/ui/Card';
import { MOCK_LEARNING_MODULES } from '../services/mockData';
import { loadUserAccountData, saveUserAccountData } from '../utils/storage';

const CATEGORIES = ['All', 'Beginner Guide', 'Market Basics', 'Trading Strategies', 'Risk Management'];

export default function Learning() {
  const userId = useSelector((state) => state.auth.user?.id);
  const [category, setCategory] = useState('All');
  const [completedIds, setCompletedIds] = useState(() => {
    if (!userId) return [];
    return loadUserAccountData(userId).completedLessons || [];
  });
  const [selectedId, setSelectedId] = useState(MOCK_LEARNING_MODULES[0].id);

  useEffect(() => {
    if (userId) {
      saveUserAccountData(userId, { completedLessons: completedIds });
    }
  }, [userId, completedIds]);

  const filtered = MOCK_LEARNING_MODULES.filter(
    (m) => category === 'All' || m.category === category
  );

  const activeModule =
    MOCK_LEARNING_MODULES.find((m) => m.id === selectedId) || MOCK_LEARNING_MODULES[0];

  const toggleCompleted = (id) => {
    setCompletedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const progressPct = Math.round((completedIds.length / MOCK_LEARNING_MODULES.length) * 100);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <GraduationCap className="w-6 h-6 text-emerald-500" />
            <span>TradeVerse Learning Center</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Master Indian equities, candlestick patterns, order types, and disciplined risk
            management.
          </p>
        </div>

        <Card className="px-4 py-3 flex items-center gap-4">
          <div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Course Progress</p>
            <p className="font-mono-num font-bold text-sm text-slate-900 dark:text-white">
              {completedIds.length} / {MOCK_LEARNING_MODULES.length} Modules ({progressPct}%)
            </p>
          </div>
          <div className="w-24 h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
              category === cat
                ? 'bg-emerald-500 text-white shadow-sm'
                : 'bg-white dark:bg-[#111b30] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-emerald-500/40'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 space-y-3">
          {filtered.map((mod) => {
            const isDone = completedIds.includes(mod.id);
            const isActive = activeModule.id === mod.id;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => setSelectedId(mod.id)}
                className={`w-full text-left p-4 rounded-2xl border transition-all ${
                  isActive
                    ? 'tv-card border-emerald-500/50 ring-1 ring-emerald-500/30'
                    : 'tv-card hover:border-emerald-500/30'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-500/15 text-indigo-500 dark:text-indigo-300">
                    {mod.category}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                    <Clock className="w-3 h-3" />
                    {mod.duration}
                  </span>
                </div>
                <h2 className="mt-2 font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                  {mod.title}
                </h2>
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Level: {mod.level}</span>
                  {isDone ? (
                    <span className="inline-flex items-center gap-1 text-emerald-500 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Completed
                    </span>
                  ) : (
                    <span className="text-sky-500 font-medium">Read Lesson →</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <Card className="lg:col-span-7 p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
                <BookOpen className="w-3.5 h-3.5" />
                {activeModule.category} • {activeModule.level}
              </span>
              <span className="text-xs font-mono-num text-slate-400">
                Estimated read: {activeModule.duration}
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white">
              {activeModule.title}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {activeModule.summary}
            </p>

            <div className="space-y-3 pt-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Key Takeaways
              </h3>
              <ul className="space-y-2.5">
                {activeModule.keyPoints.map((point) => (
                  <li
                    key={point}
                    className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-200"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Practice this concept immediately with virtual capital on the Trade Desk.
            </span>
            <button
              type="button"
              onClick={() => toggleCompleted(activeModule.id)}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all ${
                completedIds.includes(activeModule.id)
                  ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/40'
                  : 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-md shadow-emerald-500/20'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              {completedIds.includes(activeModule.id) ? 'Completed ✓' : 'Mark Lesson Completed'}
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
}
