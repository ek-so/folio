import { useEffect } from 'react'

// Contents read from GitHub by blob sha ({ sha: content }, null for one that couldn't be fetched: offline, a dropped
// connection), kept with `setTexts`: the null ones are dropped on coming online or returning to the app, so whoever reads
// them asks again
export function useRetry(setTexts) {
  useEffect(() => {
    const retry = () => {
      if (document.visibilityState === 'hidden') return
      setTexts(c => Object.values(c).includes(null) ? Object.fromEntries(Object.entries(c).filter(([, t]) => t !== null)) : c)
    }
    window.addEventListener('online', retry)
    document.addEventListener('visibilitychange', retry)
    return () => {
      window.removeEventListener('online', retry)
      document.removeEventListener('visibilitychange', retry)
    }
  }, [])
}
