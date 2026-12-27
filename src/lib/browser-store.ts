type Listener = () => void;

const listeners = new Map<string, Set<Listener>>();

export function subscribeStorageKey(key: string, onStoreChange: Listener) {
  let set = listeners.get(key);
  if (!set) {
    set = new Set();
    listeners.set(key, set);
  }
  set.add(onStoreChange);

  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) onStoreChange();
  };
  window.addEventListener("storage", onStorage);

  return () => {
    set.delete(onStoreChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function notifyStorageKey(key: string) {
  listeners.get(key)?.forEach((listener) => listener());
}

export function subscribeNoop() {
  return () => {};
}
