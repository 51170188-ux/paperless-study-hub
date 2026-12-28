import { useSyncExternalStore } from 'react'
import { readSettings, saveSettings } from '../db/settings'
import type { Locale } from '../types'
import { messages, type MessageKey } from './messages'
import { labels } from './labels'

let language = readSettings().language
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function setLanguage(next: Locale) {
  language = next
  for (const listener of listeners) listener()
  return saveSettings({ language })
}

export function useI18n() {
  const locale = useSyncExternalStore(subscribe, () => language)
  return {
    locale,
    setLanguage,
    t: (key: MessageKey) => messages[locale][key],
    l: (key: keyof typeof labels, ...values: (number | string | undefined)[]): string =>
      labels[key][locale === 'zh-CN' ? 0 : 1].replace(/\{(\d+)\}/g, (_, index) =>
        String(values[Number(index)] ?? ''),
      ),
  }
}
