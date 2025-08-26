import React from 'react';
import { Task } from '../types';
import TaskItem from './TaskItem';

type TaskListFilter = 'today' | 'week' | 'month' | 'year' | 'all';

interface TaskListProps {
  tasks: Task[];
  onUpdateTask: (id: string, updates: Partial<Task>) => void;
  onDeleteTask: (id:string) => void;
  onBreakdownTask: (task: Task) => void;
  onPrioritizeTasks: () => void;
  onToggleExpand: (id: string) => void;
  canExpand: boolean;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  highlightedTaskId: string | null;
  onToggleTimer: (id: string) => void;
  activeTimerTaskId: string | null;
  filter: TaskListFilter;
  onSetFilter: (filter: TaskListFilter) => void;
}

const FilterButton: React.FC<{
  label: string;
  value: TaskListFilter;
  current: TaskListFilter;
  onClick: (filter: TaskListFilter) => void;
}> = ({ label, value, current, onClick }) => (
  <button
    onClick={() => onClick(value)}
    className={`px-3 py-1 text-sm rounded-md transition-colors ${
      value === current ? 'bg-brand-accent text-white font-semibold' : 'hover:bg-stone-700 text-text-secondary'
    }`}
  >
    {label}
  </button>
);


const TaskList: React.FC<TaskListProps> = ({ 
  tasks, 
  onUpdateTask, 
  onDeleteTask, 
  onBreakdownTask, 
  onPrioritizeTasks,
  onToggleExpand,
  canExpand,
  onExpandAll,
  onCollapseAll,
  highlightedTaskId,
  onToggleTimer,
  activeTimerTaskId,
  filter,
  onSetFilter
}) => {
  const hasTasks = tasks.length > 0;
  const hasMultipleTodoTasks = tasks.filter(t => t.status === 'TO_DO').length > 1;

  return (
    <div className="p-3 space-y-3">
      <div className="flex justify-between items-center gap-2 flex-wrap border-b border-stone-700 pb-3">
         <div className="flex items-center gap-1 bg-stone-800 p-1 rounded-lg">
          <FilterButton label="Hoy" value="today" current={filter} onClick={onSetFilter} />
          <FilterButton label="Semana" value="week" current={filter} onClick={onSetFilter} />
          <FilterButton label="Mes" value="month" current={filter} onClick={onSetFilter} />
          <FilterButton label="Año" value="year" current={filter} onClick={onSetFilter} />
          <FilterButton label="Todas" value="all" current={filter} onClick={onSetFilter} />
        </div>
        <div className="flex items-center gap-2">
          <button 
            onClick={canExpand ? onExpandAll : onCollapseAll}
            className="flex items-center gap-1.5 p-2 text-sm text-text-secondary hover:bg-stone-700 rounded-md transition-colors"
            title={canExpand ? "Expandir todo" : "Plegar todo"}
          >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
              {canExpand ? 
                <path d="M10 5a1 1 0 011 1v3h3a1 1 0 110 2h-3v3a1 1 0 11-2 0v-3H6a1 1 0 110-2h3V6a1 1 0 011-1z" /> :
                <path d="M10 5a1 1 0 011 1v3h3a1 1 0 110 2h-3v3a1 1 0 11-2 0v-3H6a1 1 0 110-2h3V6a1 1 0 011-1z" transform="rotate(45 10 10)" />
              }
            </svg>
          </button>
          <button 
            onClick={onPrioritizeTasks}
            disabled={!hasMultipleTodoTasks}
            className="flex items-center gap-2 bg-brand-primary hover:bg-brand-dark text-white font-bold py-2 px-3 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm"
            title={!hasMultipleTodoTasks ? "Necesitas al menos 2 tareas pendientes para priorizar" : "Priorizar con IA"}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M3 3a1 1 0 011-1h12a1 1 0 011 1v3a1 1 0 01-.293.707L12 11.414V15a1 1 0 01-.293.707l-2 2A1 1 0 018 17v-5.586L3.293 6.707A1 1 0 013 6V3z" clipRule="evenodd" />
            </svg>
            Priorizar
          </button>
        </div>
      </div>
      {hasTasks ? (
        <div className="space-y-2">
          {tasks.map((task) => (
            <TaskItem
              key={task.id}
              task={task}
              onUpdate={onUpdateTask}
              onDelete={onDeleteTask}
              onBreakdown={onBreakdownTask}
              onToggleExpand={onToggleExpand}
              highlightedTaskId={highlightedTaskId}
              onToggleTimer={onToggleTimer}
              activeTimerTaskId={activeTimerTaskId}
            />
          ))}
        </div>
      ) : (
        <div className="text-center py-12 px-4 bg-surface-dark rounded-lg border-2 border-dashed border-stone-700">
          <p className="text-text-secondary">No hay tareas pendientes para este período.</p>
          <p className="text-sm text-stone-500 mt-1">Prueba a seleccionar otro filtro o a añadir una nueva tarea.</p>
        </div>
      )}
    </div>
  );
};

export default TaskList;
