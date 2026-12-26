/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/**/*.{html,ts,scss}',
  ],
  theme: {
    extend: {
      fontFamily: {
        // Default UI font: HUD counters, menus, buttons, tool labels, item & trade details
        ui: ['"Noto Sans Thai"', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
        // Strict character speech & NPC dialogue font (Grandpa, Creditor, Villagers)
        dialogue: ['"Mali"', '"Noto Sans Thai"', 'cursive', 'sans-serif'],
        // Override Tailwind default sans so font-ui is applied universally
        sans: ['"Noto Sans Thai"', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        wood: {
          dark: '#4a2d18',
          mid: '#6b4226',
          light: '#8d5b36',
          rim: '#b98552',
          gold: '#f5c969',
        },
        parchment: {
          DEFAULT: '#fbf4e4',
          deep: '#efe2c4',
        },
        ink: {
          DEFAULT: '#382213',
          muted: '#72543d',
        },
      },
    },
  },
  plugins: [],
};
