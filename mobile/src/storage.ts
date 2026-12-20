import AsyncStorage from '@react-native-async-storage/async-storage'
import { Platform } from 'react-native'
import type { Job, Remnant } from './types'

const KEYS = {
  serverUrl: '@onemore/server_url',
  jobsCache: '@onemore/jobs_cache',
  remnantsCache: '@onemore/remnants_cache',
} as const

export function defaultServerUrl(): string {
  return Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://127.0.0.1:8000'
}

export function normalizeServerUrl(url: string): string {
  return url.trim().replace(/\/+$/, '')
}

export async function loadServerUrl(): Promise<string> {
  try {
    const saved = await AsyncStorage.getItem(KEYS.serverUrl)
    return saved ? normalizeServerUrl(saved) : defaultServerUrl()
  } catch {
    return defaultServerUrl()
  }
}

export async function saveServerUrl(url: string): Promise<string> {
  const normalized = normalizeServerUrl(url)
  await AsyncStorage.setItem(KEYS.serverUrl, normalized)
  return normalized
}

export async function loadCachedJobs(): Promise<Job[]> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.jobsCache)
    return raw ? (JSON.parse(raw) as Job[]) : []
  } catch {
    return []
  }
}

export async function saveCachedJobs(jobs: Job[]): Promise<void> {
  try {
    await AsyncStorage.setItem(KEYS.jobsCache, JSON.stringify(jobs))
  } catch {
    /* ignore cache write failure */
  }
}

export async function loadCachedRemnants(): Promise<Remnant[]> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.remnantsCache)
    return raw ? (JSON.parse(raw) as Remnant[]) : []
  } catch {
    return []
  }
}

export async function saveCachedRemnants(remnants: Remnant[]): Promise<void> {
  try {
    await AsyncStorage.setItem(KEYS.remnantsCache, JSON.stringify(remnants))
  } catch {
    /* ignore cache write failure */
  }
}

export async function clearAllCache(): Promise<void> {
  await AsyncStorage.multiRemove([KEYS.jobsCache, KEYS.remnantsCache])
}
