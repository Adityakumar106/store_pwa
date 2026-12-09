export const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000';

export async function apiFetch(path, options = {}) {
  const res = await fetch(`${API_URL}${path}`, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}