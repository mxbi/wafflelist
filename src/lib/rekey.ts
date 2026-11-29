import { get } from 'svelte/store';
import type { EncryptedList, EncryptedTodo, List, Todo } from '$lib/types';
import { deriveUserId, deriveEncryptionKey, deriveSigningKeyPair, encrypt } from '$lib/crypto';
import { authState, getAuth } from '$lib/stores/auth';
import { saveKey } from '$lib/keystore';
import { clearAllOfflineData, getQueue } from '$lib/offlinedb';
import { lists, todos, signedApi, flushQueue, deltaSync, resetSync, setMovingVault } from '$lib/stores/todos';
import { rebuildForVault } from '$lib/vault';

const UPLOAD_CONCURRENCY = 6;

async function inParallel<T>(items: T[], limit: number, fn: (item: T) => Promise<void>) {
	let next = 0;
	const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
		while (next < items.length) await fn(items[next++]);
	});
	await Promise.all(workers);
}

/**
 * Move everything in the current vault to a vault opened by `newPhrase`, then
 * delete the old vault so its phrase no longer opens anything.
 *
 * Order matters for safety: the old vault is only deleted after every item has
 * been uploaded to the new one *and* the server confirms the counts. Any failure
 * before that leaves the old vault untouched (and cleans up the partial new one).
 */
export async function moveToNewPhrase(newPhrase: string, onProgress: (message: string) => void) {
	if (!navigator.onLine) throw new Error("You're offline. Connect to the internet and try again.");

	// 1. Make sure the server has every change from this device, and this device
	//    has every change from the server.
	onProgress('Syncing...');
	await flushQueue();
	const pending = (await getQueue()).length;
	if (pending > 0) throw new Error(`${pending} change${pending === 1 ? " hasn't" : "s haven't"} synced yet. Try again when the sync indicator says Online.`);
	await deltaSync();
	const oldAuth = getAuth();
	const snapshot: { lists: List[]; todos: Todo[] } = { lists: get(lists), todos: get(todos) };

	// 2. Create the new identity
	onProgress('Deriving new keys...');
	const [userId, encryptionKey, signing] = await Promise.all([
		deriveUserId(newPhrase),
		deriveEncryptionKey(newPhrase),
		deriveSigningKeyPair(newPhrase)
	]);
	const newAuth = { userId, signingKey: signing.privateKey };
	const reg = await fetch('/api/auth/login', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ user_id: userId, signing_public_key: signing.publicKeyRaw })
	});
	if (!reg.ok) throw new Error('Could not create the new vault. Please try again.');

	// 3. Copy everything across, re-encrypted with the new key and with fresh ids
	const copy = rebuildForVault(snapshot, userId);
	const total = copy.lists.length + copy.todos.length;
	let done = 0;
	const upload = (type: 'list' | 'todo') => async (item: List | Todo) => {
		const { id, ...plain } = item;
		await signedApi(newAuth, `/api/${type}s`, {
			method: 'POST',
			body: JSON.stringify({ id, encrypted_blob: await encrypt(encryptionKey, plain) })
		});
		onProgress(`Copying ${++done} of ${total}...`);
	};
	try {
		await inParallel(copy.lists, UPLOAD_CONCURRENCY, upload('list'));
		await inParallel(copy.todos, UPLOAD_CONCURRENCY, upload('todo'));

		onProgress('Checking the copy...');
		const [serverTodos, serverLists]: [EncryptedTodo[], EncryptedList[]] = await Promise.all([
			signedApi(newAuth, '/api/todos'),
			signedApi(newAuth, '/api/lists')
		]);
		if (serverTodos.length !== copy.todos.length || serverLists.length !== copy.lists.length) {
			throw new Error(`The copy is incomplete (${serverLists.length}/${copy.lists.length} lists, ${serverTodos.length}/${copy.todos.length} to-dos).`);
		}
	} catch (e) {
		// Remove the partial new vault; the old one is untouched
		await signedApi(newAuth, '/api/account', { method: 'DELETE', body: '{}' }).catch(() => {});
		throw e instanceof Error ? e : new Error('Copying failed.');
	}

	// 4. Delete the old vault, then switch this device over
	setMovingVault(true);
	try {
		onProgress('Removing the old vault...');
		try {
			await signedApi(oldAuth, '/api/account', { method: 'DELETE', body: '{}' });
		} catch {
			// Nothing has changed for the old vault; don't leave a duplicate behind
			await signedApi(newAuth, '/api/account', { method: 'DELETE', body: '{}' }).catch(() => {});
			throw new Error("Couldn't remove the old vault, so nothing was changed. Please try again.");
		}

		onProgress('Switching this device...');
		await clearAllOfflineData();
		await saveKey(userId, encryptionKey, signing.privateKey);
		authState.set({ status: 'unlocked', userId, encryptionKey, signingKey: signing.privateKey });
		await resetSync();
	} finally {
		setMovingVault(false);
	}
}
