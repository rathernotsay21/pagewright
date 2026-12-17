import { isTauri } from '@tauri-apps/api/core';
import { createMemoryPlatform, memoryOptionsFromLocation } from './memory';
import { createTauriPlatform } from './tauri';
import type { Platform } from './types';

export async function createPlatform(): Promise<Platform> {
  if (isTauri()) return createTauriPlatform();
  return createMemoryPlatform(memoryOptionsFromLocation(location.search, navigator.userAgent));
}
