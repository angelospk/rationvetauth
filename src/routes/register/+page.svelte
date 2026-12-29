<script lang="ts">
	import SignInGoogle from '../../lib/SignInGoogle.svelte';

	import { authState } from '#lib/pocketbase.svelte.ts';
	import SignInFacebook from '#lib/SignInFacebook.svelte';
	import { enhance } from '$app/forms';
	import LoadingCircles from '#lib/Loading Circles.svelte';

	import { RadioGroup, RadioItem, getToastStore } from '@skeletonlabs/skeleton';
	import type { ToastSettings } from '@skeletonlabs/skeleton';
	import { goto } from '$app/navigation';
	const toastStore = getToastStore();
	let te: ToastSettings = {
		message: 'This message will auto-hide after 3 seconds.',
		timeout: 3000
	};
	let username = $state("");
	let password = $state("");
	let loading = $state(false);
	let passwordConfirm = $state("");
	let text = $state("");
	let val = $state(0);
	let name = $state("");
</script>

{#if authState.user}
	<p>Είσαι ήδη συνδεδεμένος.</p>
	<a
		href="/"
		class="my-3 btn btn-lg w-full variant-ghost-surface hover:underline hover:variant-filled-primary"
		>Επιστροφή στην Αρχική</a
	>
{:else}
	<div class="flex items-center w-full max-w-lg px-6 mx-auto">
		<div class="flex-1">
			<div class="text-center my-4">
				<h1 class="text-[color:var(--ink)] dark:text-gray-300 text-3xl">Δημιουργία Λογαριασμού</h1>
			</div>

			<div class="mt-8">
				<form
					method="POST"
					action="?/register"
					use:enhance={() => {
						loading = true;
						return async ({ result }) => {
							loading = false;
							if (result.type === 'success' && result.data?.registered) {
								te.message = 'Επιτυχής εγγραφή!';
								te.background = 'bg-green-600';
								toastStore.trigger(te);
								te.background = 'bg-blue-600';
								te.message = result.data.verificationSent
									? 'Συνδέσου αφού επιβεβαιώσεις το email σου!'
									: 'Ο λογαριασμός δημιουργήθηκε. Ζήτησε email επιβεβαίωσης από τη σελίδα σύνδεσης.';
								toastStore.trigger(te);
								goto('/login');
							} else {
								const msg =
									result.type === 'failure'
										? (result.data as any)?.message
										: result.type === 'error'
											? (result.error as any)?.message
											: undefined;
								te.background = 'bg-red-500';
								te.message = msg || 'Δεν μπόρεσε να πραγματοποιηθεί εγγραφή.';
								toastStore.trigger(te);
							}
						};
					}}
				>
					<div class="flex justify-center">
						<p class="text-xl text-[color:var(--ink)] pt-4 mr-5">Είμαι:</p>
						<div>
							<RadioGroup active="variant-filled-success" hover="hover:variant-soft-success">
								<RadioItem bind:group={val} name="Student" value={0}>Ιδιώτης</RadioItem>
								<RadioItem bind:group={val} name="Student" value={1}>Φοιτητής</RadioItem>
							</RadioGroup>
						</div>
					</div>
					<div>
						<label
							for="email"
							class="block mb-2 text-xl text-[color:var(--ink)] dark:text-gray-200 text-left">Email</label
						>
						<input
							type="email"
							bind:value={username}
							name="email"
							id="email"
							placeholder="example@example.com"
							autocomplete="email"
							required={true}
							class="block w-full px-4 py-2 mt-2 text-gray-700 placeholder-gray-400 bg-white border border-gray-200 rounded-md dark:placeholder-gray-600 dark:bg-gray-900 dark:text-gray-300 dark:border-gray-700 focus:border-blue-400 dark:focus:border-blue-400 focus:ring-blue-400 focus:outline-none focus:ring focus:ring-opacity-40"
						/>
					</div>
					{#if val == 0}
						<div>
							<label
								for="name"
								class="block my-3 text-xl text-[color:var(--ink)] dark:text-gray-200 text-left"
								>Ονοματεπώνυμο (προαιρετικό)</label
							>
							<input
								type="text"
								bind:value={name}
								name="name"
								id="name"
								placeholder="Βασίλης Λεοντόκαρδος"
								required={false}
								class="block w-full px-4 py-2 mt-2 text-gray-700 placeholder-gray-400 bg-white border border-gray-200 rounded-md dark:placeholder-gray-600 dark:bg-gray-900 dark:text-gray-300 dark:border-gray-700 focus:border-blue-400 dark:focus:border-blue-400 focus:ring-blue-400 focus:outline-none focus:ring focus:ring-opacity-40"
							/>
						</div>
					{:else}
						<div>
							<label
								for="name"
								class="block my-3 text-xl text-[color:var(--ink)] dark:text-gray-200 text-left">ΑΕΜ</label
							>
							<input
								type="text"
								bind:value={name}
								name="name"
								id="name"
								placeholder="8392"
								required={true}
								class="block w-full px-4 py-2 mt-2 text-gray-700 placeholder-gray-400 bg-white border border-gray-200 rounded-md dark:placeholder-gray-600 dark:bg-gray-900 dark:text-gray-300 dark:border-gray-700 focus:border-blue-400 dark:focus:border-blue-400 focus:ring-blue-400 focus:outline-none focus:ring focus:ring-opacity-40"
							/>
						</div>
					{/if}

					<div class="mt-6">
						<div class="flex justify-between mb-2">
							<label for="password" class=" text-[color:var(--ink)] text-xl dark:text-gray-200"
								>Κωδικός</label
							>
						</div>

						<input
							type="password"
							bind:value={password}
							name="password"
							id="password"
							placeholder="Κωδικός"
							required={true}
							class="block w-full px-4 py-2 mt-2 text-gray-700 placeholder-gray-400 bg-white border border-gray-200 rounded-md dark:placeholder-gray-600 dark:bg-gray-900 dark:text-gray-300 dark:border-gray-700 focus:border-blue-400 dark:focus:border-blue-400 focus:ring-blue-400 focus:outline-none focus:ring focus:ring-opacity-40"
						/>
					</div>
					<div class="mt-3">
						<input
							type="password"
							bind:value={passwordConfirm}
							name="passwordConfirm"
							id="passwordConfirm"
							placeholder="Επαλήθευση κωδικού"
							required={true}
							class="block w-full px-4 py-2 mt-2 text-gray-700 placeholder-gray-400 bg-white border border-gray-200 rounded-md dark:placeholder-gray-600 dark:bg-gray-900 dark:text-gray-300 dark:border-gray-700 focus:border-blue-400 dark:focus:border-blue-400 focus:ring-blue-400 focus:outline-none focus:ring focus:ring-opacity-40"
						/>
					</div>

					<div class="mt-6">
						{#if !loading}
							<button
								class="w-full px-4 py-2 tracking-wide text-xl hover:underline text-white transition-colors duration-200 transform bg-blue-400 rounded-md hover:bg-blue-500 focus:outline-none focus:bg-blue-500 focus:ring focus:ring-blue-300 focus:ring-opacity-50"
							>
								Εγγραφή
							</button>
						{:else}
							<LoadingCircles />
						{/if}
					</div>

					<p class="my-3 text-[color:var(--ink)]">ή</p>
					<div class="grid gap-3 sm:grid-cols-2">
						<SignInGoogle text={'Κάνε εγγραφή με'} />
						<SignInFacebook text={'Κάνε εγγραφή με'} />
					</div>
				</form>
				<hr class="my-6" />
				<p class="mt-6 text-[color:var(--ink)] text-lg rounded-full text-center">
					Έχεις λογαριασμό; <a
						href="/login"
						class="text-blue-400 focus:outline-none focus:underline hover:underline">Κάνε σύνδεση</a
					>.
				</p>
			</div>
		</div>
	</div>
{/if}
