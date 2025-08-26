import { Task, RecurringTask } from '../types';

const DB_NAME = 'AI-Time-Manager-DB';
const DB_VERSION = 1;
const TASKS_STORE_NAME = 'tasks';
const RECURRING_TASKS_STORE_NAME = 'recurringTasks';

let db: IDBDatabase;

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (db) {
      return resolve(db);
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      console.error("Database error:", request.error);
      reject("Database error");
    };

    request.onsuccess = () => {
      db = request.result;
      resolve(db);
    };

    request.onupgradeneeded = (event) => {
      const dbInstance = (event.target as IDBOpenDBRequest).result;
      if (!dbInstance.objectStoreNames.contains(TASKS_STORE_NAME)) {
        dbInstance.createObjectStore(TASKS_STORE_NAME, { keyPath: 'id' });
      }
      if (!dbInstance.objectStoreNames.contains(RECURRING_TASKS_STORE_NAME)) {
        dbInstance.createObjectStore(RECURRING_TASKS_STORE_NAME, { keyPath: 'id' });
      }
    };
  });
}

export async function saveTasksToDB(tasks: Task[]): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(TASKS_STORE_NAME, 'readwrite');
    const store = transaction.objectStore(TASKS_STORE_NAME);

    // Clear the store before saving the new state to ensure deletions are persisted.
    store.clear();

    // Add each task as an individual record.
    tasks.forEach(task => store.put(task));

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => {
      console.error("Error saving tasks:", transaction.error);
      reject(transaction.error);
    };
  });
}

export async function getTasksFromDB(): Promise<Task[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(TASKS_STORE_NAME, 'readonly');
    const store = transaction.objectStore(TASKS_STORE_NAME);
    const request = store.getAll();

    request.onsuccess = () => {
      resolve(request.result || []);
    };
    request.onerror = () => {
      console.error("Error getting tasks:", request.error);
      reject(request.error);
    };
  });
}

export async function saveRecurringTasksToDB(recurringTasks: RecurringTask[]): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(RECURRING_TASKS_STORE_NAME, 'readwrite');
    const store = transaction.objectStore(RECURRING_TASKS_STORE_NAME);
    
    store.clear();

    recurringTasks.forEach(task => store.put(task));

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => {
      console.error("Error saving recurring tasks:", transaction.error);
      reject(transaction.error);
    };
  });
}

export async function getRecurringTasksFromDB(): Promise<RecurringTask[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(RECURRING_TASKS_STORE_NAME, 'readonly');
    const store = transaction.objectStore(RECURRING_TASKS_STORE_NAME);
    const request = store.getAll();

    request.onsuccess = () => {
      resolve(request.result || []);
    };
    request.onerror = () => {
      console.error("Error getting recurring tasks:", request.error);
      reject(request.error);
    };
  });
}
