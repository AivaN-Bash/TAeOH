import { SEED_MERCH, SEED_SONGS } from '@/data/seed'
import type {
  AuthResponse,
  CreateMerchPayload,
  CreateSongPayload,
  MerchItem,
  Song,
} from '@/types'

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
const TOKEN_KEY = 'taeoh_admin_jwt'

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setStoredToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token)
  } else {
    localStorage.removeItem(TOKEN_KEY)
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredToken()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init?.headers as Record<string, string>),
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  })

  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText)
    if (res.status === 401 || res.status === 403) {
      setStoredToken(null)
      throw new Error(`HTTP ${res.status}: Session expired — please Sign Out and Sign In again.`)
    }
    throw new Error(`HTTP ${res.status}${text ? `: ${text.slice(0, 140)}` : ''}`)
  }

  if (res.status === 204) {
    return undefined as T
  }

  return res.json() as Promise<T>
}

export async function fetchSongs(): Promise<{ songs: Song[]; source: 'api' | 'local' }> {
  try {
    const songs = await apiFetch<Song[]>('/api/songs')
    return { songs, source: 'api' }
  } catch {
    return { songs: SEED_SONGS, source: 'local' }
  }
}

export async function fetchMerch(): Promise<{ merch: MerchItem[]; source: 'api' | 'local' }> {
  try {
    const merch = await apiFetch<MerchItem[]>('/api/merch')
    return { merch, source: 'api' }
  } catch {
    return { merch: SEED_MERCH, source: 'local' }
  }
}

export async function loginAdmin(username: string, password: string): Promise<AuthResponse> {
  const data = await apiFetch<AuthResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })
  setStoredToken(data.token)
  return data
}

export async function createSong(payload: CreateSongPayload): Promise<Song> {
  return apiFetch<Song>('/api/admin/songs', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateSong(id: number, payload: CreateSongPayload): Promise<Song> {
  return apiFetch<Song>(`/api/admin/songs/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export async function deleteSong(id: number): Promise<void> {
  return apiFetch<void>(`/api/admin/songs/${id}`, {
    method: 'DELETE',
  })
}

export async function toggleSongFeatured(id: number, featured: boolean): Promise<Song> {
  return apiFetch<Song>(`/api/admin/songs/${id}/featured`, {
    method: 'PATCH',
    body: JSON.stringify({ featured }),
  })
}

export async function updateSongOrder(id: number, displayOrder: number): Promise<Song> {
  return apiFetch<Song>(`/api/admin/songs/${id}/order`, {
    method: 'PATCH',
    body: JSON.stringify({ displayOrder }),
  })
}

export async function createMerch(payload: CreateMerchPayload): Promise<MerchItem> {
  return apiFetch<MerchItem>('/api/admin/merch', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateMerch(id: number, payload: CreateMerchPayload): Promise<MerchItem> {
  return apiFetch<MerchItem>(`/api/admin/merch/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export async function toggleMerchFeatured(id: number, featured: boolean): Promise<MerchItem> {
  return apiFetch<MerchItem>(`/api/admin/merch/${id}/featured`, {
    method: 'PATCH',
    body: JSON.stringify({ featured }),
  })
}

export async function updateMerchOrder(id: number, displayOrder: number): Promise<MerchItem> {
  return apiFetch<MerchItem>(`/api/admin/merch/${id}/order`, {
    method: 'PATCH',
    body: JSON.stringify({ displayOrder }),
  })
}

export async function deleteMerch(id: number): Promise<void> {
  return apiFetch<void>(`/api/admin/merch/${id}`, {
    method: 'DELETE',
  })
}

export async function fetchSiteCopy(): Promise<Record<string, string>> {
  try {
    return await apiFetch<Record<string, string>>('/api/site-copy')
  } catch {
    return {}
  }
}

export async function saveSiteCopy(updates: Record<string, string>): Promise<Record<string, string>> {
  return apiFetch<Record<string, string>>('/api/admin/site-copy', {
    method: 'PUT',
    body: JSON.stringify(updates),
  })
}
