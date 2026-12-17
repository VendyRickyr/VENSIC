import AsyncStorage from '@react-native-async-storage/async-storage';

/** Keys that hold disposable data. User library keys are intentionally excluded. */
const CACHE_PREFIXES = ['vensic.trackcache', 'vensic.artcache'];

export async function clearImageCache(): Promise<number> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const targets = keys.filter((k) => CACHE_PREFIXES.some((p) => k.startsWith(p)));
    if (targets.length) await AsyncStorage.multiRemove(targets);
    return targets.length;
  } catch {
    return 0;
  }
}

export async function clearAllCaches(): Promise<number> {
  return clearImageCache();
}
