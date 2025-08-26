import React, { useState } from 'react';

interface TaskInputProps {
  onAddTask: (title: string) => Promise<void>;
}

const TaskInput: React.FC<TaskInputProps> = ({ onAddTask }) => {
  const [title, setTitle] = useState('');
  const [isAdding, setIsAdding] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim() && !isAdding) {
      setIsAdding(true);
      await onAddTask(title.trim());
      setTitle('');
      setIsAdding(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex gap-2 p-3">
      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Añadir una tarea compleja (ej. Planear viaje a Japón)"
        className="flex-grow bg-stone-900 border border-stone-600 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-brand-accent transition-all"
        disabled={isAdding}
      />
      <button
        type="submit"
        className="bg-brand-secondary hover:bg-brand-dark text-white font-bold py-2 px-4 rounded-lg transition-colors disabled:opacity-50 w-32"
        disabled={!title.trim() || isAdding}
      >
        {isAdding ? 'Añadiendo...' : 'Añadir Tarea'}
      </button>
    </form>
  );
};

export default TaskInput;