<script lang="ts">
	import { onMount } from 'svelte';
	import { generateMnemonic } from '$lib/crypto';
	import { lists, todos } from '$lib/stores/todos';
	import { moveToNewPhrase } from '$lib/rekey';
	import { downloadExport } from '$lib/vault';
	import { Download } from 'lucide-svelte';

	interface Props {
		onclose: () => void;
	}
	let { onclose }: Props = $props();

	let step = $state<'intro' | 'phrase' | 'working' | 'done' | 'error'>('intro');
	let newPhrase = $state('');
	let confirmed = $state(false);
	let progress = $state('');
	let errorMessage = $state('');

	onMount(async () => {
		newPhrase = await generateMnemonic();
	});

	async function start() {
		step = 'working';
		try {
			await moveToNewPhrase(newPhrase, (m) => (progress = m));
			step = 'done';
		} catch (e) {
			errorMessage = e instanceof Error ? e.message : 'Something went wrong.';
			step = 'error';
		}
	}

	function close() {
		// Don't allow closing mid-move
		if (step !== 'working') onclose();
	}

	function handleBackdrop(e: MouseEvent) {
		if (e.target === e.currentTarget) close();
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onclick={handleBackdrop} onkeydown={(e) => e.key === 'Escape' && close()}>
	<div class="modal" role="dialog" aria-modal="true" aria-labelledby="change-phrase-title">
		<div class="modal-header">
			<h2 id="change-phrase-title">Change Vault Phrase</h2>
			{#if step !== 'working'}
				<button class="close-btn" onclick={close} aria-label="Close">&times;</button>
			{/if}
		</div>

		<div class="modal-body">
			{#if step === 'intro'}
				<p>This moves all your lists and to-dos to a new vault phrase, then deletes the old vault. Use it if you've lost your phrase or think someone else has it.</p>
				<ul>
					<li>Your old phrase will stop working.</li>
					<li>Other devices will be signed out. Log them in with the new phrase.</li>
					<li>You need to be online, with all changes synced.</li>
				</ul>
				<button class="btn" onclick={() => downloadExport({ lists: $lists, todos: $todos })}>
					<Download size={16} strokeWidth={2} />
					Download a backup first (recommended)
				</button>
				<div class="actions">
					<button class="btn" onclick={close}>Cancel</button>
					<button class="btn primary" disabled={!newPhrase} onclick={() => (step = 'phrase')}>Continue</button>
				</div>
			{:else if step === 'phrase'}
				<p>This is your new vault phrase. Write it down and keep it somewhere safe. It's the only way to open your vault on a new device.</p>
				<div class="phrase-display">{newPhrase}</div>
				<label class="confirm-label">
					<input type="checkbox" bind:checked={confirmed} />
					I've saved my new vault phrase
				</label>
				<div class="actions">
					<button class="btn" onclick={() => (step = 'intro')}>Back</button>
					<button class="btn primary" disabled={!confirmed} onclick={start}>Move my data</button>
				</div>
			{:else if step === 'working'}
				<div class="working">
					<div class="spinner"></div>
					<p>{progress}</p>
					<p class="hint">Keep this screen open.</p>
				</div>
			{:else if step === 'done'}
				<p><strong>Done.</strong> Your data is now in the new vault and this device is using it. The old phrase no longer opens anything.</p>
				<div class="actions">
					<button class="btn primary" onclick={onclose}>Close</button>
				</div>
			{:else}
				<p class="error"><strong>Nothing was changed.</strong> {errorMessage}</p>
				<div class="actions">
					<button class="btn primary" onclick={onclose}>Close</button>
				</div>
			{/if}
		</div>
	</div>
</div>

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.4);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 600;
		padding: 16px;
	}
	.modal {
		background: var(--color-bg);
		border-radius: var(--radius-xl);
		width: 380px;
		max-width: 100%;
		box-shadow: var(--shadow-xl);
		overflow: hidden;
	}
	.modal-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 16px 20px 12px;
		border-bottom: 1px solid var(--color-border);
	}
	.modal-header h2 {
		font-size: 1rem;
		font-weight: 600;
		color: var(--color-text);
	}
	.close-btn {
		background: none;
		border: none;
		font-size: 1.4rem;
		color: var(--color-text-faintest);
		cursor: pointer;
		line-height: 1;
		padding: 0 2px;
	}
	.close-btn:hover { color: var(--color-text-secondary); }
	.modal-body {
		padding: 16px 20px 20px;
		font-size: 0.9rem;
		color: var(--color-text-secondary);
		line-height: 1.5;
	}
	.modal-body p { margin-bottom: 12px; }
	ul {
		margin: 0 0 16px 18px;
	}
	li { margin-bottom: 4px; }
	.phrase-display {
		background: #f8f8f8;
		border: 1px solid var(--color-border-subtle);
		border-radius: var(--radius-lg);
		padding: 14px;
		font-family: monospace;
		font-size: 1rem;
		line-height: 1.6;
		word-spacing: 4px;
		color: var(--color-text);
		user-select: all;
	}
	.confirm-label {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: 14px;
		cursor: pointer;
	}
	.actions {
		display: flex;
		justify-content: flex-end;
		gap: 8px;
		margin-top: 16px;
	}
	.btn {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 8px 14px;
		border: 1px solid var(--color-border-light);
		border-radius: var(--radius-md);
		background: var(--color-bg);
		color: var(--color-text-secondary);
		font-size: 0.85rem;
		cursor: pointer;
	}
	.btn:hover { background: var(--color-bg-hover); }
	.btn.primary { background: var(--color-primary); border-color: var(--color-primary); color: white; }
	.btn.primary:disabled { opacity: 0.5; cursor: default; }
	.working {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 16px 0 4px;
		text-align: center;
	}
	.working p { margin: 12px 0 0; }
	.hint { font-size: 0.8rem; color: var(--color-text-faint); }
	.spinner {
		width: 28px;
		height: 28px;
		border: 3px solid var(--color-border);
		border-top-color: var(--color-primary);
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}
	@keyframes spin { to { transform: rotate(360deg); } }
	.error { color: var(--color-danger-dark); }
</style>
