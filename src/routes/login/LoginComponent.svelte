<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto, invalidateAll } from '$app/navigation';
	import { pb, loadUserData, syncServerSession } from '#lib/pocketbase.svelte.ts';
	import SignInGoogle from '#lib/SignInGoogle.svelte';
	import { getToastStore } from '@skeletonlabs/skeleton';
	import type { ToastSettings } from '@skeletonlabs/skeleton';
	import SignInFacebook from '#lib/SignInFacebook.svelte';
	const toastStore = getToastStore();
	let te: ToastSettings = {
		message: 'This message will auto-hide after 3 seconds.',
		timeout: 3000
	};
	let username = $state('');
	let password = $state('');
	let loading = $state(false);
	let showVerification = $state(false);
	let emailVerif = $state('');
	async function sendVerif() {
		await pb.collection('users').requestVerification(emailVerif);
		te.message = 'Στάλθηκε email επιβεβαίωσης. Δες σε λίγο τα εισερχόμενά σου';
		toastStore.trigger(te);
	}
	let { cl = '' } = $props();
</script>

<div class="login-form {cl}">
	<h2>Σύνδεση σε λογαριασμό</h2>
	<form
		method="POST"
		action="?/login"
		use:enhance={() => {
			loading = true;
			return async ({ result }) => {
				loading = false;
				try {
					if (result.type === 'success' && result.data?.verified) {
						await pb.collection('users').authWithPassword(username, password);
						if (!(await syncServerSession())) throw new Error('Αποτυχία συγχρονισμού σύνδεσης');
						te.message = 'Επιτυχής είσοδος';
						te.background = 'bg-green-600';
						toastStore.trigger(te);
						await invalidateAll();
						await loadUserData();
						goto('/');
					} else if (result.type === 'success' && !result.data?.verified) {
						showVerification = true;
						emailVerif = (result.data as any)?.email ?? username;
					} else if (result.type === 'failure' || result.type === 'error') {
						const msg =
							result.type === 'failure'
								? (result.data as any)?.message
								: (result.error as any)?.message;
						te.background = 'bg-red-500';
						te.message = msg || 'Δεν μπόρεσε να πραγματοποιηθεί είσοδος.';
						toastStore.trigger(te);
					}
				} catch (e) {
					console.log(e);
					te.background = 'bg-red-500';
					te.message = 'Δεν μπόρεσε να πραγματοποιηθεί είσοδος.';
					toastStore.trigger(te);
				}
			};
		}}
	>
		<div class="field">
			<label for="email">Email</label>
			<input
				type="email"
				bind:value={username}
				name="email"
				id="email"
				autocomplete="email"
				placeholder="onoma@example.com"
			/>
		</div>

		<div class="field">
			<div class="label-row">
				<label for="password">Κωδικός</label>
				<a href="/forgot-password">Ξέχασες τον κωδικό;</a>
			</div>
			<input
				type="password"
				bind:value={password}
				name="password"
				id="password"
				autocomplete="current-password"
			/>
		</div>

		<button class="submit" disabled={loading}>{loading ? 'Γίνεται είσοδος…' : 'Είσοδος'}</button>
		{#if showVerification}
			<div class="verify" role="status">
				<p>
					Έχει σταλεί μήνυμα επιβεβαίωσης στο mail σου. Επιβεβαίωσε το email σου πριν συνδεθείς.
				</p>
				<button type="button" onclick={sendVerif}>Ζήτα ξανά email επιβεβαίωσης</button>
			</div>
		{/if}
		<p class="or"><span>ή</span></p>
		<div class="social">
			<SignInGoogle text={'Συνδέσου με'} />
			<SignInFacebook text={'Συνδέσου με'} />
		</div>
		<p class="signup">Δεν έχεις λογαριασμό; <a href="/register">Κάνε εγγραφή</a></p>
	</form>
</div>

<style>
	.login-form {
		padding: 24px;
		text-align: left;
		color: var(--ink);
		font: 15px/1.45 var(--sans);
	}
	h2 {
		font: 600 20px/1.25 var(--sans);
		letter-spacing: -0.01em;
	}
	form {
		display: grid;
		gap: 20px;
		margin-top: 24px;
	}
	.field {
		display: grid;
		gap: 8px;
	}
	.label-row {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 12px;
	}
	label {
		font-size: 14px;
		font-weight: 500;
		color: var(--muted);
	}
	input {
		width: 100%;
		min-height: 44px;
		padding: 8px 12px;
		font-size: 16px;
		background: var(--card-2);
		color: var(--ink);
		border: 1px solid var(--line);
		border-radius: var(--radius);
	}
	input::placeholder {
		color: var(--muted);
		opacity: 0.7;
	}
	input:focus {
		outline: none;
		border-color: var(--blue);
		box-shadow: 0 0 0 1px var(--blue);
	}
	a,
	.verify button {
		font-weight: 500;
		text-decoration: underline;
		text-decoration-color: var(--muted);
		text-underline-offset: 3px;
	}
	.label-row a {
		font-size: 14px;
	}
	a:hover,
	.verify button:hover {
		text-decoration-color: currentColor;
	}
	.submit {
		min-height: 48px;
		background: var(--accent);
		color: var(--accent-ink);
		font-weight: 600;
		border-radius: var(--radius);
	}
	.submit:hover:not(:disabled) {
		filter: brightness(1.07);
	}
	.submit:disabled {
		opacity: 0.6;
	}
	.verify {
		padding: 12px 16px;
		border: 1px solid var(--red);
		border-radius: var(--radius);
	}
	.verify button {
		min-height: 44px;
	}
	.or {
		display: flex;
		align-items: center;
		gap: 12px;
		color: var(--muted);
		font-size: 14px;
	}
	.or::before,
	.or::after {
		content: '';
		flex: 1;
		border-top: 1px solid var(--line);
	}
	.social {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
		gap: 12px;
	}
	.signup {
		color: var(--muted);
	}
	.signup a {
		color: var(--ink);
	}
</style>
