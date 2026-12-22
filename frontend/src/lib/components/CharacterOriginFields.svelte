<script lang="ts">
  import { untrack } from 'svelte';
  import type { CharacterForm } from '$lib/types';
  import { applyClass, normalizeBuild, type CharacterOption } from '$lib/rules/characterBuilder';
  import CatalogChoice from './CatalogChoice.svelte';
  import OptionReference from './OptionReference.svelte';
  interface Props {
    form: CharacterForm;
  }

  let { form = $bindable() }: Props = $props();
  $effect.pre(() => {
    if (!form.build) form.build = normalizeBuild();
    // Las fichas viejas guardan la clase solo como texto: se muestra en vez de dejar el campo vacío.
    const build = form.build;
    untrack(() => {
      if (!build.class.name && form.class) build.class.name = form.class;
    });
  });
  $effect(() => {
    if (form.build && !form.build.class.key && form.build.class.name.trim()) form.class = form.build.class.name;
  });
  function selectClass(option: CharacterOption) {
    applyClass(form, option);
  }
  function selectSpecies(option: CharacterOption) {
    if (!form.build) return;
    form.build.variant = { key: '', name: '' };
    const speed = option.features.find((f) => f.type === 'SPEED' || f.name === 'Speed')?.desc;
    const feet =
      Number(/(\d+)\s*(feet|ft)/i.exec(speed || '')?.[1]) ||
      Number(typeof option.mechanics?.speed === 'number' ? option.mechanics.speed : option.mechanics?.speed?.walk);
    if (feet > 0 && feet <= 120) form.speed = feet;
  }
</script>

{#if form.build}
  <div class="space-y-4">
    <div class="grid grid-cols-2 gap-3">
      <label class="field">Reglas<select class="select" bind:value={form.build.edition}><option value="2024">D&D 2024</option><option value="2014">D&D 2014</option><option value="all">Todas y A5E</option></select></label>
      <label class="field">Contenido<select class="select" aria-label="Origen del contenido" bind:value={form.build.scope}><option value="official">Oficial</option><option value="third-party">Terceros y A5E</option><option value="playtest">Material de pruebas</option><option value="homebrew">Homebrew</option><option value="all">Todo</option></select></label>
    </div>
    <p class="text-ink-soft">Estos dos filtran lo que se busca abajo. Cambiarlos no borra lo que ya elegiste.</p>
    <div class="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
      <div class="space-y-2">
        <CatalogChoice label="Clase" type="class" edition={form.build.edition} scope={form.build.scope} bind:value={form.build.class} onChoose={selectClass} />
        <p class="text-ink-soft">Al elegirla se completan el dado de golpe y las salvaciones.</p>
      </div>
      {#if form.build.class.key && form.build.edition === '2024' && form.level < 3}
        <div>
          <p class="font-medium">Subclase</p>
          <p class="text-ink-soft">En 2024 se elige al nivel 3.{form.build.subclass.name ? ` Tenés guardada ${form.build.subclass.name}.` : ''}</p>
        </div>
      {:else if form.build.class.key}
        <CatalogChoice label="Subclase" type="subclass" edition={form.build.edition} scope={form.build.scope} parentKey={form.build.class.key} bind:value={form.build.subclass} />
      {:else}
        <CatalogChoice label="Subclase" type="subclass" edition={form.build.edition} scope={form.build.scope} bind:value={form.build.subclass} />
      {/if}
      <CatalogChoice label="Especie o raza" type="species" edition={form.build.edition} scope={form.build.scope} bind:value={form.build.species} onChoose={selectSpecies} />
      <CatalogChoice label="Trasfondo" type="background" edition={form.build.edition} scope={form.build.scope} bind:value={form.build.background} />
      {#if form.build.species.key}<CatalogChoice label="Variante de la especie" type="subspecies" edition={form.build.edition} scope={form.build.scope} parentKey={form.build.species.key} bind:value={form.build.variant} />{/if}
      <label class="field gap-2">Linaje<input class="input" bind:value={form.build.lineage} maxlength="200" placeholder="Alto elfo, ascendencia dracónica roja…" /></label>
    </div>
    {#if form.build.class.key}<OptionReference optionKey={form.build.class.key} level={form.level} />{/if}
  </div>
{/if}
