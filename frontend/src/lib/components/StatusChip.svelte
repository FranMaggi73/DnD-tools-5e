<script lang="ts">
  import Icon, { type IconName } from './Icon.svelte';
  interface Props {
    label: string;
    icon?: IconName;
    title?: string;
    /** «severe» pide una acción o es grave; el resto informa. */
    tone?: 'plain' | 'severe';
  }

  let { label, icon, title, tone = 'plain' }: Props = $props();
</script>

<span class="chip {tone}" {title}>{#if icon}<Icon name={icon} />{/if}{label}</span>

<style>
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.1rem 0.55rem;
    border: 1px solid var(--rule);
    border-radius: 999px;
    background: var(--parchment-light);
    color: var(--ink);
    font-size: 0.875rem;
    line-height: 1.4;
  }
  .severe { border-color: var(--hurt); background: var(--hurt); color: #fff; }
</style>
