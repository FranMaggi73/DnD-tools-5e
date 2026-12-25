<script lang="ts">
  import { m } from '$lib/i18n';
  import Dialog from './Dialog.svelte';
  import LibraryPanel from './LibraryPanel.svelte';
  interface Props {
    onClose?: () => void;
  }

  let { onClose }: Props = $props();
</script>

<Dialog title={m.library.overlayTitle} size="lg" tall layer={90} closeOnBackdrop {onClose}><LibraryPanel /></Dialog>
