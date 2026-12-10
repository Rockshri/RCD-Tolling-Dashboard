/** @type {import('tailwindcss').Config} */
// CR-UI Phase C: full palette swap per UI_Enhancement.md §2.
//   Brand: Deep Burgundy / Crimson — used by the page-header gradient only.
//   Primary: Navy (ink + table header) / Royal Blue (accent) / Teal (optional).
//   Status semantics: good/warn/bad/info map to the WCAG-safe values in §2.
//   Zones: zone-north / zone-south / zone-seemanchal for the circle chart.
// Semantic tokens below use `rgb(var(--tok) / <alpha-value>)` so Tailwind's
// opacity modifiers still work and `.dark` in index.css flips every usage
// without needing scattered `dark:` variants.
const rgbVar = (name) => `rgb(var(${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        accent:   rgbVar('--c-accent'),
        page:     rgbVar('--c-page'),
        card:     rgbVar('--c-card'),
        surface:  rgbVar('--c-surface'),
        bord:     rgbVar('--c-bord'),
        ink:      rgbVar('--c-ink'),
        good:     rgbVar('--c-good'),
        warn:     rgbVar('--c-warn'),
        bad:      rgbVar('--c-bad'),
        info:     rgbVar('--c-info'),
        grey:     rgbVar('--c-grey'),
        darkgrey: rgbVar('--c-darkgrey'),
        header:   '#8F1238',          // Deep Burgundy (gradient endpoint — static)
        // Brand accents (burgundy gradient endpoints)
        'brand-burgundy': '#8F1238',
        'brand-crimson':  '#B51F45',
        teal: '#0F8B8D',
        // Zone colours used by the Plazas-by-Circle chart
        'zone-north':      '#2563EB',
        'zone-south':      '#15803D',
        'zone-seemanchal': '#D97706',
      },
      fontFamily: {
        body: ['Barlow', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        heading: ['"Barlow Semi Condensed"', 'Barlow', 'ui-sans-serif', 'sans-serif'],
      },
      fontSize: {
        kpi: ['38px', { lineHeight: '1.05', fontWeight: '700' }],
        count: ['18px', { lineHeight: '1.1', fontWeight: '700' }],
      },
    },
  },
  plugins: [],
};
