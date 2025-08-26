export enum TaskStatus {
  ToDo = 'TO_DO',
  Done = 'DONE',
}

export type FrequencyType = 'daily' | 'weekly';
export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6; // Sunday - Saturday

export interface RecurringSubTask {
  id: string;
  title: string;
  estimatedTime?: string;
}

export interface RecurringTask {
  id: string;
  title: string;
  frequency: FrequencyType;
  daysOfWeek?: DayOfWeek[]; // For 'weekly'
  time: string; // HH:mm
  estimatedTime?: string;
  subtasks: RecurringSubTask[];
}

export interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  subtasks: Task[];
  estimatedTime?: string;
  isExpanded?: boolean;
  dueDate?: string; 
  completedAt?: string;
  timeSpent?: number; // Time in seconds
  isGenerated?: boolean; // To identify tasks from recurring rules
  recurringTaskId?: string;
}