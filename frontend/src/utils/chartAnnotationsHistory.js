export const LEVEL_PRESETS = {
  SUPPORT: { label: 'Support', color: '#00B386', short: 'SUP' },
  RESISTANCE: { label: 'Resistance', color: '#EF4444', short: 'RES' },
  ENTRY: { label: 'Entry', color: '#3B82F6', short: 'ENT' },
  STOP_LOSS: { label: 'Stop Loss', color: '#F97316', short: 'SL' },
  TARGET: { label: 'Target', color: '#10B981', short: 'TGT' },
};

export const DRAWING_COLORS = [
  '#00B386',
  '#3B82F6',
  '#EF4444',
  '#F59E0B',
  '#8B5CF6',
  '#0F172A',
];

export function createEmptyAnnotationSnapshot() {
  return { drawings: [], levels: [] };
}

export function createAnnotationHistory(initial = createEmptyAnnotationSnapshot()) {
  const present = {
    drawings: Array.isArray(initial.drawings) ? initial.drawings : [],
    levels: Array.isArray(initial.levels) ? initial.levels : [],
  };
  return {
    past: [],
    present,
    future: [],
  };
}

export function commitAnnotationSnapshot(history, nextPresent, maxHistory = 40) {
  const nextPast = [...history.past, history.present].slice(-maxHistory);
  return {
    past: nextPast,
    present: {
      drawings: Array.isArray(nextPresent.drawings) ? nextPresent.drawings : [],
      levels: Array.isArray(nextPresent.levels) ? nextPresent.levels : [],
    },
    future: [],
  };
}

export function undoAnnotationHistory(history) {
  if (!history.past || history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1];
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

export function redoAnnotationHistory(history) {
  if (!history.future || history.future.length === 0) return history;
  const next = history.future[0];
  return {
    past: [...history.past, history.present],
    present: next,
    future: history.future.slice(1),
  };
}

export function removeAnnotationById(snapshot, itemId) {
  return {
    drawings: snapshot.drawings.filter((d) => d.id !== itemId),
    levels: snapshot.levels.filter((l) => l.id !== itemId),
  };
}
