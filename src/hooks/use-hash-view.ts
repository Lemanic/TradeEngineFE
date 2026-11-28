import { useSyncExternalStore } from 'react'

/**
 * Widoki aplikacji. Wybór siedzi w hashu (`#strategie`), nie w ścieżce:
 * backend nie ma SPA fallbacku, więc odświeżenie `/strategie` dałoby 404,
 * a hash nigdy nie trafia na serwer.
 */
export type AppView = 'portfel' | 'strategie'

export const APP_VIEWS: readonly AppView[] = ['portfel', 'strategie']

const DEFAULT_VIEW: AppView = 'portfel'

export function readHashView(hash: string): AppView {
  const value = hash.replace(/^#/, '')
  return APP_VIEWS.find((view) => view === value) ?? DEFAULT_VIEW
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

export function useHashView(): AppView {
  return useSyncExternalStore(
    subscribe,
    () => readHashView(window.location.hash),
    () => DEFAULT_VIEW,
  )
}
