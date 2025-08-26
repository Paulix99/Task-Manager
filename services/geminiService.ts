
import { GoogleGenAI, Type } from "@google/genai";
import { Task, TaskStatus } from '../types';

if (!process.env.API_KEY) {
  throw new Error("API_KEY environment variable not set");
}

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const breakdownSchema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      title: {
        type: Type.STRING,
        description: 'El nombre conciso de la sub-tarea.'
      },
      estimatedTime: {
        type: Type.STRING,
        description: 'Una estimación de tiempo realista (ej. "30 minutos", "2 horas").'
      }
    },
    required: ["title", "estimatedTime"]
  }
};

const prioritySchema = {
    type: Type.OBJECT,
    properties: {
        prioritizedTitles: {
            type: Type.ARRAY,
            description: "Una lista de los títulos de las tareas, reordenados por prioridad.",
            items: {
                type: Type.STRING,
            },
        },
    },
    required: ["prioritizedTitles"],
};

const estimationSchema = {
    type: Type.OBJECT,
    properties: {
        estimatedTime: {
            type: Type.STRING,
            description: 'Una estimación de tiempo realista para completar la tarea (ej. "30 minutos", "2 horas"). Devuelve solo la cadena de texto con la estimación.'
        }
    },
    required: ["estimatedTime"]
};

export const estimateTaskTimeWithAI = async (taskTitle: string): Promise<string> => {
  try {
    const prompt = `Actúa como un experto en gestión de proyectos. Proporciona una estimación de tiempo concisa y realista para completar la siguiente tarea: "${taskTitle}". Responde únicamente con el objeto JSON que se ajuste al esquema proporcionado.`;
    
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: estimationSchema,
      },
    });

    const jsonText = response.text.trim();
    const result = JSON.parse(jsonText);
    
    if (result.estimatedTime && typeof result.estimatedTime === 'string') {
        return result.estimatedTime;
    }
    throw new Error("Invalid response format from AI for time estimation.");

  } catch (error) {
    console.error("Error estimating task time with AI:", error);
    throw new Error("Failed to get time estimation from AI.");
  }
};

export const breakdownTaskWithAI = async (taskTitle: string, instructions?: string): Promise<Omit<Task, 'id' | 'status' | 'subtasks'>[]> => {
  try {
    const instructionPrompt = instructions 
      ? `Ten en cuenta estas indicaciones adicionales del usuario: "${instructions}".` 
      : '';
    const prompt = `Actúa como un experto en gestión de proyectos. Desglosa la siguiente tarea compleja en sub-tareas más pequeñas y manejables. Para cada sub-tarea, proporciona un título claro y un tiempo estimado para completarla. La tarea principal es: "${taskTitle}". ${instructionPrompt} Responde únicamente con el objeto JSON que se ajuste al esquema proporcionado.`;
    
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: breakdownSchema,
      },
    });

    const jsonText = response.text.trim();
    const suggestions = JSON.parse(jsonText);
    
    return suggestions as Omit<Task, 'id' | 'status' | 'subtasks'>[];
  } catch (error) {
    console.error("Error breaking down task with AI:", error);
    throw new Error("Failed to get suggestions from AI. Please check the console for details.");
  }
};


export const prioritizeTasksWithAI = async (tasks: Task[]): Promise<string[]> => {
    try {
        const taskTitles = tasks.filter(t => t.status === TaskStatus.ToDo).map(t => t.title);
        if (taskTitles.length < 2) {
            return taskTitles; // No need to prioritize less than 2 tasks
        }
        const prompt = `Actúa como un asistente de productividad. Dada la siguiente lista de títulos de tareas, reorganízala en un orden lógico y priorizado para máxima eficiencia. No añadas, elimines ni modifiques los títulos. La lista de tareas es: ${JSON.stringify(taskTitles)}. Responde únicamente con el objeto JSON que se ajuste al esquema proporcionado.`;
        
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: prioritySchema,
            },
        });

        const jsonText = response.text.trim();
        const result = JSON.parse(jsonText);

        if (result.prioritizedTitles && Array.isArray(result.prioritizedTitles)) {
            return result.prioritizedTitles;
        }

        throw new Error("Invalid response format from AI for prioritization.");
    } catch (error) {
        console.error("Error prioritizing tasks with AI:", error);
        throw new Error("Failed to prioritize tasks with AI. Please check the console for details.");
    }
};