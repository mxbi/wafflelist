<script lang="ts">
	import { onMount } from 'svelte';
	import { RefreshCw } from 'lucide-svelte';

	// A new service worker installs in the background and then *waits*: it only
	// takes over when the user taps Reload. Taking over mid-session would delete
	// the old version's cached code while this page may still need to lazy-load
	// it, forcing a full reload (and breaking offline).
	let waitingWorker = $state<ServiceWorker | null>(null);
	let reloading = false;

	onMount(() => {
		if (!('serviceWorker' in navigator)) return;

		const onControllerChange = () => {
			if (reloading) return;
			reloading = true;
			window.location.reload();
		};
		navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

		navigator.serviceWorker.getRegistration().then((reg) => {
			if (!reg) return;
			if (reg.waiting && navigator.serviceWorker.controller) waitingWorker = reg.waiting;

			reg.addEventListener('updatefound', () => {
				const newSW = reg.installing;
				if (!newSW) return;
				newSW.addEventListener('statechange', () => {
					// Only prompt for updates, not the very first install
					if (newSW.state === 'installed' && navigator.serviceWorker.controller) {
						waitingWorker = newSW;
					}
				});
			});
		});

		// Home screen apps can stay alive in memory for days; check for a new
		// version whenever the app is brought back to the foreground.
		const onVisible = () => {
			if (document.visibilityState === 'visible') {
				navigator.serviceWorker.getRegistration().then((reg) => reg?.update()).catch(() => {});
			}
		};
		document.addEventListener('visibilitychange', onVisible);

		return () => {
			navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
			document.removeEventListener('visibilitychange', onVisible);
		};
	});

	function reload() {
		if (waitingWorker) {
			// Activates the new worker; controllerchange then reloads the page
			waitingWorker.postMessage({ type: 'SKIP_WAITING' });
		} else {
			window.location.reload();
		}
	}
</script>

{#if waitingWorker}
	<div class="update-banner">
		<span>Update available</span>
		<button onclick={reload}>
			<RefreshCw size={12} strokeWidth={2} />
			Reload
		</button>
	</div>
{/if}

<style>
	.update-banner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 8px 12px;
		background: var(--color-primary-light);
		border-radius: var(--radius-md);
		margin: 8px;
		font-size: 0.8rem;
		color: var(--color-primary);
	}
	button {
		display: flex;
		align-items: center;
		gap: 4px;
		background: var(--color-primary);
		color: white;
		border: none;
		padding: 4px 10px;
		border-radius: var(--radius-sm);
		cursor: pointer;
		font-size: 0.75rem;
	}
	button:hover {
		opacity: 0.9;
	}
</style>
