"use client";

import { useEffect, useMemo, useState } from "react";
import { fetchAuthSession, signOut } from "aws-amplify/auth";

interface DashboardProps {
  email: string;
}

type TodoRecord = {
  id: string;
  userId: string;
  title: string;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
};

const AUTH_SESSION_TIMEOUT_MS = 10000;
const API_REQUEST_TIMEOUT_MS = 60000;

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(message)), timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
}

async function getAuthHeader(): Promise<string> {
  const session = await withTimeout(
    fetchAuthSession(),
    AUTH_SESSION_TIMEOUT_MS,
    `Auth session timeout after ${AUTH_SESSION_TIMEOUT_MS}ms`
  );
  const token = session.tokens?.idToken?.toString() || session.tokens?.accessToken?.toString();
  if (!token) {
    throw new Error("No authentication token available");
  }
  return `Bearer ${token}`;
}

async function fetchFromTodoApi(url: string, options?: RequestInit): Promise<Response> {
  const auth = await getAuthHeader();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), API_REQUEST_TIMEOUT_MS);

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        ...options?.headers,
        Authorization: auth,
        "Content-Type": "application/json",
      },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error(`Request timeout after ${API_REQUEST_TIMEOUT_MS}ms: ${url}`);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function readErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const data = await response.clone().json();
    if (data && typeof data.error === "string" && data.error.trim().length > 0) {
      return data.error;
    }
  } catch {
    // Ignore parse error and use fallback message.
  }
  return `${fallback} (${response.status})`;
}

async function getTodos(): Promise<TodoRecord[]> {
  const response = await fetchFromTodoApi("/api/todos");
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, "Failed to fetch todos"));
  }
  const data = (await response.json()) as { todos?: TodoRecord[] };
  return Array.isArray(data.todos) ? data.todos : [];
}

async function createTodo(title: string): Promise<TodoRecord> {
  const response = await fetchFromTodoApi("/api/todos", {
    method: "POST",
    body: JSON.stringify({ title }),
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, "Failed to create todo"));
  }
  return response.json() as Promise<TodoRecord>;
}

async function updateTodo(payload: { id: string; title?: string; completed?: boolean }): Promise<TodoRecord> {
  const response = await fetchFromTodoApi("/api/todos", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, "Failed to update todo"));
  }
  return response.json() as Promise<TodoRecord>;
}

export default function Dashboard({ email }: DashboardProps) {
  const [todos, setTodos] = useState<TodoRecord[]>([]);
  const [title, setTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pendingCount = useMemo(() => todos.filter((todo) => !todo.completed).length, [todos]);

  const loadTodos = async () => {
    try {
      setError(null);
      setLoading(true);
      const data = await getTodos();
      setTodos(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load todos.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTodos();
  }, []);

  const handleCreateTodo = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError("Please enter a todo title.");
      return;
    }

    try {
      setError(null);
      setSaving(true);
      const created = await createTodo(trimmed);
      setTodos((current) => [created, ...current]);
      setTitle("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create todo.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleTodo = async (todo: TodoRecord) => {
    try {
      setError(null);
      const updated = await updateTodo({ id: todo.id, completed: !todo.completed });
      setTodos((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update todo.");
    }
  };

  const handleLogout = async () => {
    await signOut();
    window.location.reload();
  };

  return (
    <main className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-2xl px-4 py-10">
        <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold text-slate-900">Simple Todo Dashboard</h1>
              <p className="text-sm text-slate-600">Signed in as {email}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-100"
            >
              Sign out
            </button>
          </div>

          <form onSubmit={handleCreateTodo} className="mt-4 flex gap-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Add a todo"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-sky-500"
              disabled={saving}
            />
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-sky-600 px-4 py-2 text-white hover:bg-sky-700 disabled:opacity-60"
            >
              Add
            </button>
          </form>

          {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-medium text-slate-900">Your Todos</h2>
            <span className="text-sm text-slate-600">{pendingCount} pending</span>
          </div>

          {loading ? (
            <p className="text-sm text-slate-600">Loading todos...</p>
          ) : todos.length === 0 ? (
            <p className="text-sm text-slate-600">No todos yet.</p>
          ) : (
            <ul className="space-y-2">
              {todos.map((todo) => (
                <li
                  key={todo.id}
                  className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2"
                >
                  <input
                    type="checkbox"
                    checked={todo.completed}
                    onChange={() => {
                      void handleToggleTodo(todo);
                    }}
                  />
                  <span className={todo.completed ? "text-slate-400 line-through" : "text-slate-800"}>{todo.title}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </main>
  );
}
