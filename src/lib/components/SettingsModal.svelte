<script lang="ts">
	import { background, presetColors, presetGradients, imageThemes, imageThemeValue } from '$lib/stores/settings';
	import { lists, todos, resetSync, syncStatus, addItems } from '$lib/stores/todos';
	import { getAuth } from '$lib/stores/auth';
	import { parseExport, rebuildForVault, downloadExport } from '$lib/vault';
	import { logout } from '$lib/stores/auth';
	import { Download, Upload, Lock, RefreshCw, KeyRound } from 'lucide-svelte';
	import ChangePhraseModal from './ChangePhraseModal.svelte';

	let showChangePhrase = $state(false);

	let resetting = $state(false);
	let showLogoutWarning = $state(false);

	async function handleResetSync() {
		resetting = true;
		try {
			await resetSync();
		} finally {
			resetting = false;
		}
	}

	function handleLogout() {
		if ($syncStatus.pendingCount > 0) {
			showLogoutWarning = true;
		} else {
			logout();
		}
	}

	interface Props {
		onclose: () => void;
	}
	let { onclose }: Props = $props();

	function handleBackdrop(e: MouseEvent) {
		if (e.target === e.currentTarget) onclose();
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') onclose();
	}

	function exportData() {
		downloadExport({ lists: $lists, todos: $todos });
	}

	let importInput: HTMLInputElement | undefined = $state();
	let importing = $state(false);
	let importMessage = $state<{ text: string; error: boolean } | null>(null);

	async function handleImportFile(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = ''; // allow re-selecting the same file
		if (!file) return;
		importMessage = null;
		try {
			const data = parseExport(await file.text());
			if (data.lists.length === 0 && data.todos.length === 0) throw new Error('This export is empty.');
			const ok = confirm(`Import ${data.lists.length} lists and ${data.todos.length} to-dos into this vault? They'll be added alongside what's already here.`);
			if (!ok) return;
			importing = true;
			const { lists: newLists, todos: newTodos } = rebuildForVault(data, getAuth().userId, $lists);
			await addItems(newLists, newTodos);
			importMessage = { text: `Imported ${newLists.length} lists and ${newTodos.length} to-dos.`, error: false };
		} catch (err) {
			importMessage = { text: err instanceof Error ? err.message : 'Import failed.', error: true };
		} finally {
			importing = false;
		}
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onclick={handleBackdrop} onkeydown={handleKeydown}>
	<div class="modal" role="dialog" aria-modal="true" aria-label="Settings">
		<div class="modal-header">
			<h2>Settings</h2>
			<button class="close-btn" onclick={onclose} aria-label="Close">&times;</button>
		</div>

		<div class="modal-body">
			<section>
				<div class="section-label">Appearance</div>
				<div class="subsection-label">Colors</div>
				<div class="swatches">
					{#each presetColors as color}
						<button
							class="swatch"
							class:active={$background === color}
							style="background: {color}"
							onclick={() => background.set(color)}
							aria-label="Set background color"
						></button>
					{/each}
				</div>
				<div class="subsection-label">Gradients</div>
				<div class="swatches">
					{#each presetGradients as grad}
						<button
							class="swatch"
							class:active={$background === grad}
							style="background: {grad}"
							onclick={() => background.set(grad)}
							aria-label="Set background gradient"
						></button>
					{/each}
				</div>
				<div class="subsection-label">Images</div>
				<div class="swatches">
					{#each imageThemes as theme}
						<button
							class="swatch image-swatch"
							class:active={$background === imageThemeValue(theme)}
							style="background: {theme.color} url('{theme.thumb}') center / cover no-repeat"
							onclick={() => background.set(imageThemeValue(theme))}
							aria-label="Set background image: {theme.name}"
							title={theme.name}
						></button>
					{/each}
				</div>
			</section>

			<div class="divider"></div>

			<section>
				<div class="section-label">Data</div>
				<button class="action-btn" onclick={exportData}>
					<Download size={16} strokeWidth={2} />
					<span>Export Data</span>
				</button>
				<button class="action-btn" onclick={() => importInput?.click()} disabled={importing}>
					<Upload size={16} strokeWidth={2} />
					<span>{importing ? 'Importing...' : 'Import Data'}</span>
				</button>
				<input bind:this={importInput} type="file" accept="application/json,.json" onchange={handleImportFile} hidden />
				{#if importMessage}
					<p class="import-message" class:error={importMessage.error}>{importMessage.text}</p>
				{/if}
				<button class="action-btn" onclick={handleResetSync} disabled={resetting}>
					<RefreshCw size={16} strokeWidth={2} />
					<span>{resetting ? 'Resetting...' : 'Reset Sync'}</span>
				</button>
			</section>

			<div class="divider"></div>

			<section>
				<div class="section-label">Account</div>
				<button class="action-btn" onclick={() => (showChangePhrase = true)}>
					<KeyRound size={16} strokeWidth={2} />
					<span>Change Vault Phrase</span>
				</button>
				<button class="action-btn danger" onclick={handleLogout}>
					<Lock size={16} strokeWidth={2} />
					<span>Lock / Logout</span>
				</button>
				{#if showLogoutWarning}
					<div class="logout-warning">
						<p>You have {$syncStatus.pendingCount} unsynced {$syncStatus.pendingCount === 1 ? 'change' : 'changes'} that will be permanently lost.</p>
						<div class="warning-actions">
							<button class="warning-btn" onclick={() => showLogoutWarning = false}>Cancel</button>
							<button class="warning-btn danger" onclick={logout}>Logout anyway</button>
						</div>
					</div>
				{/if}
			</section>
		</div>
	</div>
</div>

{#if showChangePhrase}
	<ChangePhraseModal onclose={() => { showChangePhrase = false; onclose(); }} />
{/if}

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.4);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 500;
	}
	.modal {
		background: var(--color-bg);
		border-radius: var(--radius-xl);
		width: 320px;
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
		margin: 0;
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
	}
	section {
		margin-bottom: 4px;
	}
	.section-label {
		font-size: 0.7rem;
		text-transform: uppercase;
		color: var(--color-text-faint);
		font-weight: 600;
		letter-spacing: 0.05em;
		margin-bottom: 10px;
	}
	.subsection-label {
		font-size: 0.75rem;
		color: #bbb;
		margin-bottom: 6px;
		margin-top: 2px;
	}
	.swatches {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-bottom: 10px;
	}
	.swatch {
		width: 30px;
		height: 30px;
		border-radius: var(--radius-md);
		border: 2px solid transparent;
		cursor: pointer;
		transition: border-color var(--transition-base), transform var(--transition-fast);
	}
	.swatch:hover { transform: scale(1.1); }
	.swatch.active { border-color: var(--color-text); }
	.image-swatch { width: 48px; }

	.divider {
		height: 1px;
		background: var(--color-border);
		margin: 12px 0;
	}

	.action-btn {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 10px;
		width: 100%;
		background: none;
		border: none;
		color: var(--color-text-secondary);
		cursor: pointer;
		font-size: 0.9rem;
		border-radius: var(--radius-md);
		text-align: left;
	}
	.action-btn:hover { background: var(--color-bg-hover); color: var(--color-text); }
	.action-btn.danger { color: var(--color-danger-dark); }
	.action-btn.danger:hover { background: #fdf0ee; color: var(--color-danger-dark); }

	.import-message {
		font-size: 0.8rem;
		color: var(--color-text-muted);
		padding: 2px 10px 6px;
	}
	.import-message.error { color: var(--color-danger-dark); }

	.logout-warning {
		margin-top: 8px;
		padding: 10px 12px;
		background: var(--color-danger-bg);
		border-radius: var(--radius-md);
		font-size: 0.85rem;
		color: var(--color-danger-dark);
	}
	.logout-warning p { margin-bottom: 8px; }
	.warning-actions {
		display: flex;
		gap: 8px;
		justify-content: flex-end;
	}
	.warning-btn {
		padding: 4px 12px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
		background: var(--color-bg);
		color: var(--color-text-secondary);
		cursor: pointer;
		font-size: 0.8rem;
	}
	.warning-btn:hover { background: var(--color-bg-hover); }
	.warning-btn.danger {
		background: var(--color-danger);
		color: #fff;
		border-color: var(--color-danger);
	}
	.warning-btn.danger:hover { background: var(--color-danger-dark); }
</style>
