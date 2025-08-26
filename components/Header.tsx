import React from 'react';

const Header: React.FC = () => {
  return (
    <header className="text-center p-3 md:p-4 border-b border-stone-700">
      <h1 className="text-3xl md:text-5xl font-bold bg-gradient-to-r from-brand-secondary to-brand-light text-transparent bg-clip-text">
        Gestor de Tiempo IA
      </h1>
      <p className="text-text-secondary mt-1 text-sm md:text-base">
        Organiza tus tareas con el poder de Gemini
      </p>
    </header>
  );
};

export default Header;