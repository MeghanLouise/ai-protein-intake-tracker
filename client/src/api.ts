import { auth } from './firebase';
import type {
  Entry,
  Estimate,
  ExerciseCatalog,
  ExerciseCatalogResponse,
  ImagePayload,
  LastWorkoutResponse,
  MealTag,
  SavedMeal,
  SavedMealsResponse,
  SupplementChecksResponse,
  SupplementsResponse,
  TodayResponse,
  WorkoutActivityResponse,
  WorkoutHistoryResponse,
  WorkoutInsight,
  WorkoutSet,
  WorkoutsResponse,
} from './types';

async function request<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  // Firebase caches the token and refreshes it automatically when it's about to expire.
  const token = await auth?.currentUser?.getIdToken();
  const res = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { 'X-Firebase-Auth': token }), // not Authorization: see backend/lib/auth.js
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data as T;
}

export const checkInvite = (code: string) =>
  request<{ ok: true }>('/api/invite/check', 'POST', { code });

export const getMe = () => request<{ activated: boolean }>('/api/me');

export const redeemInvite = (code: string) =>
  request<{ activated: true }>('/api/invite/redeem', 'POST', { code });

// The server may be in another timezone, so send our local date and time.
const localDate = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD
const localTime = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
export const todayDate = localDate;

// Meals/sets logged retrospectively on an earlier day have no meaningful clock time, so they get
// a neutral midday one. Entries within a day are ordered by when they were added, not by this.
const timeFor = (date: string) => (date === localDate() ? localTime() : '12:00');

export const getToday = () => request<TodayResponse>(`/api/today?date=${localDate()}`);

// Same endpoint, for the calendar view: any past date.
export const getDay = (date: string) => request<TodayResponse>(`/api/today?date=${date}`);

export const estimateNutrition = (text: string, image?: ImagePayload) =>
  request<Estimate>('/api/estimate', 'POST', { text, image });

// `date` defaults to today; pass an earlier one to log a meal retrospectively.
export const saveEntry = (
  description: string,
  protein_g: number,
  calories: number,
  fiber_g: number,
  date = localDate(),
) =>
  request<Entry>('/api/entries', 'POST', {
    description,
    protein_g,
    calories,
    fiber_g,
    date,
    time: timeFor(date),
  });

// Edit a previously logged entry, e.g. from the calendar's day-detail view. Its date/time stay
// as they were; only the meal's content changes.
export const updateEntry = (
  id: string,
  description: string,
  protein_g: number,
  calories: number,
  fiber_g: number,
) => request<Entry>(`/api/entries/${id}`, 'PUT', { description, protein_g, calories, fiber_g });

export const deleteEntry = (id: string) => request<{ ok: true }>(`/api/entries/${id}`, 'DELETE');

export const saveGoal = (goal: number) => request<{ goal: number }>('/api/goal', 'PUT', { goal });

// Saved meal configurations, so a past meal can be re-added without retyping it.
export const getSavedMeals = (tag?: MealTag) =>
  request<SavedMealsResponse>(`/api/saved-meals${tag ? `?tag=${encodeURIComponent(tag)}` : ''}`);

export const saveMealConfig = (
  name: string,
  tag: MealTag,
  description: string,
  protein_g: number,
  calories: number,
  fiber_g: number,
) => request<SavedMeal>('/api/saved-meals', 'POST', { name, tag, description, protein_g, calories, fiber_g });

export const getWorkouts = (date: string) => request<WorkoutsResponse>(`/api/workouts?date=${date}`);

// `date` defaults to today; pass an earlier one to log a set retrospectively.
export const saveWorkout = (
  category: string,
  exercise: string,
  weight: number,
  reps: number,
  date = localDate(),
) =>
  request<WorkoutSet>('/api/workouts', 'POST', {
    category,
    exercise,
    weight,
    reps,
    date,
    time: timeFor(date),
  });

// Edit a previously logged set, e.g. from the calendar's day-detail view. Its date/time stay as
// they were; only the exercise/weight/reps change.
export const updateWorkout = (id: string, category: string, exercise: string, weight: number, reps: number) =>
  request<WorkoutSet>(`/api/workouts/${id}`, 'PUT', { category, exercise, weight, reps });

export const deleteWorkout = (id: string) => request<{ ok: true }>(`/api/workouts/${id}`, 'DELETE');

// The most recent earlier session logged for a day type, e.g. "what did I do last Push day?"
export const getLastWorkout = (category: string, before = localDate()) =>
  request<LastWorkoutResponse>(
    `/api/workouts/last?category=${encodeURIComponent(category)}&before=${before}`,
  );

export const getWorkoutActivity = (from: string, to: string) =>
  request<WorkoutActivityResponse>(`/api/workouts/activity?from=${from}&to=${to}`);

// Every set ever logged, for the progress chart.
export const getWorkoutHistory = () => request<WorkoutHistoryResponse>('/api/workouts/history');

export const getWorkoutInsight = (exercise?: string) =>
  request<WorkoutInsight>('/api/workouts/insights', 'POST', { exercise });

export const getExerciseCatalog = () => request<ExerciseCatalogResponse>('/api/exercise-catalog');

export const saveExerciseCatalog = (catalog: ExerciseCatalog) =>
  request<{ catalog: ExerciseCatalog }>('/api/exercise-catalog', 'PUT', { catalog });

export const getSupplements = () => request<SupplementsResponse>('/api/supplements');

export const addSupplement = (name: string) =>
  request<SupplementsResponse>('/api/supplements', 'POST', { name });

export const removeSupplement = (name: string) =>
  request<SupplementsResponse>('/api/supplements/remove', 'POST', { name });

export const getSupplementChecks = (date: string) =>
  request<SupplementChecksResponse>(`/api/supplement-checks?date=${date}`);

export const setSupplementCheck = (name: string, taken: boolean) =>
  request<{ ok: true }>('/api/supplement-checks', 'PUT', { name, taken, date: localDate() });

// Read a File as { mimeType, data } with base64 data (no data: prefix).
export function readImage(file: File): Promise<ImagePayload> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve({ mimeType: file.type, data: (reader.result as string).split(',')[1] });
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export const errorMessage = (err: unknown) => (err instanceof Error ? err.message : String(err));
