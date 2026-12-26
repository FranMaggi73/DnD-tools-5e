<script lang="ts">
  import { m } from '$lib/i18n';
  import type { Snippet } from 'svelte';
  import { hpLevel } from '$lib/utils/health';
  import Icon from './Icon.svelte';
  interface Props {
    id: string;
    name: string;
    hero: boolean;
    current?: boolean;
    mine?: boolean;
    /** Quién la invocó. */
    ally?: string;
    initiative: number;
    /** Sin valor, el DM reservó las estadísticas. */
    armorClass?: number | null;
    currentHp?: number | null;
    maxHp?: number | null;
    temporaryHp?: number;
    /** Lo que se nota a simple vista cuando no se muestran los números. */
    status?: string;
    down?: boolean;
    dead?: boolean;
    hidden?: boolean;
    onOpen?: () => void;
    /** Al tocar la vida; en el celular muestra u oculta `actions`. */
    onLife?: () => void;
    lifeOpen?: boolean;
    /** Reemplaza la línea de iniciativa y CA mientras se edita. */
    meta?: Snippet;
    chips?: Snippet;
    actions?: Snippet;
    menu?: Snippet;
    extra?: Snippet;
    /** En una columna angosta se ve como en el celular, aunque la pantalla sea ancha. */
    narrow?: boolean;
  }

  let { id, name, hero, current = false, mine = false, ally = '', initiative, armorClass = null, currentHp = null, maxHp = null, temporaryHp = 0, status = '', down = false, dead = false, hidden = false, onOpen, onLife, lifeOpen = false, meta, chips, actions, menu, extra, narrow = false }: Props = $props();

  // «Goblin 3» muestra su número: es lo que distingue a las criaturas iguales.
  let seal = $derived(name.match(/\s(\d{1,3})$/)?.[1] || [...name.trim()][0]?.toUpperCase() || '?');
  let hasLife = $derived(currentHp !== null && maxHp !== null);
  let lifeText = $derived(temporaryHp ? m.combat.hpOfTemporary(currentHp ?? 0, maxHp ?? 0, temporaryHp) : m.combat.hpOf(currentHp ?? 0, maxHp ?? 0));
</script>

