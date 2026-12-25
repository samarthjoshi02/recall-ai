import { Platform } from 'react-native';
import { supabase } from './supabase';

const RAW_API_BASE = (process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:8000/api/v1').replace(/\/$/, '');
const API_BASE =
  Platform.OS === 'web' ? RAW_API_BASE.replace('10.0.2.2', 'localhost') : RAW_API_BASE;

async function getAuthHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new Error('You are not signed in. Please log in again.');
  }
  return {
    Authorization: `Bearer ${token}`,
  };
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const authHeaders = await getAuthHeaders();
  const isFormData = options.body instanceof FormData;
  const headers: Record<string, string> = {
    ...authHeaders,
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...((options.headers as Record<string, string>) || {}),
  };

  const resp = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const text = await resp.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { detail: text };
  }

  if (!resp.ok) {
    throw new Error(json?.detail || `Request failed (${resp.status})`);
  }
  return json as T;
}

export const api = {
  // Profile
  getProfile: () => request<any>('/profile'),
  updateProfile: (data: Record<string, any>) =>
    request<any>('/profile', { method: 'PATCH', body: JSON.stringify(data) }),

  // Dashboard & Analytics
  getDashboard: () => request<any>('/analytics/dashboard'),

  // Books
  listBooks: (q?: string) =>
    request<{ books: any[] }>(`/books${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  getBook: (bookId: string) => request<{ book: any; chapters: any[]; bookmarks: any[] }>(`/books/${bookId}`),
  getBookPage: (bookId: string, pageNumber: number) =>
    request<{ page_number: number; total_pages: number; text: string }>(`/books/${bookId}/pages/${pageNumber}`),
  uploadBook: (formData: FormData) =>
    request<any>('/books/upload', { method: 'POST', body: formData }),
  updateProgress: (bookId: string, current_page: number, duration_seconds: number, pages_read: number) =>
    request<any>(`/books/${bookId}/progress`, {
      method: 'POST',
      body: JSON.stringify({ current_page, duration_seconds, pages_read }),
    }),
  createBookmark: (bookId: string, payload: Record<string, any>) =>
    request<any>(`/books/${bookId}/bookmarks`, { method: 'POST', body: JSON.stringify(payload) }),
  deleteBookmark: (bookId: string, bookmarkId: string) =>
    request<any>(`/books/${bookId}/bookmarks/${bookmarkId}`, { method: 'DELETE' }),
  deleteBook: (bookId: string) => request<any>(`/books/${bookId}`, { method: 'DELETE' }),

  // RAG & Summaries
  chatWithBook: (payload: {
    book_id: string;
    question: string;
    conversation_id?: string | null;
    language?: string;
  }) => request<any>('/rag/chat', { method: 'POST', body: JSON.stringify(payload) }),
  listConversations: (bookId: string) => request<{ conversations: any[] }>(`/rag/conversations/${bookId}`),
  listMessages: (conversationId: string) => request<{ messages: any[] }>(`/rag/messages/${conversationId}`),
  getChapterSummary: (book_id: string, chapter_id: string, language?: string) =>
    request<any>('/rag/summary', { method: 'POST', body: JSON.stringify({ book_id, chapter_id, language }) }),

  // Quizzes
  generateQuiz: (payload: {
    book_id: string;
    chapter_id?: string;
    difficulty: 'easy' | 'medium' | 'hard';
    num_questions: number;
  }) => request<any>('/quizzes/generate', { method: 'POST', body: JSON.stringify(payload) }),
  submitQuiz: (quizId: string, answers: { question_id: string; user_answer: string }[]) =>
    request<any>(`/quizzes/${quizId}/submit`, { method: 'POST', body: JSON.stringify({ answers }) }),
  listBookQuizzes: (bookId: string) => request<{ quizzes: any[]; attempts: any[] }>(`/quizzes/book/${bookId}`),

  // Flashcards & SRS
  generateFlashcards: (payload: { book_id: string; chapter_id?: string; count: number }) =>
    request<any>('/flashcards/generate', { method: 'POST', body: JSON.stringify(payload) }),
  getDueFlashcards: () => request<any>('/flashcards/due'),
  getBookFlashcards: (bookId: string) => request<{ flashcards: any[] }>(`/flashcards/book/${bookId}`),
  reviewFlashcard: (flashcardId: string, rating: 'forgot' | 'hard' | 'good' | 'easy') =>
    request<any>(`/flashcards/${flashcardId}/review`, { method: 'POST', body: JSON.stringify({ rating }) }),

  // Teach Me Back
  evaluateTeachBack: (payload: {
    book_id: string;
    chapter_id?: string;
    concept_prompt: string;
    user_explanation: string;
    input_mode: 'text' | 'voice';
  }) => request<any>('/teach-back/evaluate', { method: 'POST', body: JSON.stringify(payload) }),
  getTeachBackHistory: (bookId: string) => request<{ attempts: any[] }>(`/teach-back/history/${bookId}`),

  // Sarvam Voice & Multilingual
  speechToText: (formData: FormData) =>
    request<{ transcript: string; language_code: string }>('/voice/stt', { method: 'POST', body: formData }),
  textToSpeech: (text: string, target_language_code = 'en-IN') =>
    request<{ audio_base64: string | null; format: string }>('/voice/tts', {
      method: 'POST',
      body: JSON.stringify({ text, target_language_code }),
    }),
  translateText: (text: string, source_language_code: string, target_language_code: string) =>
    request<{ translated_text: string }>('/voice/translate', {
      method: 'POST',
      body: JSON.stringify({ text, source_language_code, target_language_code }),
    }),
};
