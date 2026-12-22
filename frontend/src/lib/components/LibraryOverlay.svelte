<script lang="ts">
  import Dialog from './Dialog.svelte';
  import LibraryPanel from './LibraryPanel.svelte';
  interface Props {
    onClose?: () => void;
  }

  let { onClose }: Props = $props();
</script>

<Dialog title="Biblioteca de consulta" size="lg" tall layer={90} closeOnBackdrop {onClose}><LibraryPanel /></Dialog>
