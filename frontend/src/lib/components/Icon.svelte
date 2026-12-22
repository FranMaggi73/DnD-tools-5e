<script lang="ts" module>
  // Juego propio de íconos de línea: un solo trazo, en el color del texto que acompañan.
  export const ICONS = {
    home: 'M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-6h4v6',
    swords: 'M4 4l11 11M20 4L9 15M4 4h3M4 4v3M20 4h-3M20 4v3M12.5 17.5l5-5M11.5 17.5l-5-5M15.5 15.5L20 20M8.5 15.5L4 20',
    hero: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 20.5c.6-3.8 3.6-6 7.5-6s6.9 2.2 7.5 6',
    book: 'M5 19.5v-15A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3M9 7.5h6',
    quill: 'M20 4C13 4 8 8 7 15c7-1 12-5 13-11zM4 20l3-5M7 15l6-6',
    plus: 'M12 5v14M5 12h14',
    flag: 'M6 21V4M6 5c4-2 8 2 12 0v8c-4 2-8-2-12 0',
    dots: 'M12 5h.01M12 12h.01M12 19h.01',
    restart: 'M4 12a8 8 0 1 0 2.5-5.8M4 4v4.5h4.5',
    sheet: 'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 8h6M9 12h6M9 16h4',
    heart: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z',
    spark: 'M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z',
    eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    hidden: 'M4 4l16 16M9.5 5.9a9 9 0 0 1 2.5-.4c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3 3.7M6.2 8A16 16 0 0 0 2.5 12S6 18.5 12 18.5c1.5 0 2.8-.4 4-1M10 10a3 3 0 0 0 4 4',
    trash: 'M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5',
    d20: 'M12 2.5l8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5zM12 7.5L17 16H7zM12 2.5v5M20.2 7.25L12 7.5 3.8 7.25M20.2 7.25L17 16l3.2.750M3.8 7.25L7 16l-3.2.750M7 16l5 5.5 5-5.5',
    hourglass: 'M7 3h10M7 21h10M8 3c0 5 8 6 8 9s-8 4-8 9M16 3c0 5-8 6-8 9s8 4 8 9',
    skull: 'M12 3a8 8 0 0 0-8 8c0 2.8 1.3 4.7 3 6v3h10v-3c1.7-1.3 3-3.2 3-6a8 8 0 0 0-8-8zM9 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM15 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM10.5 20v-2M13.5 20v-2',
    focus: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21',
    close: 'M6 6l12 12M18 6L6 18'
  } as const;
  export type IconName = keyof typeof ICONS;
</script>

<script lang="ts">
  interface Props {
    name: IconName;
    class?: string;
  }

  let { name, class: className = '' }: Props = $props();
</script>

<!-- Siempre decorativo: el nombre accesible lo da el texto o el `aria-label` del control. -->
<svg
  class="icon {className}"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width={name === 'dots' ? 3 : 1.7}
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  <path d={ICONS[name]} />
</svg>

<style>
  .icon { width: 1.25em; height: 1.25em; flex-shrink: 0; }
</style>
