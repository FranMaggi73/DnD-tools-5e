<script lang="ts">
  import { hpLevel } from '$lib/utils/health';
  interface Props {
    current: number;
    max: number;
  }

  let { current, max }: Props = $props();
</script>

<!-- Decorativa: la vida siempre va escrita al lado. -->
<div class="bar {hpLevel(current, max)}" aria-hidden="true">
  <span style:width={`${max ? Math.min(100, Math.max(0, (current / max) * 100)) : 0}%`}></span>
</div>

<style>
  .bar { height: 0.5rem; border-radius: 999px; background: rgba(44, 24, 16, 0.16); overflow: hidden; }
  span { display: block; height: 100%; border-radius: inherit; background: var(--life-high); transition: width 0.3s ease-out; }
  .half span { background: var(--life-half); }
  .low span { background: var(--life-low); }
  @media (prefers-reduced-motion: reduce) { span { transition: none; } }
</style>
