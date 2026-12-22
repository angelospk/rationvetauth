<script lang="ts">
	import { SlideToggle, getToastStore } from '@skeletonlabs/skeleton';
	import type { PageData } from './$types';
	import { enhance } from '$app/forms';

	let { data } = $props<{ data: PageData }>();
	let selected = $state(false);
	$effect(() => {
		selected = Boolean(data.settings?.test);
	});
	const toastStore = getToastStore();
</script>

<form
	method="POST"
	action="?/updateSettings"
	use:enhance={() => async ({ result }) => {
		if (result.type === 'success') {
			toastStore.trigger({ message: 'Οι ρυθμίσεις αποθηκεύτηκαν', background: 'bg-green-400', timeout: 3000 });
		} else {
			toastStore.trigger({ message: 'Η αποθήκευση απέτυχε', background: 'bg-red-400', timeout: 3000 });
		}
	}}
>
	<SlideToggle class="text-xl mx-auto" name="test" bind:checked={selected}>
		Διαδικασία Εξέτασης
	</SlideToggle>
	<button class="koumpi max-w-md mx-auto" type="submit">Αποθήκευση</button>
</form>
<form method="POST" action="?/logout">
	<button class="koumpi max-w-md mx-auto" type="submit">Αποσύνδεση Διαχειριστή</button>
</form>