<li id={`combatant-${id}`} class="fighter" class:wide={!narrow} class:current class:down aria-current={current ? 'true' : undefined}>
  <span class="seal" class:hero class:hidden aria-hidden="true">{#if dead}<Icon name="skull" />{:else}{seal}{/if}</span>

  <div class="who">
    <h3 class="name">
      {#if onOpen}<button type="button" title={m.combat.row.openSheet} onclick={onOpen}>{name}</button>{:else}{name}{/if}
      {#if mine}<span class="mine">{m.combat.row.you}</span>{/if}
    </h3>
    {#if meta}{@render meta()}{:else}
      <p class="meta"><span>{m.combat.initiative} <b>{initiative}</b></span>{#if armorClass !== null}<span>{m.combat.ac} <b>{armorClass}</b></span>{/if}{#if ally}<span class="ally">{m.combat.row.summonOf(ally)}</span>{/if}</p>
    {/if}
  </div>

  {#if hasLife}
    <svelte:element
      this={onLife ? 'button' : 'p'}
      class="hp"
      {...onLife ? { type: 'button', onclick: onLife, 'aria-expanded': lifeOpen, 'aria-label': m.combat.row.changeHp(lifeText, name) } : {}}
>{#if !onLife}<span class="sr-only">{lifeText}</span>{/if}<span aria-hidden="true"><strong>{currentHp}</strong>/{maxHp}{#if temporaryHp}<span class="temp">+{temporaryHp}</span>{/if}</span></svelte:element>
    <div class="bar {hpLevel(currentHp!, maxHp!)}" aria-hidden="true">
      <span style:width={`${maxHp ? Math.min(100, Math.max(0, (currentHp! / maxHp) * 100)) : 0}%`}></span>
    </div>
  {:else}<p class="hp reserved">{status || m.combat.row.reserved}</p>{/if}

  {#if actions}<div class="actions" class:open={lifeOpen}>{@render actions()}</div>{/if}
  {#if menu}<div class="menu-slot">{@render menu()}</div>{/if}
  {#if chips}<div class="chips" aria-live="polite">{@render chips()}</div>{/if}
  {#if extra}<div class="extra">{@render extra()}</div>{/if}
</li>

<style>
  .fighter {
    position: relative;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto auto;
    grid-template-areas:
      'seal who hp menu'
      'bar bar bar bar'
      'chips chips chips chips'
      'actions actions actions actions'
      'extra extra extra extra';
    align-items: center;
    column-gap: 0.625rem;
    padding: 0.875rem;
    /* Deja lugar para el encabezado y la barra de turno al desplazarse hasta la fila. */
    scroll-margin-top: 11rem;
  }
  .fighter:not(:has(.menu-slot)) {
    grid-template-columns: auto minmax(0, 1fr) auto;
    grid-template-areas: 'seal who hp' 'bar bar bar' 'chips chips chips' 'extra extra extra';
  }
  .fighter + :global(.fighter) { border-top: 1px solid var(--rule); }
  .current { background: var(--parchment-light); border-radius: 0.625rem; box-shadow: 0 0 0 3px var(--gold); }
  .current + :global(.fighter) { border-top-color: transparent; }

  .seal {
    grid-area: seal;
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    border-radius: 50%;
    background: var(--foe);
    color: #fff;
    font-size: 1.25rem;
    font-weight: 700;
    box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.28);
  }
  .seal.hero { background: var(--hero); }
  .seal.hidden { background: transparent; color: var(--foe); box-shadow: none; border: 2px dashed currentColor; }

  .who { grid-area: who; min-width: 0; }
  .name { display: flex; flex-wrap: wrap; align-items: center; column-gap: 0.5rem; font-family: inherit; font-size: 1.25rem; font-weight: 700; line-height: 1.2; overflow-wrap: anywhere; }
  /* El margen negativo agranda la zona para tocar sin correr lo de alrededor. */
  .name button { min-width: 2.75rem; margin-block: -0.5rem; padding-block: 0.5rem; text-align: left; text-decoration: underline transparent; text-underline-offset: 0.2em; transition: text-decoration-color 0.15s; }
  .name button:hover { text-decoration-color: currentColor; }
  .name button:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; border-radius: 0.25rem; }
  .mine { padding: 0.05rem 0.5rem; border-radius: 999px; background: var(--hero); color: #fff; font-size: 0.875rem; }
  .meta { display: flex; flex-wrap: wrap; column-gap: 0.75rem; color: var(--ink-soft); font-size: 1rem; }
  .meta span { white-space: nowrap; }
  .meta .ally { white-space: normal; overflow-wrap: anywhere; }
  .meta b { color: var(--ink); }

  .hp { grid-area: hp; color: var(--ink-soft); font-size: 1.0625rem; white-space: nowrap; text-align: right; }
  /* El borde avisa que se puede tocar. */
  button.hp { padding: 0.375rem 0.625rem; border: 1px solid var(--rule-strong); border-radius: 0.5rem; background: var(--parchment-light); }
  button.hp:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
  .hp strong { color: var(--ink); font-size: 1.75rem; line-height: 1; }
  .hp.reserved { font-size: 1.0625rem; }
  .temp { display: block; margin-top: 0.125rem; color: var(--hero); font-size: 0.9375rem; font-weight: 700; line-height: 1; }
  .bar { grid-area: bar; height: 0.5rem; margin-top: 0.625rem; border-radius: 999px; background: rgba(44, 24, 16, 0.16); overflow: hidden; }
  .bar span { display: block; height: 100%; border-radius: inherit; background: var(--life-high); transition: width 0.3s ease-out; }
  .bar.half span { background: var(--life-half); }
  .bar.low span { background: var(--life-low); }

  .menu-slot { grid-area: menu; margin-right: -0.375rem; }
  .actions { grid-area: actions; display: none; margin-top: 0.625rem; }
  .actions.open { display: block; }
  .chips { grid-area: chips; display: flex; flex-wrap: wrap; gap: 0.375rem; margin-top: 0.625rem; }
  .chips:empty { display: none; }
  .extra { grid-area: extra; margin-top: 0.75rem; }

  .down .seal { filter: grayscale(0.8); opacity: 0.65; }
  .down .name { color: var(--ink-soft); }

  /* En escritorio la vida y las acciones quedan alineadas en columnas, para recorrerlas de un vistazo. */
  @media (min-width: 768px) {
    .wide, .wide:not(:has(.menu-slot)) {
      grid-template-columns: auto minmax(0, 1fr) 6.5rem minmax(7rem, 11rem);
      grid-template-areas: 'seal who hp bar' 'seal chips chips chips' '. extra extra extra';
      column-gap: 1rem;
      padding: 0.75rem 1rem;
    }
    /* En tablet la barra va debajo de la vida, para no apretar los nombres. */
    .wide:has(.menu-slot) {
      grid-template-columns: auto minmax(0, 1fr) 7rem 15.5rem 2.75rem;
      grid-template-areas: 'seal who hp actions menu' 'seal chips bar actions menu' '. extra extra extra extra';
    }
    .wide:has(.menu-slot) .bar { align-self: start; margin-top: 0.25rem; }
    .wide .bar, .wide .actions { margin-top: 0; }
    .wide .actions { display: block; }
    .wide.current .name { font-size: 1.5rem; }
    .wide .temp { display: inline; margin-left: 0.25rem; font-size: inherit; }
    .wide button.hp { padding: 0; border: 0; background: none; }
    .wide .chips { margin-top: 0.375rem; }
    .wide .hp.reserved { grid-column: hp-start / bar-end; }
  }
  @media (min-width: 1024px) {
    .wide:has(.menu-slot) {
      grid-template-columns: auto minmax(0, 1fr) 6.5rem minmax(6rem, 9rem) 15.5rem 2.75rem;
      grid-template-areas: 'seal who hp bar actions menu' 'seal chips chips chips chips chips' '. extra extra extra extra extra';
    }
    .wide:has(.menu-slot) .bar { align-self: center; margin-top: 0; }
  }
  /* Con más ancho, los estados pasan al medio y cada combatiente ocupa un solo renglón. */
  @media (min-width: 1152px) {
    .wide:not(:has(.menu-slot)) { grid-template-columns: auto minmax(0, 15rem) minmax(0, 1fr) 6.5rem 11rem; grid-template-areas: 'seal who chips hp bar' '. extra extra extra extra'; }
    .wide:has(.menu-slot) { grid-template-columns: auto minmax(0, 15rem) minmax(0, 1fr) 6.5rem 7rem 14.5rem 2.75rem; grid-template-areas: 'seal who chips hp bar actions menu' '. extra extra extra extra extra extra'; }
    .wide .chips { margin-top: 0; }
  }
  /* En los celulares más angostos, la iniciativa y la CA entran al lado de una vida de tres cifras. */
  @media (max-width: 359px) {
    .fighter { column-gap: 0.5rem; }
    .seal { width: 2.25rem; height: 2.25rem; }
    .meta span { white-space: normal; }
  }
  @media (prefers-reduced-motion: reduce) { .bar span, .name button { transition: none; } }
</style>
