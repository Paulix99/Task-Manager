import React, { useMemo } from 'react';
import { Task, TaskStatus } from '../types';

interface HistoryProps {
  tasks: Task[];
  onSelectTask: (task: Task) => void;
}

const flattenCompletedTasks = (tasks: Task[]): Task[] => {
  let completed: Task[] = [];
  const findCompleted = (taskArray: Task[]) => {
    for (const task of taskArray) {
      if (task.status === TaskStatus.Done && task.completedAt) {
        completed.push(task);
      }
      if (task.subtasks) {
        findCompleted(task.subtasks);
      }
    }
  };
  findCompleted(tasks);
  return completed;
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

const History: React.FC<HistoryProps> = ({ tasks, onSelectTask }) => {
  const completedTasks = useMemo(() => {
    const flattened = flattenCompletedTasks(tasks);
    return flattened.sort((a, b) => new Date(b.completedAt!).getTime() - new Date(a.completedAt!).getTime());
  }, [tasks]);

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString('es-ES', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="p-3">
      <h2 className="text-xl font-semibold text-text-secondary mb-3">Historial de Tareas Completadas</h2>
      {completedTasks.length > 0 ? (
        <div className="space-y-2 max-h-[65vh] overflow-y-auto pr-2 custom-scrollbar">
          {completedTasks.map(task => (
            <button
              key={task.id}
              onClick={() => onSelectTask(task)}
              className="w-full flex justify-between items-center p-3 bg-stone-900 rounded-lg border border-stone-700 text-left hover:bg-stone-800 hover:border-brand-accent transition-all focus:outline-none focus:ring-2 focus:ring-brand-accent"
            >
              <span className="text-text-primary">{task.title}</span>
              <div className="flex items-center gap-4">
                {(task.timeSpent || task.estimatedTime) && (
                    <span className="text-xs text-brand-accent font-mono flex items-center gap-1.5">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.414-1.414L11 10.586V6z" clipRule="evenodd" />
                        </svg>
                        <span>{formatTime(task.timeSpent)}</span>
                        {task.estimatedTime && <span className="text-stone-400"> / {task.estimatedTime}</span>}
                    </span>
                )}
                <span className="text-xs text-text-secondary font-mono flex-shrink-0 ml-4">
                  {formatDate(task.completedAt!)}
                </span>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="text-center py-12 px-4 bg-surface-dark rounded-lg border-2 border-dashed border-stone-700">
          <p className="text-text-secondary">Aún no has completado ninguna tarea. ¡Manos a la obra!</p>
        </div>
      )}
    </div>
  );
};

export default History;