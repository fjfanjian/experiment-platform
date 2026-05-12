import { createContext, useEffect, useMemo, useState, type ReactNode } from 'react'

type Theme = 'light' | 'dark'
type ThemePreference = Theme | 'system'

interface ThemeContextValue {
    theme: Theme
    preference: ThemePreference
    setPreference: (next: ThemePreference) => void
    toggleTheme: () => void
}

const STORAGE_KEY = 'exp-platform-theme'

export const ThemeContext = createContext<ThemeContextValue | null>(null)

function resolveTheme(pref: ThemePreference): Theme {
    if (pref !== 'system') return pref
    if (typeof window === 'undefined') return 'dark'
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function ThemeProvider({ children }: { children: ReactNode }) {
    const [preference, setPreferenceState] = useState<ThemePreference>(() => {
        if (typeof window === 'undefined') return 'system'
        const stored = window.localStorage.getItem(STORAGE_KEY) as ThemePreference | null
        if (stored === 'light' || stored === 'dark' || stored === 'system') return stored
        return 'system'
    })
    const [theme, setTheme] = useState<Theme>(() => resolveTheme(preference))

    useEffect(() => {
        const nextTheme = resolveTheme(preference)
        setTheme(nextTheme)
        document.documentElement.setAttribute('data-theme', nextTheme)
        document.documentElement.style.colorScheme = nextTheme
        // 同时为 Tailwind darkMode: 'class' 添加/移除 dark class
        if (nextTheme === 'dark') {
            document.documentElement.classList.add('dark')
        } else {
            document.documentElement.classList.remove('dark')
        }
        window.localStorage.setItem(STORAGE_KEY, preference)
    }, [preference])

    useEffect(() => {
        const media = window.matchMedia('(prefers-color-scheme: dark)')
        const onChange = () => {
            if (preference === 'system') {
                const nextTheme = media.matches ? 'dark' : 'light'
                setTheme(nextTheme)
                document.documentElement.setAttribute('data-theme', nextTheme)
                document.documentElement.style.colorScheme = nextTheme
                if (nextTheme === 'dark') {
                    document.documentElement.classList.add('dark')
                } else {
                    document.documentElement.classList.remove('dark')
                }
            }
        }

        media.addEventListener('change', onChange)
        return () => media.removeEventListener('change', onChange)
    }, [preference])

    const value = useMemo<ThemeContextValue>(
        () => ({
            theme,
            preference,
            setPreference: setPreferenceState,
            toggleTheme: () => {
                setPreferenceState((prev) => {
                    const current = prev === 'system' ? resolveTheme('system') : prev
                    return current === 'dark' ? 'light' : 'dark'
                })
            },
        }),
        [theme, preference]
    )

    return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
