<script lang="ts">
	let { children } = $props();
</script>
<div class="flex flex-col justify-center place-center gap-3 mx-auto">
	{@render children()}
</div>
