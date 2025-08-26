import React, { useState } from 'react';
import { RecurringTask, FrequencyType, DayOfWeek, RecurringSubTask } from '../types';
import Modal from './Modal';

interface RecurringTasksProps {
  recurringTasks: RecurringTask[];
  onSave: (task: Omit<RecurringTask, 'id'> & { id?: string }) => void;
  onDelete: (id: string) => void;
}

const weekDays: { label: string, value: DayOfWeek }[] = [
  { label: 'D', value: 0 }, { label: 'L', value: 1 }, { label: 'M', value: 2 },
  { label: 'X', value: 3 }, { label: 'J', value: 4 }, { label: 'V', value: 5 },
  { label: 'S', value: 6 },
];

const RecurringTasks: React.FC<RecurringTasksProps> = ({ recurringTasks, onSave, onDelete }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentTask, setCurrentTask] = useState<(Omit<RecurringTask, 'id'> & { id?: string }) | null>(null);

  const emptyTask: Omit<RecurringTask, 'id'> = {
    title: '', frequency: 'daily', daysOfWeek: [],
    time: '09:00', estimatedTime: '', subtasks: [],
  };

  const handleOpenCreateModal = () => {
    setCurrentTask(emptyTask);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (task: RecurringTask) => {
    setCurrentTask(JSON.parse(JSON.stringify(task))); // Deep copy
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setCurrentTask(null);
  };
  
  const handleFieldChange = (field: keyof Omit<RecurringTask, 'id'>, value: any) => {
    setCurrentTask(prev => prev ? { ...prev, [field]: value } : null);
  };

  const handleDayToggle = (day: DayOfWeek) => {
    if (!currentTask) return;
    const currentDays = currentTask.daysOfWeek || [];
    const newDays = currentDays.includes(day)
      ? currentDays.filter(d => d !== day)
      : [...currentDays, day];
    handleFieldChange('daysOfWeek', newDays);
  };

  const handleAddSubtask = () => {
    if (!currentTask) return;
    const newSubtask: RecurringSubTask = { id: crypto.randomUUID(), title: '', estimatedTime: '' };
    handleFieldChange('subtasks', [...currentTask.subtasks, newSubtask]);
  };

  const handleRemoveSubtask = (id: string) => {
    if (!currentTask) return;
    handleFieldChange('subtasks', currentTask.subtasks.filter(s => s.id !== id));
  };
  
  const handleSubtaskChange = (id: string, field: 'title' | 'estimatedTime', value: string) => {
    if (!currentTask) return;
    const newSubtasks = currentTask.subtasks.map(s =>
      s.id === id ? { ...s, [field]: value } : s
    );
    handleFieldChange('subtasks', newSubtasks);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentTask || !currentTask.title.trim() || !currentTask.time) return;

    if (currentTask.frequency === 'weekly' && (!currentTask.daysOfWeek || currentTask.daysOfWeek.length === 0)) {
      alert("Por favor, selecciona al menos un día de la semana.");
      return;
    }
    
    const taskToSave = { ...currentTask };
    if (taskToSave.frequency === 'daily') {
      delete taskToSave.daysOfWeek;
    } else if (taskToSave.daysOfWeek) {
      taskToSave.daysOfWeek.sort((a,b) => a-b);
    }
    
    onSave(taskToSave);
    handleCloseModal();
  };

  return (
    <div className="p-3 md:p-4 space-y-6">
      <div className="flex justify-between items-center flex-wrap gap-2">
        <h2 className="text-xl font-semibold text-text-secondary">Rutinas Activas</h2>
        <button onClick={handleOpenCreateModal} className="bg-brand-primary hover:bg-brand-dark text-white font-bold py-2 px-4 rounded-lg transition-colors">
          + Crear Nueva Rutina
        </button>
      </div>

      {recurringTasks.length > 0 ? (
        <div className="space-y-2">
          {recurringTasks.map(task => (
            <div key={task.id} className="flex justify-between items-center p-3 bg-stone-900 rounded-lg border border-stone-700">
              <div>
                <p className="text-text-primary font-semibold">{task.title}</p>
                <p className="text-xs text-brand-light font-mono">
                  {task.frequency === 'daily' ? 'Cada día' : `Cada ${task.daysOfWeek?.map(d => weekDays.find(wd => wd.value === d)!.label).join(', ')}`} a las {task.time}
                </p>
                 {task.subtasks.length > 0 && (
                    <p className="text-xs text-stone-400 mt-1">{task.subtasks.length} sub-elementos</p>
                 )}
              </div>
              <div className="flex items-center gap-1">
                 <button onClick={() => handleOpenEditModal(task)} className="p-2 text-text-secondary hover:text-brand-accent transition-colors" title="Editar rutina">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path d="M17.414 2.586a2 2 0 00-2.828 0L7 10.172V13h2.828l7.586-7.586a2 2 0 000-2.828z" /><path fillRule="evenodd" d="M2 6a2 2 0 012-2h4a1 1 0 010 2H4v10h10v-4a1 1 0 112 0v4a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" clipRule="evenodd" /></svg>
                </button>
                <button onClick={() => onDelete(task.id)} className="p-2 text-text-secondary hover:text-red-500 transition-colors" title="Eliminar rutina">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-12 px-4 bg-surface-dark rounded-lg border-2 border-dashed border-stone-700">
          <p className="text-text-secondary">No tienes rutinas. ¡Crea una para automatizar tus tareas!</p>
        </div>
      )}

      {isModalOpen && currentTask && (
        <Modal title={currentTask.id ? "Editar Rutina" : "Crear Nueva Rutina"} isOpen={isModalOpen} onClose={handleCloseModal}>
          <form onSubmit={handleSubmit} className="space-y-4">
            <input
              type="text" value={currentTask.title}
              onChange={e => handleFieldChange('title', e.target.value)}
              placeholder="Título (ej. Reunión de equipo)"
              className="w-full bg-surface-dark border border-stone-600 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-brand-accent" required
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1">Frecuencia</label>
                <select value={currentTask.frequency} onChange={e => handleFieldChange('frequency', e.target.value)}
                  className="w-full bg-surface-dark border border-stone-600 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-accent"
                ><option value="daily">Diario</option><option value="weekly">Semanal</option></select>
              </div>
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1">Hora</label>
                <input type="time" value={currentTask.time} onChange={e => handleFieldChange('time', e.target.value)}
                  className="w-full bg-surface-dark border border-stone-600 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-accent"
                  required style={{colorScheme: 'dark'}}
                />
              </div>
            </div>
            {currentTask.frequency === 'weekly' && (
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-2">Días de la semana</label>
                <div className="flex justify-center gap-2">
                  {weekDays.map(day => (
                    <button type="button" key={day.value} onClick={() => handleDayToggle(day.value)}
                      className={`h-10 w-10 font-bold rounded-full transition-colors ${ (currentTask.daysOfWeek || []).includes(day.value) ? 'bg-brand-accent text-white' : 'bg-surface-dark hover:bg-stone-700' }`}
                    >{day.label}</button>
                  ))}
                </div>
              </div>
            )}
            
            <div className="border-t border-stone-700 pt-4">
                <h3 className="text-lg font-semibold text-text-secondary mb-2">Sub-elementos</h3>
                <div className="space-y-2 max-h-[25vh] overflow-y-auto pr-2 custom-scrollbar">
                    {(currentTask.subtasks || []).map((sub) => (
                    <div key={sub.id} className="flex items-center gap-2 bg-stone-900 p-1.5 rounded-md">
                        <input type="text" value={sub.title} onChange={(e) => handleSubtaskChange(sub.id, 'title', e.target.value)}
                            placeholder="Título del sub-elemento"
                            className="flex-grow bg-stone-700 border border-stone-600 rounded-md px-3 py-1 focus:outline-none focus:ring-2 focus:ring-brand-accent"/>
                        <input type="text" value={sub.estimatedTime || ''} onChange={(e) => handleSubtaskChange(sub.id, 'estimatedTime', e.target.value)}
                            placeholder="Tiempo est."
                            className="w-32 bg-stone-700 border border-stone-600 rounded-md px-3 py-1 focus:outline-none focus:ring-2 focus:ring-brand-accent"/>
                        <button type="button" onClick={() => handleRemoveSubtask(sub.id)} className="p-2 text-stone-500 hover:text-red-500 transition-colors flex-shrink-0" aria-label="Eliminar sub-elemento">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" /></svg>
                        </button>
                    </div>
                    ))}
                </div>
                <div className="mt-2">
                    <button type="button" onClick={handleAddSubtask} className="w-full text-center py-2 px-4 rounded-lg border-2 border-dashed border-stone-600 hover:bg-stone-700 hover:border-stone-500 transition-colors text-text-secondary font-semibold">
                    + Añadir sub-elemento
                    </button>
                </div>
            </div>

            <div className="flex justify-end gap-3 pt-3">
              <button type="button" onClick={handleCloseModal} className="px-4 py-2 rounded-lg bg-stone-600 hover:bg-stone-500 transition-colors">Cancelar</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-brand-primary hover:bg-brand-dark transition-colors">Guardar Rutina</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};

export default RecurringTasks;