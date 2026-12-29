import { useState } from 'react'

type Theme = 'light' | 'dark'

export default function ThemeToggle() {
  // index.html has already set data-theme, so read it instead of recomputing.
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
  )
  const next: Theme = theme === 'dark' ? 'light' : 'dark'

  function toggle() {
    document.documentElement.dataset.theme = next
    setTheme(next)
    try {
      localStorage.setItem('theme', next)
    } catch {
      // Storage can be blocked; the theme still applies for this visit.
    }
  }

  return (
    <button type="button" className="theme-toggle" onClick={toggle}>
      {next === 'dark' ? 'Dark' : 'Light'} theme
    </button>
  )
}
