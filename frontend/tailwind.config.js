/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // CSS 变量映射 — 自动跟随亮/暗主题
        surface: {
          base: 'var(--bg)',
          elevated: 'var(--bg-elev)',
          soft: 'var(--bg-soft)',
        },
        content: {
          primary: 'var(--text)',
          muted: 'var(--muted)',
        },
        themed: {
          border: 'var(--border)',
          'border-strong': 'var(--border-strong)',
          primary: 'var(--primary)',
          danger: 'var(--danger)',
          success: 'var(--success)',
        },
        // 保留 slate 作为固定色（非主题感知）
        slate: {
          950: '#0b0f19',
          900: '#0f172a',
          850: '#111827',
          800: '#1e293b',
          750: '#243447',
          700: '#334155',
          600: '#475569',
          500: '#64748b',
          400: '#94a3b8',
          300: '#cbd5e1',
          200: '#e2e8f0',
          100: '#f1f5f9',
        },
      },
      fontFamily: {
        sans: ['Manrope', 'PingFang SC', 'Microsoft YaHei', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        themed: 'var(--shadow)',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-in': 'slideIn 0.25s ease-out',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(4px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideIn: {
          '0%': { opacity: '0', transform: 'translateX(-8px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
      },
    },
  },
  plugins: [],
}
