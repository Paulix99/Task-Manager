import React, { useState, useRef, useEffect } from 'react';
import { Task, TaskStatus } from '../types';

interface TaskItemProps {
  task: Task;
  onUpdate: (id: string, updates: Partial<Task>) => void;
  onDelete: (id: string) => void;
  onBreakdown: (task: Task) => void;
  onToggleExpand: (id: string) => void;
  level?: number;
  highlightedTaskId: string | null;
  onToggleTimer: (id: string) => void;
  activeTimerTaskId: string | null;
}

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

const formatTime = (totalSeconds: number = 0): string => {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

const formatDateForDisplay = (dateString: string): { text: string; isToday: boolean } => {
  const date = new Date(dateString + 'T00:00:00');
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const isToday = date.getTime() === today.getTime();

  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const isTomorrow = date.getTime() === tomorrow.getTime();

  let text: string;
  if (isToday) {
    text = 'Hoy';
  } else if (isTomorrow) {
    text = 'Mañana';
  } else {
    // Format to "15 sep", removing the dot from "sep."
    text = date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace(/\.$/, '');
  }

  return { text, isToday };
};


const TaskItem: React.FC<TaskItemProps> = ({ task, onUpdate, onDelete, onBreakdown, onToggleExpand, level = 0, highlightedTaskId, onToggleTimer, activeTimerTaskId }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [newTitle, setNewTitle] = useState(task.title);
  const inputRef = useRef<HTMLInputElement>(null);

  const isDone = task.status === TaskStatus.Done;
  const hasSubtasks = task.subtasks && task.subtasks.length > 0;
  const isHighlighted = task.id === highlightedTaskId;
  const isTimerRunning = task.id === activeTimerTaskId;

  useEffect(() => {
    if (isEditing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [isEditing]);

  useEffect(() => {
    if (!isEditing) {
        setNewTitle(task.title);
    }
  }, [task.title, isEditing]);

  const handleStartEditing = () => {
    if (isDone || task.isGenerated) return;
    setIsEditing(true);
  };

  const handleFinishEditing = () => {
    if (newTitle.trim() && newTitle.trim() !== task.title) {
      onUpdate(task.id, { title: newTitle.trim() });
    }
    setIsEditing(false);
  };

  const handleCancelEditing = () => {
    setNewTitle(task.title);
    setIsEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleFinishEditing();
    } else if (e.key === 'Escape') {
      handleCancelEditing();
    }
  };

  let percentage = 0;
  if (hasSubtasks) {
      const stats = getCompletionStats(task);
      if(stats.total > 0) {
          percentage = Math.round((stats.completed / stats.total) * 100);
      }
  }

  const handleToggleStatus = () => {
    onUpdate(task.id, { status: isDone ? TaskStatus.ToDo : TaskStatus.Done });
  };
  
  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onUpdate(task.id, { dueDate: e.target.value || undefined });
  };

  // Special rendering case for the modal: don't render the parent task itself, only its children.
  if (level < 0) {
    return (
      <div className="space-y-1">
        {task.subtasks.map(subtask => (
          <TaskItem
            key={subtask.id}
            task={subtask}
            onUpdate={onUpdate}
            onDelete={onDelete}
            onBreakdown={onBreakdown}
            onToggleExpand={onToggleExpand}
            level={0} // Start subtasks at level 0 for correct indentation
            highlightedTaskId={null}
            onToggleTimer={onToggleTimer}
            activeTimerTaskId={activeTimerTaskId}
          />
        ))}
      </div>
    );
  }

  return (
    <div className={`ml-${level * 3}`} data-task-id={task.id}>
      <div className={`bg-surface-dark p-2 rounded-lg shadow-md border transition-all hover:border-brand-accent group ${isHighlighted ? 'border-brand-accent ring-2 ring-brand-accent' : 'border-stone-700'}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 flex-grow min-w-0">
            {hasSubtasks ? (
              <button onClick={() => onToggleExpand(task.id)} className="p-1 text-stone-400 hover:text-white" title={task.isExpanded ? "Plegar subtareas" : "Expandir subtareas"}>
                <svg xmlns="http://www.w3.org/2000/svg" className={`h-5 w-5 transition-transform duration-200 ${task.isExpanded ? 'rotate-90' : ''}`} viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
                </svg>
              </button>
            ) : <div className="w-7 h-7 flex-shrink-0"></div>}
            
            <input
              type="checkbox"
              checked={isDone}
              onChange={handleToggleStatus}
              className="h-5 w-5 rounded bg-stone-700 border-stone-600 text-brand-secondary focus:ring-brand-accent flex-shrink-0"
              aria-label={`Marcar '${task.title}' como completada`}
            />
            {isEditing ? (
              <input
                ref={inputRef}
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                onBlur={handleFinishEditing}
                onKeyDown={handleKeyDown}
                className="flex-grow bg-stone-700 border-none rounded px-1 py-0 text-text-primary focus:outline-none focus:ring-2 focus:ring-brand-accent w-full"
              />
            ) : (
              <span
                onClick={handleStartEditing}
                className={`flex-grow truncate ${isDone ? 'line-through text-text-secondary' : 'text-text-primary'} ${!isDone && !task.isGenerated ? 'cursor-text hover:bg-stone-700/50 rounded px-1' : ''}`}
                title={!isDone && !task.isGenerated ? "Haz clic para editar" : ""}
              >
                {task.title}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 flex-shrink-0 ml-2">
            {(task.timeSpent || task.estimatedTime) && (
              <span className="text-xs text-stone-300 bg-stone-700 px-2 py-1 rounded-md hidden sm:flex items-center gap-1 font-mono">
                 <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.414-1.414L11 10.586V6z" clipRule="evenodd" />
                </svg>
                <span>{formatTime(task.timeSpent)}</span>
                {task.estimatedTime && <span className="text-stone-400">/ {task.estimatedTime}</span>}
              </span>
            )}
            
            <button
              onClick={() => onToggleTimer(task.id)}
              disabled={isDone}
              className={`p-2 rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${isTimerRunning ? 'text-brand-accent bg-brand-accent/20' : 'text-text-secondary hover:bg-stone-700'}`}
              title={isTimerRunning ? "Pausar cronómetro" : "Iniciar cronómetro"}
            >
              {isTimerRunning ? (
                 <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM7 8a1 1 0 00-1 1v2a1 1 0 102 0V9a1 1 0 00-1-1zm5 0a1 1 0 00-1 1v2a1 1 0 102 0V9a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" /></svg>
              )}
            </button>

            <div className="relative group">
                <label
                  htmlFor={`due-date-${task.id}`}
                  className={`flex items-center justify-center p-2 rounded-md transition-colors w-[70px] text-center ${task.isGenerated ? 'opacity-50 cursor-not-allowed' : 'hover:bg-stone-700 cursor-pointer'}`}
                  title={task.dueDate ? `Vence: ${new Date(task.dueDate + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}` : "Asignar fecha"}
                >
                  {task.dueDate ? (
                    (() => {
                      const { text, isToday } = formatDateForDisplay(task.dueDate);
                      return (
                        <span className={`text-xs font-semibold whitespace-nowrap ${isToday ? 'text-brand-accent' : 'text-text-secondary'}`}>
                          {text}
                        </span>
                      );
                    })()
                  ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-text-secondary" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" />
                    </svg>
                  )}
                </label>
                {!task.isGenerated && (
                  <input
                    type="date"
                    id={`due-date-${task.id}`}
                    value={task.dueDate || ''}
                    onChange={handleDateChange}
                    className="absolute right-0 top-full mt-2 z-10 p-2 bg-stone-900 border border-stone-600 rounded opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-opacity w-40"
                    style={{ colorScheme: 'dark' }}
                  />
                )}
            </div>

            <button
              onClick={() => onBreakdown(task)}
              className="p-2 text-text-secondary hover:text-brand-accent transition-colors"
              title="Gestionar subtareas"
            >
               <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M3 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h6a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" />
                </svg>
            </button>
            <button
              onClick={() => onDelete(task.id)}
              className="p-2 text-text-secondary hover:text-red-500 transition-colors"
              title="Eliminar tarea"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          </div>
        </div>
        {hasSubtasks && (
          <div className="mt-2 pl-7 pr-1">
            <div className="flex items-center gap-2">
              <span className="text-xs text-text-secondary font-mono w-9 text-right">{percentage}%</span>
              <div className="w-full bg-stone-600 rounded-full h-1.5">
                <div 
                  className="bg-brand-accent h-1.5 rounded-full transition-all duration-300 ease-in-out" 
                  style={{ width: `${percentage}%` }}>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      {hasSubtasks && task.isExpanded && (
           <div className="mt-1 space-y-1">
              {task.subtasks.map(subtask => (
                  <TaskItem
                      key={subtask.id}
                      task={subtask}
                      onUpdate={onUpdate}
                      onDelete={onDelete}
                      onBreakdown={onBreakdown}
                      onToggleExpand={onToggleExpand}
                      level={level + 1}
                      highlightedTaskId={highlightedTaskId}
                      onToggleTimer={onToggleTimer}
                      activeTimerTaskId={activeTimerTaskId}
                  />
              ))}
          </div>
      )}
    </div>
  );
};

export default TaskItem;