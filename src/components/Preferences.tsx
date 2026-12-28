import { Languages, Moon, Sun, Search } from 'lucide-react'
import { useHub } from '../hooks/useHub'

export function Preferences() {
  const { theme, toggleTheme, toggleLanguage, t, l, commands } = useHub()
  const next = theme === 'paper' ? 'dark' : 'paper'
  return (
    <header className="row preferences">
      <button
        className="commandTrigger"
        title={l('quickCommands')}
        aria-label={l('quickCommands')}
        onClick={commands}
      >
        <Search />
        <span>Ctrl / ⌘ K</span>
      </button>
      <button aria-label={t('switchLanguage')} title={t('switchLanguage')} onClick={toggleLanguage}>
        <Languages aria-hidden />
        {l('languageAbbr2')}
      </button>
      <button aria-label={t(next)} title={t(next)} onClick={toggleTheme}>
        {theme === 'paper' ? <Moon aria-hidden /> : <Sun aria-hidden />}
      </button>
    </header>
  )
}
