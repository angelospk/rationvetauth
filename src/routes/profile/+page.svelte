<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { authState } from '#lib/pocketbase.svelte.ts';
	import { getToastStore } from '@skeletonlabs/skeleton';

	let initialized = false;
	let formd = $state({
		name: authState.user?.name ?? '',
		phone: authState.user?.phone ?? '',
		postalCode: authState.user?.postalCode ?? ''
	});

	// Sync formd once when user state loads
	$effect(() => {
		if (authState.user && !initialized) {
			formd.name = authState.user.name ?? '';
			formd.phone = authState.user.phone ?? '';
			formd.postalCode = authState.user.postalCode ?? '';
			initialized = true;
		}
	});

	let toast = getToastStore();
	let postalError = $state('');
</script>

<p class="text-3xl lg:text-5xl heading mb-6">Το προφίλ μου</p>
<div class="flex justify-center">
	{#if !authState.user?.Student}
		<form
			method="POST"
			action="?/profile"
			use:enhance={() => {
				return async ({ result }) => {
					if (result.type === 'success') {
						await invalidateAll();
						toast.trigger({
							message: 'Οι αλλαγές αποθηκεύτηκαν επιτυχώς!',
							timeout: 3000,
							background: 'bg-green-400'
						});
					} else {
						const msg =
							result.type === 'failure' && typeof result.data?.message === 'string'
								? result.data.message
								: 'Η αποθήκευση απέτυχε!';
						toast.trigger({
							message: msg,
							timeout: 3000,
							background: 'bg-red-400'
						});
					}
				};
			}}
			class="card p-4 bg-transparent hover:bg-gradient-to-br from-transparent to-lime-100 outline-dashed outline-blue-400"
		>
			<h1 class="my-2 font-bold mb-4">Επεξεργασία Χρήστη</h1>
			<label for="name">Όνομα:</label>
			<input type="text" id="name" name="name" bind:value={formd.name} />
			<label for="phone">Τηλέφωνο:</label>
			<input type="tel" id="phone" name="phone" bind:value={formd.phone} />

			<label for="postalCode">Ταχ. Κώδικας:</label>
			<input
				type="text"
				inputmode="numeric"
				maxlength="5"
				aria-describedby="postal-help"
				oninput={() => {
					formd.postalCode = formd.postalCode.replace(/\D/g, '').slice(0, 5);
					postalError =
						formd.postalCode && formd.postalCode.length !== 5
							? 'Ο ταχυδρομικός κώδικας έχει 5 ψηφία.'
							: '';
				}}
				style="width: 6rem"
				id="postalCode"
				name="postalCode"
				bind:value={formd.postalCode}
			/>
			<small id="postal-help"
				>5 ψηφία, π.χ. 115 27 γράφεται 11527. Άφησέ το κενό αν δεν θέλεις αλλαγή.</small
			>
			{#if postalError}<small class="field-error">{postalError}</small>{/if}
			<br />
			<button class="justify-center my-3 koumpi" type="submit">Αποθήκευση</button>
		</form>
	{/if}
</div>
<a href="/profile/changepass" class="btn my-6 bg-gradient-to-br variant-gradient-tertiary-primary">
	<p>Αλλαγή κωδικού</p>
</a>

<style lang="postcss">
	input {
		@apply bg-transparent border-b-2 border-gray-500 outline-none focus:outline-none;
	}
	small {
		display: block;
		color: var(--muted);
		margin-top: 5px;
	}
	.field-error {
		color: var(--red);
	}
</style>
