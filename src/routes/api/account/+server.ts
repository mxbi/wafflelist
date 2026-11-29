import { json } from '@sveltejs/kit';
import { db } from '$lib/server/db';
import { broadcast } from '$lib/server/sync';
import { verifyRequest } from '$lib/server/verify';
import type { RequestHandler } from './$types';

// Permanently delete the signed-in user's vault: all todos, lists and the user
// record (so the old recovery phrase no longer opens anything). Used when moving
// to a new recovery phrase. Requires a valid signature from that user's key.
export const DELETE: RequestHandler = async ({ request }) => {
	const userId = await verifyRequest(request);

	db.transaction(() => {
		db.prepare('DELETE FROM todos WHERE user_id = ?').run(userId);
		db.prepare('DELETE FROM lists WHERE user_id = ?').run(userId);
		db.prepare('DELETE FROM users WHERE id = ?').run(userId);
	})();

	// Tell this vault's other open devices so they can sign out
	broadcast(userId, 'account_deleted');
	return json({ ok: true });
};
