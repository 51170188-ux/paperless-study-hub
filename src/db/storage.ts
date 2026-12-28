export async function requestPersistentStorage(): Promise<boolean> {
  try {
    return (await globalThis.navigator?.storage?.persist?.()) ?? false
  } catch {
    // Private browsing and denied permission still allow best-effort storage.
    return false
  }
}
