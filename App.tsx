import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { Task, TaskStatus, RecurringTask, FrequencyType, DayOfWeek } from './types';
import { breakdownTaskWithAI, prioritizeTasksWithAI, estimateTaskTimeWithAI } from './services/geminiService';
import { getTasksFromDB, saveTasksToDB, getRecurringTasksFromDB, saveRecurringTasksToDB } from './services/db';
import Header from './components/Header';
import TaskInput from './components/TaskInput';
import TaskList from './components/TaskList';
import Loader from './components/Loader';
import Modal from './components/Modal';
import Calendar from './components/Calendar';
import History from './components/History';
import TaskItem from './components/TaskItem';
import RecurringTasks from './components/RecurringTasks';

type Suggestion = Omit<Task, 'id' | 'status' | 'subtasks'>;
type AppView = 'list' | 'calendar' | 'history' | 'routines';
type TaskListFilter = 'today' | 'week' | 'month' | 'year' | 'all';

// --- DATE & TIME UTILITY FUNCTIONS ---

const getStartOfWeek = (date: Date): Date => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1); // adjust when day is sunday
  return new Date(d.setDate(diff));
};

const addDays = (date: Date, days: number): Date => {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
};

const formatDate = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const parseTimeToMinutes = (timeStr?: string): number => {
    if (!timeStr) return 0;
    let totalMinutes = 0;
    const timeStrLower = timeStr.toLowerCase();
    
    const hourMatches = timeStrLower.match(/(\d+(?:\.\d+)?)\s*(?:h|hora|horas)/g) || [];
    hourMatches.forEach((match: string) => {
        const hours = parseFloat(match.replace(/[^0-9.]/g, ''));
        totalMinutes += hours * 60;
    });

    const minuteMatches = timeStrLower.match(/(\d+)\s*(?:m|min|minuto|minutos)/g) || [];
    minuteMatches.forEach((match: string) => {
        const minutes = parseInt(match.replace(/[^0-9]/g, ''));
        totalMinutes += minutes;
    });
    
    if (hourMatches.length === 0 && minuteMatches.length === 0 && /^\d+$/.test(timeStr.trim())) {
        totalMinutes += parseInt(timeStr.trim(), 10);
    }

    return Math.round(totalMinutes);
};

const formatMinutesToTime = (totalMinutes: number): string => {
    if (totalMinutes <= 0) return '';
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    
    let result = [];
    if (hours > 0) {
        result.push(`${hours} ${hours > 1 ? 'horas' : 'hora'}`);
    }
    if (minutes > 0) {
        result.push(`${minutes} min`);
    }
    return result.join(' ');
};

const syncParentEstimates = (tasks: Task[]): Task[] => {
  return tasks.map(task => {
    if (!task.subtasks || task.subtasks.length === 0) {
      return task;
    }
    const syncedSubtasks = syncParentEstimates(task.subtasks);
    const totalMinutes = syncedSubtasks.reduce((sum, subtask) => {
      return sum + parseTimeToMinutes(subtask.estimatedTime);
    }, 0);
    return {
      ...task,
      subtasks: syncedSubtasks,
      estimatedTime: formatMinutesToTime(totalMinutes),
    };
  });
};

const generateRecurringInstances = (
  recurringTasks: RecurringTask[], 
  startDate: Date, 
  endDate: Date
): Task[] => {
  const instances: Task[] = [];
  let currentDate = new Date(startDate);

  while (currentDate <= endDate) {
    const dayOfWeek = currentDate.getDay(); // Sunday is 0
    const dateStr = formatDate(currentDate);

    recurringTasks.forEach(recTask => {
      let shouldCreate = false;
      if (recTask.frequency === 'daily') {
        shouldCreate = true;
      } else if (recTask.frequency === 'weekly' && recTask.daysOfWeek?.includes(dayOfWeek as DayOfWeek)) {
        shouldCreate = true;
      }
      
      if (shouldCreate) {
        const newSubtasks: Task[] = (recTask.subtasks || []).map(sub => ({
            id: `rec-sub-${sub.id}-${dateStr}`,
            title: sub.title,
            status: TaskStatus.ToDo,
            subtasks: [],
            estimatedTime: sub.estimatedTime,
            isExpanded: false,
            dueDate: dateStr,
            timeSpent: 0,
        }));

        const totalSubtaskMinutes = newSubtasks.reduce((sum, sub) => {
            return sum + parseTimeToMinutes(sub.estimatedTime);
        }, 0);

        const instance: Task = {
          id: `rec-${recTask.id}-${dateStr}`,
          title: `${recTask.title} (${recTask.time})`,
          status: TaskStatus.ToDo,
          subtasks: newSubtasks,
          estimatedTime: newSubtasks.length > 0 ? formatMinutesToTime(totalSubtaskMinutes) : recTask.estimatedTime,
          dueDate: dateStr,
          isGenerated: true,
          recurringTaskId: recTask.id,
          isExpanded: false,
          timeSpent: 0,
        };
        instances.push(instance);
      }
    });
    
    currentDate = addDays(currentDate, 1);
  }
  return instances;
};


