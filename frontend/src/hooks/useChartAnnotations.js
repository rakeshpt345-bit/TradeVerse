import { useCallback, useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { annotationService } from '../services/annotationService';
import {
  commitAnnotationSnapshot,
  createAnnotationHistory,
  createEmptyAnnotationSnapshot,
  redoAnnotationHistory,
  removeAnnotationById,
  undoAnnotationHistory,
} from '../utils/chartAnnotationsHistory';

export function useChartAnnotations(symbol) {
  const normalizedSymbol = String(symbol || '').trim().toUpperCase();
  const userId = useSelector((state) => state.auth.user?.id || 'anon');
  const isAuthenticated = useSelector((state) => state.auth.isAuthenticated);

  const [history, setHistory] = useState(() => createAnnotationHistory());
  const [selectedId, setSelectedId] = useState(null);
  const [saveStatus, setSaveStatus] = useState('idle');
  const [saveError, setSaveError] = useState(null);

  const saveTimerRef = useRef(null);
  const activeKeyRef = useRef('');

  const isReady = Boolean(normalizedSymbol && isAuthenticated);

  useEffect(() => {
    let active = true;
    const loadKey = `${userId}:${normalizedSymbol}`;
    activeKeyRef.current = loadKey;

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    if (!isReady) {
      return undefined;
    }

    annotationService
      .getAnnotations(normalizedSymbol, userId)
      .then((res) => {
        if (!active || activeKeyRef.current !== loadKey) return;
        setHistory(
          createAnnotationHistory({
            drawings: res?.drawings || [],
            levels: res?.levels || [],
          })
        );
        setSelectedId(null);
        setSaveStatus('idle');
        setSaveError(null);
      })
      .catch((err) => {
        if (!active || activeKeyRef.current !== loadKey) return;
        setHistory(createAnnotationHistory());
        setSaveStatus('error');
        setSaveError(err.message || 'Unable to load chart annotations.');
      });

    return () => {
      active = false;
    };
  }, [normalizedSymbol, userId, isReady]);

  const schedulePersist = useCallback(
    (snapshot) => {
      if (!normalizedSymbol || !isAuthenticated) return;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);

      const expectedKey = `${userId}:${normalizedSymbol}`;
      setSaveStatus('saving');
      setSaveError(null);

      saveTimerRef.current = setTimeout(async () => {
        try {
          await annotationService.saveAnnotations(normalizedSymbol, snapshot, userId);
          if (activeKeyRef.current === expectedKey) {
            setSaveStatus('saved');
          }
        } catch (err) {
          if (activeKeyRef.current === expectedKey) {
            setSaveStatus('error');
            setSaveError(err.message || 'Failed to save chart annotations.');
          }
        }
      }, 280);
    },
    [normalizedSymbol, userId, isAuthenticated]
  );

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const applyUpdate = useCallback(
    (updaterFn) => {
      setHistory((prev) => {
        const nextPresent = updaterFn(prev.present);
        const nextHistory = commitAnnotationSnapshot(prev, nextPresent);
        schedulePersist(nextHistory.present);
        return nextHistory;
      });
    },
    [schedulePersist]
  );

  const addDrawing = useCallback(
    (drawing) => {
      applyUpdate((cur) => ({
        ...cur,
        drawings: [...cur.drawings, drawing],
      }));
      setSelectedId(drawing.id);
    },
    [applyUpdate]
  );

  const updateDrawing = useCallback(
    (updatedDrawing, { recordHistory = true, previousItem = null } = {}) => {
      if (recordHistory) {
        setHistory((prev) => {
          const baseSnapshot = previousItem
            ? {
                ...prev.present,
                drawings: prev.present.drawings.map((d) =>
                  d.id === previousItem.id ? previousItem : d
                ),
              }
            : prev.present;
          const nextPresent = {
            ...prev.present,
            drawings: prev.present.drawings.map((d) =>
              d.id === updatedDrawing.id ? { ...d, ...updatedDrawing } : d
            ),
          };
          const nextHistory = commitAnnotationSnapshot(
            { ...prev, present: baseSnapshot },
            nextPresent
          );
          schedulePersist(nextHistory.present);
          return nextHistory;
        });
      } else {
        setHistory((prev) => {
          const nextPresent = {
            ...prev.present,
            drawings: prev.present.drawings.map((d) =>
              d.id === updatedDrawing.id ? { ...d, ...updatedDrawing } : d
            ),
          };
          return { ...prev, present: nextPresent };
        });
      }
    },
    [schedulePersist]
  );

  const addLevel = useCallback(
    (level) => {
      applyUpdate((cur) => ({
        ...cur,
        levels: [...cur.levels, level],
      }));
      setSelectedId(level.id);
    },
    [applyUpdate]
  );

  const updateLevel = useCallback(
    (updatedLevel, { recordHistory = true, previousItem = null } = {}) => {
      if (recordHistory) {
        setHistory((prev) => {
          const baseSnapshot = previousItem
            ? {
                ...prev.present,
                levels: prev.present.levels.map((l) =>
                  l.id === previousItem.id ? previousItem : l
                ),
              }
            : prev.present;
          const nextPresent = {
            ...prev.present,
            levels: prev.present.levels.map((l) =>
              l.id === updatedLevel.id ? { ...l, ...updatedLevel } : l
            ),
          };
          const nextHistory = commitAnnotationSnapshot(
            { ...prev, present: baseSnapshot },
            nextPresent
          );
          schedulePersist(nextHistory.present);
          return nextHistory;
        });
      } else {
        setHistory((prev) => {
          const nextPresent = {
            ...prev.present,
            levels: prev.present.levels.map((l) =>
              l.id === updatedLevel.id ? { ...l, ...updatedLevel } : l
            ),
          };
          return { ...prev, present: nextPresent };
        });
      }
    },
    [schedulePersist]
  );

  const deleteItem = useCallback(
    (id) => {
      if (!id) return;
      applyUpdate((cur) => removeAnnotationById(cur, id));
      setSelectedId((curSel) => (curSel === id ? null : curSel));
    },
    [applyUpdate]
  );

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    deleteItem(selectedId);
  }, [selectedId, deleteItem]);

  const clearAll = useCallback(async () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const empty = createEmptyAnnotationSnapshot();
    setHistory((prev) => commitAnnotationSnapshot(prev, empty));
    setSelectedId(null);

    if (!normalizedSymbol || !isAuthenticated) return;
    setSaveStatus('saving');
    try {
      await annotationService.clearAnnotations(normalizedSymbol, userId);
      setSaveStatus('saved');
    } catch (err) {
      setSaveStatus('error');
      setSaveError(err.message || 'Failed to clear annotations.');
    }
  }, [normalizedSymbol, userId, isAuthenticated]);

  const undo = useCallback(() => {
    setHistory((prev) => {
      const next = undoAnnotationHistory(prev);
      if (next !== prev) {
        schedulePersist(next.present);
      }
      return next;
    });
  }, [schedulePersist]);

  const redo = useCallback(() => {
    setHistory((prev) => {
      const next = redoAnnotationHistory(prev);
      if (next !== prev) {
        schedulePersist(next.present);
      }
      return next;
    });
  }, [schedulePersist]);

  return {
    drawings: isReady ? history.present.drawings : [],
    levels: isReady ? history.present.levels : [],
    selectedId: isReady ? selectedId : null,
    setSelectedId,
    canUndo: isReady && history.past.length > 0,
    canRedo: isReady && history.future.length > 0,
    saveStatus: isReady ? saveStatus : 'idle',
    saveError: isReady ? saveError : null,
    addDrawing,
    updateDrawing,
    addLevel,
    updateLevel,
    deleteItem,
    deleteSelected,
    clearAll,
    undo,
    redo,
  };
}
