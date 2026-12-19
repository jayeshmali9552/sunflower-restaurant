/**
 * Frontend API & Socket.IO base URL configuration.
 *
 * - When deployed as a single full-stack service (AI Studio, Render unified, or local dev),
 *   leave VITE_API_URL empty so requests go to same-origin `/api/*` and Socket.IO connects to window origin.
 * - When frontend is deployed separately on Vercel and backend on Render,
 *   set `VITE_API_URL=https://your-sunflower-backend.onrender.com` in Vercel Environment Variables.
 */
const rawApiUrl = (import.meta.env.VITE_API_URL as string | undefined) ?? '';

export const API_BASE_URL = rawApiUrl.trim().replace(/\/+$/, '');

export const SOCKET_URL = API_BASE_URL;

export function apiUrl(path: string): string {
  if (!path) return API_BASE_URL || '/';
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
}