// Helper to get today's date in YYYY-MM-DD format
const getTodayDateString = (): string => {
  return formatDate(new Date());
};

const findTask = (tasks: Task[], targetId: string): Task | null => {
  for (const task of tasks) {
    if (task.id === targetId) {
      return task;
    }
    if (task.subtasks && task.subtasks.length > 0) {
      const found = findTask(task.subtasks, targetId);
      if (found) {
        return found;
      }
    }
  }
  return null;
};

// --- RECURSIVE STATE UPDATE HELPERS ---
const setSubtasksStatus = (tasks: Task[], status: TaskStatus): Task[] => {
  return tasks.map(task => ({
    ...task,
    status: status,
    completedAt: status === TaskStatus.Done ? new Date().toISOString() : undefined,
    subtasks: task.subtasks ? setSubtasksStatus(task.subtasks, status) : [],
  }));
};

const syncParentStatus = (tasks: Task[]): Task[] => {
  return tasks.map(task => {
    if (!task.subtasks || task.subtasks.length === 0) {
      return task;
    }
    
    const syncedSubtasks = syncParentStatus(task.subtasks);
    
    const allSubtasksDone = syncedSubtasks.every(sub => sub.status === TaskStatus.Done);
    
    let newStatus = task.status;
    let newCompletedAt = task.completedAt;

    if (allSubtasksDone) {
      if (task.status !== TaskStatus.Done) {
        newStatus = TaskStatus.Done;
        newCompletedAt = new Date().toISOString();
      }
    } else {
      if (task.status === TaskStatus.Done) {
        newStatus = TaskStatus.ToDo;
        newCompletedAt = undefined;
      }
    }

    return {
      ...task,
      subtasks: syncedSubtasks,
      status: newStatus,
      completedAt: newCompletedAt,
    };
  });
};

const recursivelyUpdateTasks = (tasks: Task[], targetId: string, updateFn: (task: Task) => Task): Task[] => {
    return tasks.map(task => {
        if (task.id === targetId) {
            return updateFn(task);
        }
        if (task.subtasks && task.subtasks.length > 0) {
            return { ...task, subtasks: recursivelyUpdateTasks(task.subtasks, targetId, updateFn) };
        }
        return task;
    });
};

const recursivelyDeleteTask = (tasks: Task[], targetId: string): Task[] => {
    return tasks.filter(task => task.id !== targetId).map(task => {
        if (task.subtasks && task.subtasks.length > 0) {
            return { ...task, subtasks: recursivelyDeleteTask(task.subtasks, targetId) };
        }
        return task;
    });
};

const recursivelySetExpansion = (tasks: Task[], isExpanded: boolean): Task[] => {
  return tasks.map(task => ({
    ...task,
    isExpanded: task.subtasks && task.subtasks.length > 0 ? isExpanded : task.isExpanded,
    subtasks: task.subtasks ? recursivelySetExpansion(task.subtasks, isExpanded) : [],
  }));
};

const isAnyExpandableAndCollapsed = (tasks: Task[]): boolean => {
  return tasks.some(task => 
    (task.subtasks && task.subtasks.length > 0 && !task.isExpanded) || 
    (task.subtasks && task.subtasks.length > 0 && isAnyExpandableAndCollapsed(task.subtasks))
  );
};

const findTaskPath = (tasks: Task[], targetId: string): string[] | null => {
  for (const task of tasks) {
    if (task.id === targetId) {
      return [task.id];
    }
    if (task.subtasks && task.subtasks.length > 0) {
      const path = findTaskPath(task.subtasks, targetId);
      if (path) {
        return [task.id, ...path];
      }
    }
  }
  return null;
};

