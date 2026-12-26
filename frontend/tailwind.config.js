/** @type {import('tailwindcss').Config} */
export default {
  // El mapa trae sus propios estilos. Sin esto, Tailwind tomaría palabras sueltas de su código por clases y todos bajarían de más.
  content: ['./src/**/*.{html,js,svelte,ts}', '!./src/lib/mesa/**'],
  theme: {
    extend: {
      fontFamily: {
        'medieval': ['"Cinzel"', 'serif'],
        'body': ['"Alegreya Sans"', 'sans-serif'],
      },
      // Alegreya Sans dibuja la minúscula más chica que otras: la escala arranca un punto arriba.
      fontSize: {
        xs: ['0.9375rem', '1.3rem'],
        sm: ['1rem', '1.4rem'],
        base: ['1.0625rem', '1.5rem'],
        lg: ['1.1875rem', '1.6rem'],
      },
      colors: {
        'ink': '#2c1810',
        'ink-soft': '#5b4431',
        'parchment': '#ecdcb6',
        'parchment-light': '#f8efd8',
        'hurt': '#96231d',
        'heal': '#2f6b2f',
        'hero': '#1f4e5f',
        'foe': '#6b2320',
      },
    },
  },
  plugins: [require('daisyui')],
  daisyui: {
    themes: [
      {
        dnd: {
          "primary": "#8B4513",           // Marrón cuero
          "secondary": "#DAA520",         // Dorado
          "accent": "#B8860B",            // Dorado oscuro
          "neutral": "#2C1810",           // Marrón muy oscuro
          "base-100": "#1a1410",          // Fondo oscuro pergamino
          "base-200": "#2d241c",          // Fondo medio
          "base-300": "#3d302a",          // Fondo claro
          "info": "#4682B4",              // Azul acero
          "success": "#228B22",           // Verde bosque
          "warning": "#FF8C00",           // Naranja oscuro
          "error": "#8B0000",             // Rojo oscuro
        },
      },
    ],
  },
}