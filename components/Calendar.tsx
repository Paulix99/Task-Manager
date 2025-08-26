import React, { useState, useMemo, useCallback } from 'react';
import { Task, TaskStatus } from '../types';

type CalendarView = 'month' | 'week' | 'day';

// Date Helpers
const getStartOfWeek = (date: Date) => {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1); // adjust when day is sunday
  return new Date(d.setDate(diff));
};

const addDays = (date: Date, days: number) => {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
};

const formatDate = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatTime = (totalSeconds: number = 0): string => {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

// Helper to recursively calculate completion stats for a single task
const getCompletionStats = (task: Task): { total: number; completed: number } => {
  if (!task.subtasks || task.subtasks.length === 0) {
    return { total: 1, completed: task.status === TaskStatus.Done ? 1 : 0 };
  }

  return task.subtasks.reduce(
    (acc, subtask) => {
      const stats = getCompletionStats(subtask);
      acc.total += stats.total;
      acc.completed += stats.completed;
      return acc;
    },
    { total: 0, completed: 0 }
  );
};

// Helper to aggregate completion stats for a list of tasks
const getDailyCompletionStats = (tasks: Task[]): { total: number; completed: number } => {
    return tasks.reduce(
        (acc, task) => {
            const stats = getCompletionStats(task);
            acc.total += stats.total;
            acc.completed += stats.completed;
            return acc;
        },
        { total: 0, completed: 0 }
    );
};

// Reusable progress bar component
const ProgressBar: React.FC<{ completed: number; total: number }> = ({ completed, total }) => {
    if (total === 0) return null;
    const percentage = Math.round((completed / total) * 100);
    return (
        <div className="flex items-center gap-2" title={`${percentage}% completado`}>
            <div className="w-full bg-stone-600 rounded-full h-1.5">
                <div
                    className="bg-brand-accent h-1.5 rounded-full transition-all duration-300"
                    style={{ width: `${percentage}%` }}
                ></div>
            </div>
            <span className="text-xs text-text-secondary font-mono w-9 text-right">{percentage}%</span>
        </div>
    );
};

interface CalendarProps {
  tasks: Task[];
  onUpdateTask: (id: string, updates: Partial<Task>) => void;
  onSelectTask: (task: Task) => void;
}

const Calendar: React.FC<CalendarProps> = ({ tasks, onSelectTask }) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [view, setView] = useState<CalendarView>('month');

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    // Only process top-level (parent) tasks
    tasks.forEach(task => {
      if (task.dueDate) {
        const tasksForDate = map.get(task.dueDate) || [];
        map.set(task.dueDate, [...tasksForDate, task]);
      }
    });
    return map;
  }, [tasks]);

  const handleDateChange = (increment: number) => {
    setCurrentDate(prevDate => {
      const newDate = new Date(prevDate);
      if (view === 'month') newDate.setMonth(newDate.getMonth() + increment);
      else if (view === 'week') newDate.setDate(newDate.getDate() + (increment * 7));
      else newDate.setDate(newDate.getDate() + increment);
      return newDate;
    });
  };

  const getHeaderTitle = () => {
    if (view === 'month') return currentDate.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
    if (view === 'week') {
      const start = getStartOfWeek(currentDate);
      const end = addDays(start, 6);
      return `${start.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} - ${end.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}`;
    }
    return currentDate.toLocaleDateString('es-ES', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  };

  const ViewSwitcher = () => (
    <div className="flex bg-stone-900 rounded-lg p-1">
      {(['month', 'week', 'day'] as CalendarView[]).map(v => (
        <button
          key={v}
          onClick={() => setView(v)}
          className={`capitalize px-3 py-1 text-sm rounded-md transition-colors ${view === v ? 'bg-brand-secondary text-white' : 'hover:bg-stone-700'}`}
        >
          {v === 'month' ? 'Mes' : v === 'week' ? 'Semana' : 'Día'}
        </button>
      ))}
    </div>
  );

  const renderMonthView = useCallback(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const firstDayOfMonth = (new Date(year, month, 1).getDay() + 6) % 7; // Monday is 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = new Date();
    
    return (
      <>
        <div className="grid grid-cols-7 text-center text-xs text-text-secondary font-bold border-b border-stone-700 pb-2 mb-2">
          {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => <div key={d}>{d}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: firstDayOfMonth }).map((_, i) => <div key={`pad-${i}`} className="rounded-md bg-stone-800/50"></div>)}
          {Array.from({ length: daysInMonth }).map((_, day) => {
            const date = new Date(year, month, day + 1);
            const dateStr = formatDate(date);
            const isToday = formatDate(today) === dateStr;
            const dayTasks = tasksByDate.get(dateStr) || [];
            const stats = getDailyCompletionStats(dayTasks);
            const percentage = stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;

            return (
              <div key={dateStr} className={`p-1 rounded-md h-28 flex flex-col ${isToday ? 'bg-brand-primary/20' : ''}`}>
                <span className={`text-xs font-bold ${isToday ? 'text-brand-light' : 'text-text-secondary'}`}>{day + 1}</span>
                {stats.total > 0 && (
                  <div className="w-full bg-stone-600 rounded-full h-1 my-1" title={`${percentage}% completado`}>
                    <div
                      className="bg-brand-accent h-1 rounded-full"
                      style={{ width: `${percentage}%` }}
                    ></div>
                  </div>
                )}
                <div className="mt-1 space-y-0.5 overflow-y-auto custom-scrollbar flex-grow">
                  {dayTasks.map(task => (
                    <div 
                        key={task.id} 
                        title={`${task.title} - Invertido: ${formatTime(task.timeSpent)}`} 
                        onClick={() => onSelectTask(task)}
                        className={`text-xs px-1 py-0.5 rounded ${task.status === TaskStatus.Done ? 'bg-success/50 line-through text-stone-400' : 'bg-brand-secondary/50'} cursor-pointer hover:ring-1 hover:ring-brand-accent transition-all`}
                    >
                        <p className="truncate">{task.title}</p>
                         {(task.timeSpent && task.timeSpent > 0) && (
                            <p className="text-[10px] text-amber-300/80 font-mono">{formatTime(task.timeSpent)}</p>
                        )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </>
    );
  }, [currentDate, tasksByDate, onSelectTask]);

  const renderWeekView = useCallback(() => {
    const startOfWeek = getStartOfWeek(currentDate);
    const today = new Date();
    
    return (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-2">
            {Array.from({ length: 7 }).map((_, i) => {
                const date = addDays(startOfWeek, i);
                const dateStr = formatDate(date);
                const isToday = formatDate(today) === dateStr;
                const dayTasks = tasksByDate.get(dateStr) || [];
                const stats = getDailyCompletionStats(dayTasks);

                return (
                    <div key={dateStr} className={`p-2 rounded-lg ${isToday ? 'bg-brand-primary/20' : 'bg-stone-800/50'}`}>
                        <p className={`font-bold text-sm ${isToday ? 'text-brand-light' : ''}`}>{date.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' })}</p>
                        {stats.total > 0 && (
                            <div className="my-2">
                                <ProgressBar completed={stats.completed} total={stats.total} />
                            </div>
                        )}
                        <div className="mt-2 space-y-1.5">
                            {dayTasks.length > 0 ? dayTasks.map(task => (
                                <div 
                                    key={task.id}
                                    onClick={() => onSelectTask(task)}
                                    className={`p-2 rounded text-sm ${task.status === TaskStatus.Done ? 'bg-success/50 text-stone-400' : 'bg-brand-secondary/50'} cursor-pointer hover:ring-1 hover:ring-brand-accent transition-all`}
                                >
                                    <p className={`${task.status === TaskStatus.Done ? 'line-through' : ''}`}>{task.title}</p>
                                    {(task.timeSpent || task.estimatedTime) && (
                                      <p className="text-xs text-amber-200/80 font-mono mt-1 flex items-center gap-1">
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                                          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.414-1.414L11 10.586V6z" clipRule="evenodd" />
                                        </svg>
                                        {formatTime(task.timeSpent)}
                                        {task.estimatedTime && <span className="text-stone-300/70">/ {task.estimatedTime}</span>}
                                      </p>
                                    )}
                                </div>
                            )) : <p className="text-xs text-text-secondary italic">No hay tareas</p>}
                        </div>
                    </div>
                );
            })}
        </div>
    );
  }, [currentDate, tasksByDate, onSelectTask]);

  const renderDayView = useCallback(() => {
    const dateStr = formatDate(currentDate);
    const dayTasks = tasksByDate.get(dateStr) || [];
    const stats = getDailyCompletionStats(dayTasks);
    
    return (
        <div className="p-3">
            {dayTasks.length > 0 ? (
                <div className="space-y-4">
                  {stats.total > 0 && (
                     <div>
                        <h4 className="text-sm font-semibold text-text-secondary mb-1">Progreso del Día</h4>
                        <ProgressBar completed={stats.completed} total={stats.total} />
                    </div>
                  )}
                  <div className="space-y-2">
                    {dayTasks.map(task => (
                        <div 
                            key={task.id} 
                            onClick={() => onSelectTask(task)}
                            className={`p-3 rounded flex items-start justify-between gap-3 ${task.status === TaskStatus.Done ? 'bg-success/50 text-text-secondary' : 'bg-brand-secondary/50'} cursor-pointer hover:ring-1 hover:ring-brand-accent transition-all`}
                        >
                           <div className="flex items-center gap-3">
                             <div className={`mt-1 w-2.5 h-2.5 rounded-full ${task.status === TaskStatus.Done ? 'bg-green-400' : 'bg-brand-light'} flex-shrink-0`}></div>
                             <span className={`${task.status === TaskStatus.Done ? 'line-through' : ''}`}>{task.title}</span>
                           </div>
                           {(task.timeSpent || task.estimatedTime) && (
                              <div className="text-sm text-amber-200/90 font-mono text-right flex-shrink-0">
                                {formatTime(task.timeSpent)}
                                {task.estimatedTime && <p className="text-xs text-stone-300/70">/ {task.estimatedTime}</p>}
                              </div>
                            )}
                        </div>
                    ))}
                  </div>
                </div>
            ) : <p className="text-center text-text-secondary italic py-8">No hay tareas programadas para este día.</p>}
        </div>
    );
  }, [currentDate, tasksByDate, onSelectTask]);

  return (
    <div className="p-3">
      <div className="flex justify-between items-center mb-3 flex-wrap gap-2">
        <div className="flex items-center gap-1">
          <button onClick={() => handleDateChange(-1)} className="p-2 rounded-full hover:bg-stone-700 transition-colors">
             <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
          </button>
          <h3 className="text-lg font-semibold w-60 text-center capitalize">{getHeaderTitle()}</h3>
          <button onClick={() => handleDateChange(1)} className="p-2 rounded-full hover:bg-stone-700 transition-colors">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" /></svg>
          </button>
        </div>
        <ViewSwitcher />
      </div>
      {view === 'month' && renderMonthView()}
      {view === 'week' && renderWeekView()}
      {view === 'day' && renderDayView()}
    </div>
  );
};

export default Calendar;