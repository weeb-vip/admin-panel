/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  // As on weeb-frontend: the `dark` class is always on <html> and there is no
  // light theme, so never reach for `dark:` variants.
  darkMode: 'class',
  theme: {
    extend: {
      // weeb-frontend's tailwind.config.js, unchanged. The values live in
      // src/styles/design-tokens.css.
      colors: {
        weeb: {
          bg: 'var(--weeb-bg)',
          'bg-elevated': 'var(--weeb-bg-elevated)',
          surface: 'var(--weeb-surface)',
          'surface-hover': 'var(--weeb-surface-hover)',
          fg: 'var(--weeb-fg)',
          'fg-secondary': 'var(--weeb-fg-secondary)',
          'fg-muted': 'var(--weeb-fg-muted)',
          border: 'var(--weeb-border)',
          accent: 'var(--weeb-accent)',
          'accent-hover': 'var(--weeb-accent-hover)',
          'accent-text': 'var(--weeb-accent-text)',
          violet: 'var(--weeb-violet)',
          green: 'var(--weeb-green)',
          amber: 'var(--weeb-amber)',
          red: 'var(--weeb-red)',
        },
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'ui-monospace', 'Menlo', 'monospace'],
      },
      aspectRatio: {
        '2/3': '2 / 3',
      },
      // Admin-only conveniences over the same tokens, so call sites don't
      // spell out var() in arbitrary values.
      borderRadius: {
        'weeb-sm': 'var(--weeb-radius-sm)',
        weeb: 'var(--weeb-radius)',
        'weeb-lg': 'var(--weeb-radius-lg)',
      },
      boxShadow: {
        'weeb-card': 'var(--weeb-shadow-card)',
        'weeb-poster': 'var(--weeb-shadow-poster)',
        'weeb-dropdown': 'var(--weeb-shadow-dropdown)',
      },
    },
  },
  plugins: [],
}