const updateTasksAlongPath = (tasks: Task[], path: string[], updateFn: (task: Task) => Task): Task[] => {
    if (!path || path.length === 0) return tasks;
    const [currentId, ...restPath] = path;

    return tasks.map(task => {
        if (task.id === currentId) {
            const updatedTask = updateFn(task);
            if (restPath.length > 0 && updatedTask.subtasks) {
                updatedTask.subtasks = updateTasksAlongPath(updatedTask.subtasks, restPath, updateFn);
            }
            return updatedTask;
        }
        return task;
    });
};

const expandTaskPath = (tasks: Task[], path: string[]): Task[] => {
    if (!path || path.length === 0) return tasks;
    const [currentId, ...restPath] = path;

    return tasks.map(task => {
        if (task.id === currentId) {
            return {
                ...task,
                isExpanded: restPath.length > 0 ? true : task.isExpanded,
                subtasks: task.subtasks ? expandTaskPath(task.subtasks, restPath) : [],
            };
        }
        return task;
    });
};

const App: React.FC = () => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [recurringTasks, setRecurringTasks] = useState<RecurringTask[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isDataLoading, setIsDataLoading] = useState<boolean>(true);
  const [loadingMessage, setLoadingMessage] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<AppView>('list');
  const [taskListFilter, setTaskListFilter] = useState<TaskListFilter>('today');
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [suggestions, setSuggestions] = useState<(Suggestion & { id?: string })[]>([]);
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [highlightedTaskId, setHighlightedTaskId] = useState<string | null>(null);
  const [activeTimerTaskId, setActiveTimerTaskId] = useState<string | null>(null);
  const [isGeneratingSuggestions, setIsGeneratingSuggestions] = useState<boolean>(false);
  const [breakdownInstruction, setBreakdownInstruction] = useState<string>('');
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;

  // Effect to load initial data from IndexedDB
  useEffect(() => {
    async function loadData() {
      try {
        const [dbTasks, dbRecurringTasks] = await Promise.all([
          getTasksFromDB(),
          getRecurringTasksFromDB(),
        ]);
        setTasks(dbTasks);
        setRecurringTasks(dbRecurringTasks);
      } catch (error) {
        console.error("Failed to load data from DB", error);
        setError("No se pudieron cargar los datos guardados.");
      } finally {
        setIsDataLoading(false);
      }
    }
    loadData();
  }, []);

  // Effect to generate recurring task instances
  useEffect(() => {
      if (isDataLoading) return; // Don't run on initial empty data
      const today = new Date();
      const startDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const endDate = new Date(today.getFullYear(), today.getMonth() + 2, 0);

      const generatedTasks = generateRecurringInstances(recurringTasks, startDate, endDate);
      
      setTasks(currentTasks => {
          const manualTasks = currentTasks.filter(t => !t.isGenerated);
          const taskMap = new Map(currentTasks.map(t => [t.id, t]));
          
          const mergedGeneratedTasks = generatedTasks.map(genTask => 
              taskMap.has(genTask.id) ? taskMap.get(genTask.id)! : genTask
          );

          const newTasks = [...manualTasks, ...mergedGeneratedTasks];
          
          if(JSON.stringify(newTasks) !== JSON.stringify(currentTasks)) {
              saveTasksToDB(newTasks).catch(err => setError("No se pudieron guardar las tareas recurrentes."));
          }
          return newTasks;
      });
  }, [recurringTasks, isDataLoading]);

  // Timer effect
  useEffect(() => {
    if (!activeTimerTaskId) return;

    const interval = setInterval(() => {
      setTasks(currentTasks => {
          const path = findTaskPath(currentTasks, activeTimerTaskId);
          if (path) {
            const updateFn = (task: Task) => ({ ...task, timeSpent: (task.timeSpent || 0) + 1 });
            const newTasks = updateTasksAlongPath(currentTasks, path, updateFn);
            // Save on every tick can be expensive, maybe save when timer stops.
            // For now, let's keep it simple and not save here to avoid too many writes.
            return newTasks;
          }
          return currentTasks;
      });
      
      setSelectedTask(prevSelected => {
        if (!prevSelected) return null;
        const path = findTaskPath([prevSelected], activeTimerTaskId);
        if(path) {
            const updateFn = (task: Task) => ({ ...task, timeSpent: (task.timeSpent || 0) + 1 });
            return updateTasksAlongPath([prevSelected], path, updateFn)[0];
        }
        return prevSelected;
      });
    }, 1000);

    return () => {
      clearInterval(interval);
      // Save the final time when timer is stopped/changed
      saveTasksToDB(tasksRef.current).catch(err => setError("No se pudo guardar el tiempo de la tarea."));
    };
  }, [activeTimerTaskId]);

  const handleToggleTimer = useCallback((taskId: string) => {
    setActiveTimerTaskId(prevId => (prevId === taskId ? null : taskId));
  }, []);

  const handleAddTask = async (title: string) => {
    setLoadingMessage('Estimando tiempo con IA...');
    setIsLoading(true);
    setError(null);
    let estimatedTime;
    try {
      estimatedTime = await estimateTaskTimeWithAI(title);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo estimar el tiempo. Puedes añadirlo manually.');
    } finally {
       const newTask: Task = {
        id: crypto.randomUUID(),
        title,
        status: TaskStatus.ToDo,
        subtasks: [],
        isExpanded: false,
        dueDate: getTodayDateString(),
        timeSpent: 0,
        estimatedTime: estimatedTime,
      };
      setTasks(prevTasks => {
          const newTasks = [...prevTasks, newTask];
          saveTasksToDB(newTasks).catch(err => setError("Error al guardar la nueva tarea."));
          return newTasks;
      });
      setIsLoading(false);
    }
  };

  const handleDeleteTask = useCallback((id: string) => {
    const task = findTask(tasks, id);
    if (task) {
        setTaskToDelete(task);
    }
  }, [tasks]);

  const handleConfirmDelete = () => {
      if (!taskToDelete) return;
      
      // Stop timer if it's running on the deleted task or a subtask
      if (activeTimerTaskId) {
        const path = findTaskPath([taskToDelete], activeTimerTaskId);
        if (path) {
          setActiveTimerTaskId(null);
        }
      }

      setTasks(prevTasks => {
          const updatedTasks = recursivelyDeleteTask(prevTasks, taskToDelete.id);
          const finalTasks = syncParentEstimates(updatedTasks);
          saveTasksToDB(finalTasks).catch(err => setError("Error al guardar después de eliminar."));
          return finalTasks;
      });
      
      setSelectedTask(prevSelected => {
          if (!prevSelected) return null;
          if (prevSelected.id === taskToDelete.id) return null;
          const newSubtasks = recursivelyDeleteTask(prevSelected.subtasks, taskToDelete.id);
          const updatedSelectedTask = { ...prevSelected, subtasks: newSubtasks };
          return syncParentEstimates([updatedSelectedTask])[0];
      });

      setTaskToDelete(null);
  };

  const handleCancelDelete = () => {
      setTaskToDelete(null);
  };

  const handleUpdateTask = useCallback((id: string, updates: Partial<Task>) => {
    setTasks(prevTasks => {
        if (updates.status === TaskStatus.Done && id === activeTimerTaskId) {
            setActiveTimerTaskId(null);
        }
        const updateFn = (task: Task): Task => {
            const updatedTask = { ...task, ...updates };
            if (updates.status === TaskStatus.Done && !task.completedAt) {
                updatedTask.completedAt = new Date().toISOString();
            } else if (updates.status === TaskStatus.ToDo) {
                updatedTask.completedAt = undefined;
            }
            if (updates.status && updatedTask.subtasks && updatedTask.subtasks.length > 0) {
                updatedTask.subtasks = setSubtasksStatus(updatedTask.subtasks, updates.status);
            }
            return updatedTask;
        };
        const updatedTasks = recursivelyUpdateTasks(prevTasks, id, updateFn);
        const statusSyncedTasks = syncParentStatus(updatedTasks);
        const finalTasks = syncParentEstimates(statusSyncedTasks);
        saveTasksToDB(finalTasks).catch(err => setError("Error al actualizar la tarea."));
        return finalTasks;
    });

    setSelectedTask(prevSelected => {
        if (!prevSelected) return null;
        const updateFn = (task: Task): Task => {
            const updatedTask = { ...task, ...updates };
            if (updates.status && updatedTask.subtasks && updatedTask.subtasks.length > 0) {
                updatedTask.subtasks = setSubtasksStatus(updatedTask.subtasks, updates.status);
            }
            return updatedTask;
        };
        const updatedSelected = recursivelyUpdateTasks([prevSelected], id, updateFn);
        const syncedSelected = syncParentStatus(updatedSelected);
        return syncedSelected[0];
    });
  }, [activeTimerTaskId]);

  const handleToggleExpand = useCallback((id: string) => {
    const updateFn = (task: Task) => ({ ...task, isExpanded: !task.isExpanded });
    setTasks(prevTasks => {
        const newTasks = recursivelyUpdateTasks(prevTasks, id, updateFn);
        saveTasksToDB(newTasks).catch(err => setError("Error al expandir la tarea."));
        return newTasks;
    });
    setSelectedTask(prevSelected => {
        if (!prevSelected) return null;
        return recursivelyUpdateTasks([prevSelected], id, updateFn)[0];
    });
  }, []);

  const handleExpandAll = useCallback(() => {
    setTasks(prevTasks => {
        const newTasks = recursivelySetExpansion(prevTasks, true);
        saveTasksToDB(newTasks).catch(err => setError("Error al expandir todo."));
        return newTasks;
    });
  }, []);

  const handleCollapseAll = useCallback(() => {
    setTasks(prevTasks => {
        const newTasks = recursivelySetExpansion(prevTasks, false);
        saveTasksToDB(newTasks).catch(err => setError("Error al plegar todo."));
        return newTasks;
    });
  }, []);

  const handleBreakdownTask = useCallback((task: Task) => {
    setActiveTask(task);
    setSuggestions(task.subtasks.map(sub => ({ id: sub.id, title: sub.title, estimatedTime: sub.estimatedTime || '' })));
    setBreakdownInstruction('');
    setIsModalOpen(true);
    setError(null);
  }, []);
  
  const handleGenerateSuggestions = async () => {
    if (!activeTask) return;
    setIsGeneratingSuggestions(true);
    setError(null);
    try {
        const result = await breakdownTaskWithAI(activeTask.title, breakdownInstruction);
        setSuggestions(prev => [...prev, ...result]);
    } catch (err) {
        setError(err instanceof Error ? err.message : 'Ocurrió un error desconocido.');
    } finally {
        setIsGeneratingSuggestions(false);
    }
  };

  const handlePrioritizeTasks = useCallback(async () => {
    setLoadingMessage('La IA está priorizando tus tareas...');
    setIsLoading(true);
    setError(null);
    try {
        const todoTasks = tasks.filter(t => t.status === TaskStatus.ToDo);
        const prioritizedTitles = await prioritizeTasksWithAI(todoTasks);
        
        const doneTasks = tasks.filter(t => t.status === TaskStatus.Done);

        const prioritizedTasks = prioritizedTitles.map(title => {
            return todoTasks.find(task => task.title === title)!;
        }).filter(Boolean);

        const unprioritizedTasks = todoTasks.filter(task => !prioritizedTitles.includes(task.title));
        
        const newTasks = [...prioritizedTasks, ...unprioritizedTasks, ...doneTasks];
        setTasks(newTasks);
        await saveTasksToDB(newTasks);

    } catch (err) {
        setError(err instanceof Error ? err.message : 'Ocurrió un error desconocido.');
    } finally {
        setIsLoading(false);
    }
  }, [tasks]);

  const handleAcceptSuggestions = () => {
    if (activeTask) {
       const newSubtasks: Task[] = suggestions
        .filter(s => s.title.trim() !== '')
        .map(s => {
            const existingSubtask = s.id ? activeTask.subtasks.find(sub => sub.id === s.id) : undefined;
            if (existingSubtask) {
                return {
                    ...existingSubtask,
                    title: s.title,
                    estimatedTime: s.estimatedTime,
                };
            } else {
                return {
                    id: crypto.randomUUID(),
                    title: s.title,
                    status: TaskStatus.ToDo,
                    subtasks: [],
                    estimatedTime: s.estimatedTime,
                    isExpanded: false,
                    dueDate: activeTask.dueDate,
                    timeSpent: 0,
                };
            }
       });
      const hasSubtasks = newSubtasks.length > 0;
      handleUpdateTask(activeTask.id, { subtasks: newSubtasks, isExpanded: hasSubtasks });
    }
    handleCloseModal();
  };
  
  const handleCloseModal = () => {
      setIsModalOpen(false);
      setSuggestions([]);
      setActiveTask(null);
      setBreakdownInstruction('');
  };

  const handleSuggestionChange = (index: number, field: keyof Suggestion, value: string) => {
    const newSuggestions = [...suggestions];
    newSuggestions[index] = { ...newSuggestions[index], [field]: value };
    setSuggestions(newSuggestions);
  };

  const handleAddSuggestion = () => {
    setSuggestions([...suggestions, { title: '', estimatedTime: '' }]);
  };

  const handleRemoveSuggestion = (index: number) => {
    setSuggestions(prev => prev.filter((_, i) => i !== index));
  };

  const handleSelectTask = useCallback((task: Task) => {
    setSelectedTask(task);
  }, []);

  const handleCloseDetailModal = () => {
      setSelectedTask(null);
  };

  const handleSelectHistoryTask = (taskToFind: Task) => {
    const path = findTaskPath(tasks, taskToFind.id);
    if (path) {
        setTasks(prevTasks => {
            const newTasks = expandTaskPath(prevTasks, path);
            saveTasksToDB(newTasks).catch(err => setError("Error al expandir la tarea seleccionada."));
            return newTasks;
        });
    }
    setView('list');
    setHighlightedTaskId(taskToFind.id);
  };

  const handleSaveRecurringTask = (taskData: Omit<RecurringTask, 'id'> & { id?: string }) => {
    setRecurringTasks(prev => {
      const taskWithSubtasks = { ...taskData, subtasks: taskData.subtasks || [] };
      let newRecurringTasks: RecurringTask[];
      if (taskData.id) {
        newRecurringTasks = prev.map(t => t.id === taskData.id ? (taskWithSubtasks as RecurringTask) : t);
      } else {
        newRecurringTasks = [...prev, { ...taskWithSubtasks, id: crypto.randomUUID() } as RecurringTask];
      }
      saveRecurringTasksToDB(newRecurringTasks).catch(err => setError("Error al guardar la rutina."));
      return newRecurringTasks;
    });
  };
  
  const handleDeleteRecurringTask = (id: string) => {
    setRecurringTasks(prev => {
        const newRecurring = prev.filter(t => t.id !== id);
        saveRecurringTasksToDB(newRecurring).catch(err => setError("Error al eliminar la rutina."));
        return newRecurring;
    });
    setTasks(currentTasks => {
        const newTasks = currentTasks.filter(t => {
            if (t.recurringTaskId !== id) return true;
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const taskDate = new Date(t.dueDate! + 'T00:00:00');
            return taskDate < today;
        });
        saveTasksToDB(newTasks).catch(err => setError("Error al eliminar las tareas de la rutina."));
        return newTasks;
    });
  };

  useEffect(() => {
    if (highlightedTaskId) {
      const element = document.querySelector(`[data-task-id="${highlightedTaskId}"]`);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      const timer = setTimeout(() => {
        setHighlightedTaskId(null);
      }, 2500);
      return () => clearTimeout(timer);
    }
  }, [highlightedTaskId]);

  const canExpand = isAnyExpandableAndCollapsed(tasks);

  const filteredTasks = useMemo(() => {
    const pendingTasks = tasks
      .filter(task => task.status === TaskStatus.ToDo)
      .sort((a, b) => (a.dueDate || 'z').localeCompare(b.dueDate || 'z'));

    if (taskListFilter === 'all') {
      return pendingTasks;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const startOfWeek = getStartOfWeek(today);
    const endOfWeek = addDays(startOfWeek, 6);
    endOfWeek.setHours(23, 59, 59, 999);

    return pendingTasks.filter(task => {
      if (!task.dueDate) return false;
      const taskDate = new Date(task.dueDate + 'T00:00:00');

      switch (taskListFilter) {
        case 'today':
          return taskDate.getTime() === today.getTime();
        case 'week':
          return taskDate >= startOfWeek && taskDate <= endOfWeek;
        case 'month':
          return taskDate.getMonth() === today.getMonth() && taskDate.getFullYear() === today.getFullYear();
        case 'year':
          return taskDate.getFullYear() === today.getFullYear();
        default:
          return true;
      }
    });
  }, [tasks, taskListFilter]);

  const TabButton: React.FC<{
    label: string;
    targetView: AppView;
    icon: JSX.Element;
  }> = ({ label, targetView, icon }) => (
    <button
      onClick={() => setView(targetView)}
      className={`flex items-center gap-2 px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
        view === targetView
          ? 'bg-brand-secondary text-white'
          : 'text-text-secondary hover:bg-stone-700'
      }`}
    >
      {icon}
      {label}
    </button>
  );

  if (isDataLoading) {
    return <Loader message="Cargando datos..." />;
  }

  return (
    <div className="min-h-screen bg-background-dark font-sans">
      {isLoading && <Loader message={loadingMessage} />}
      <Header />
      <main className="max-w-4xl mx-auto p-2 sm:p-3">
        {error && (
            <div className="bg-danger/20 border border-danger/50 text-amber-200 px-4 py-3 rounded-lg relative mb-4" role="alert">
                <strong className="font-bold">Error: </strong>
                <span className="block sm:inline">{error}</span>
                <button onClick={() => setError(null)} className="absolute top-0 bottom-0 right-0 px-4 py-3">
                    <svg className="fill-current h-6 w-6 text-amber-200" role="button" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><title>Close</title><path d="M14.348 14.849a1.2 1.2 0 0 1-1.697 0L10 11.819l-2.651 3.029a1.2 1.2 0 1 1-1.697-1.697l2.758-3.15-2.759-3.152a1.2 1.2 0 1 1 1.697-1.697L10 8.183l2.651-3.031a1.2 1.2 0 1 1 1.697 1.697l-2.758 3.152 2.758 3.15a1.2 1.2 0 0 1 0 1.698z"/></svg>
                </button>
            </div>
        )}
        <div className="bg-surface-dark rounded-xl shadow-2xl border border-stone-800">
            <div className="p-2 sm:p-3 border-b border-stone-700 flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                 <TabButton 
                    label="Lista" 
                    targetView="list" 
                    icon={<svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M3 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" /></svg>}
                />
                 <TabButton 
                    label="Rutinas" 
                    targetView="routines"
                    icon={<svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.899 0V3a1 1 0 112 0v2.101a7.002 7.002 0 01-11.899 0V3a1 1 0 01-1-1zM10 18a7.002 7.002 0 006.323-3.676l-1.518-1.518A4.983 4.983 0 0110 15a4.983 4.983 0 01-4.805-3.194l-1.518 1.518A7.002 7.002 0 0010 18z" clipRule="evenodd" /></svg>}
                />
                 <TabButton 
                    label="Calendario" 
                    targetView="calendar"
                    icon={<svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" /></svg>}
                />
                 <TabButton 
                    label="Historial" 
                    targetView="history"
                    icon={<svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.414-1.414L11 10.586V6z" clipRule="evenodd" /></svg>}
                />
            </div>
            {view === 'list' && (
              <>
                <TaskInput onAddTask={handleAddTask} />
                <TaskList 
                    tasks={filteredTasks} 
                    onUpdateTask={handleUpdateTask}
                    onDeleteTask={handleDeleteTask}
                    onBreakdownTask={handleBreakdownTask}
                    onPrioritizeTasks={handlePrioritizeTasks}
                    onToggleExpand={handleToggleExpand}
                    canExpand={canExpand}
                    onExpandAll={handleExpandAll}
                    onCollapseAll={handleCollapseAll}
                    highlightedTaskId={highlightedTaskId}
                    onToggleTimer={handleToggleTimer}
                    activeTimerTaskId={activeTimerTaskId}
                    filter={taskListFilter}
                    onSetFilter={setTaskListFilter}
                />
              </>
            )}
            {view === 'routines' && <RecurringTasks recurringTasks={recurringTasks} onSave={handleSaveRecurringTask} onDelete={handleDeleteRecurringTask} />}
            {view === 'calendar' && <Calendar tasks={tasks} onUpdateTask={handleUpdateTask} onSelectTask={handleSelectTask} />}
            {view === 'history' && <History tasks={tasks} onSelectTask={handleSelectHistoryTask} />}
        </div>
      </main>
      <Modal title={`Subtareas para "${activeTask?.title}"`} isOpen={isModalOpen} onClose={handleCloseModal}>
        <div>
           <p className="mb-2 text-text-secondary text-sm">
            {suggestions.length > 0 ? "Edita, elimina o añade más subtareas." : "Añade la primera subtarea manualmente o genera algunas con IA."}
          </p>
          <div className={`space-y-1.5 max-h-[30vh] overflow-y-auto pr-2 custom-scrollbar ${isGeneratingSuggestions ? 'opacity-50 pointer-events-none' : ''}`}>
            {suggestions.map((s, i) => (
              <div key={s.id || i} className="flex items-center gap-2 bg-stone-900 p-1.5 rounded-md">
                <input
                  type="text"
                  value={s.title}
                  onChange={(e) => handleSuggestionChange(i, 'title', e.target.value)}
                  placeholder="Título de la sub-tarea"
                  className="flex-grow bg-stone-700 border border-stone-600 rounded-md px-3 py-1 focus:outline-none focus:ring-2 focus:ring-brand-accent transition-colors"
                  disabled={isGeneratingSuggestions}
                />
                <input
                  type="text"
                  value={s.estimatedTime || ''}
                  onChange={(e) => handleSuggestionChange(i, 'estimatedTime', e.target.value)}
                  placeholder="Tiempo est."
                  className="w-32 bg-stone-700 border border-stone-600 rounded-md px-3 py-1 focus:outline-none focus:ring-2 focus:ring-brand-accent transition-colors"
                  disabled={isGeneratingSuggestions}
                />
                <button onClick={() => handleRemoveSuggestion(i)} className="p-2 text-stone-500 hover:text-red-500 transition-colors flex-shrink-0" aria-label="Eliminar sugerencia" disabled={isGeneratingSuggestions}>
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                  </svg>
                </button>
              </div>
            ))}
          </div>
          <div className="mt-3">
            <button onClick={handleAddSuggestion} disabled={isGeneratingSuggestions} className="w-full text-center py-2 px-4 rounded-lg border-2 border-dashed border-stone-600 hover:bg-stone-700 hover:border-stone-500 transition-colors text-text-secondary font-semibold disabled:opacity-50">
              + Añadir paso
            </button>
          </div>
          
          <div className="border-t border-stone-700 mt-4 pt-4">
             <div className="mb-2">
                <label htmlFor="ai-instructions" className="block text-sm font-medium text-text-secondary mb-1">
                Opcional: Generar subtareas con IA
                </label>
                 <p className="text-xs text-stone-400">La IA añadirá nuevas sugerencias a la lista actual.</p>
              </div>
            <textarea
              id="ai-instructions"
              rows={2}
              value={breakdownInstruction}
              onChange={(e) => setBreakdownInstruction(e.target.value)}
              placeholder="Ej: Prioriza las tareas de backend primero"
              className="w-full bg-stone-900 border border-stone-600 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-accent transition-all"
              disabled={isGeneratingSuggestions}
            />
            <button onClick={handleGenerateSuggestions} disabled={isGeneratingSuggestions} className="mt-2 w-full px-4 py-2 rounded-lg bg-brand-primary hover:bg-brand-dark transition-colors disabled:opacity-50">
              {isGeneratingSuggestions ? 'Generando...' : 'Generar Sugerencias'}
            </button>
          </div>


          <div className="flex justify-end gap-3 mt-5">
            <button onClick={handleCloseModal} className="px-4 py-2 rounded-lg bg-stone-600 hover:bg-stone-500 transition-colors">Cancelar</button>
            <button onClick={handleAcceptSuggestions} className="px-4 py-2 rounded-lg bg-brand-secondary hover:bg-brand-dark transition-colors">
                Guardar Cambios
            </button>
          </div>
        </div>
      </Modal>
      <Modal title={selectedTask?.title || "Detalles de Tarea"} isOpen={!!selectedTask} onClose={handleCloseDetailModal}>
        {selectedTask && (
          <div className="space-y-2 max-h-[60vh] overflow-y-auto -mr-2 pr-2 custom-scrollbar">
            <p className="text-text-secondary pb-2 border-b border-stone-700">
              {selectedTask.dueDate 
                ? `Vence el: ${new Date(selectedTask.dueDate + 'T00:00:00').toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric' })}` 
                : 'Sin fecha de entrega'}
            </p>
            {selectedTask.subtasks && selectedTask.subtasks.length > 0 ? (
              <TaskItem
                  key={selectedTask.id}
                  task={selectedTask}
                  onUpdate={handleUpdateTask}
                  onDelete={handleDeleteTask}
                  onBreakdown={handleBreakdownTask}
                  onToggleExpand={handleToggleExpand}
                  level={-1}
                  highlightedTaskId={null}
                  onToggleTimer={handleToggleTimer}
                  activeTimerTaskId={activeTimerTaskId}
              />
            ) : (
              <p className="text-text-secondary italic text-center pt-4">Esta tarea no tiene subtareas.</p>
            )}
          </div>
        )}
      </Modal>
      <Modal title="Confirmar Eliminación" isOpen={!!taskToDelete} onClose={handleCancelDelete}>
        {taskToDelete && (
          <div>
            <p className="text-text-secondary mb-4">
              ¿Estás seguro de que quieres eliminar la tarea "<strong>{taskToDelete.title}</strong>"?
              {taskToDelete.subtasks.length > 0 && ` También se eliminarán sus ${taskToDelete.subtasks.length} subtareas.`}
              <br/>
              <span className="font-semibold">Esta acción no se puede deshacer.</span>
            </p>
            <div className="flex justify-end gap-3 mt-5">
              <button onClick={handleCancelDelete} className="px-4 py-2 rounded-lg bg-stone-600 hover:bg-stone-500 transition-colors">
                Cancelar
              </button>
              <button onClick={handleConfirmDelete} className="px-4 py-2 rounded-lg bg-danger hover:bg-red-900 text-white transition-colors font-semibold">
                Eliminar
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default App;