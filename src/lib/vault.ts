import type { List, Todo } from '$lib/types';

/** The shape written by Settings → Export Data. */
export interface ExportData {
	lists: List[];
	todos: Todo[];
	exported_at?: string;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function str(v: unknown): string | null {
	return typeof v === 'string' ? v : null;
}
function date(v: unknown): string | null {
	return typeof v === 'string' && DATE.test(v) ? v : null;
}
function num(v: unknown, fallback: number): number {
	return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

/** Parse and sanity-check an export file. Throws an Error with a readable message. */
export function parseExport(text: string): ExportData {
	let raw: unknown;
	try {
		raw = JSON.parse(text);
	} catch {
		throw new Error("This file isn't valid JSON.");
	}
	const data = raw as { lists?: unknown; todos?: unknown };
	if (!data || !Array.isArray(data.lists) || !Array.isArray(data.todos)) {
		throw new Error("This doesn't look like a WaffleList export (missing lists or todos).");
	}
	const lists = (data.lists as Record<string, unknown>[]).filter(
		(l) => l && typeof l.id === 'string' && typeof l.name === 'string'
	) as unknown as List[];
	const todos = (data.todos as Record<string, unknown>[]).filter(
		(t) => t && typeof t.id === 'string' && typeof t.title === 'string' && t.title.trim() !== ''
	) as unknown as Todo[];
	return { lists, todos };
}

/**
 * Turn exported items into new items for a vault: every list and todo gets a
 * fresh id (ids are global on the server and the originals belong to the old
 * vault), todos are re-pointed at their list's new id, and imported lists are
 * ordered after any lists the vault already has.
 */
export function rebuildForVault(data: ExportData, userId: string, existingLists: List[] = []): { lists: List[]; todos: Todo[] } {
	const now = Date.now();
	const listIdMap = new Map<string, string>();

	const sorted = [...data.lists].sort((a, b) => num(a.sort_order, 0) - num(b.sort_order, 0));
	const base = existingLists.length ? Math.max(...existingLists.map((l) => l.sort_order)) + 1 : 0;
	const lists: List[] = sorted.map((l, i) => {
		const id = crypto.randomUUID();
		listIdMap.set(l.id, id);
		return { id, user_id: userId, name: l.name, icon: str(l.icon), sort_order: base + i, created_at: num(l.created_at, now) };
	});

	const todos: Todo[] = data.todos.map((t, i) => ({
		id: crypto.randomUUID(),
		user_id: userId,
		// A todo whose list wasn't in the export lands in the Inbox
		list_id: (t.list_id && listIdMap.get(t.list_id)) || null,
		title: t.title,
		notes: str(t.notes),
		due_date: date(t.due_date),
		reminder_date: str(t.reminder_date),
		snoozed_until: date(t.snoozed_until),
		completed_at: str(t.completed_at),
		sort_order: num(t.sort_order, i),
		created_at: num(t.created_at, now)
	}));

	return { lists, todos };
}

/** Download the given data as an export file. */
export function downloadExport(data: { lists: List[]; todos: Todo[] }) {
	const payload: ExportData = { ...data, exported_at: new Date().toISOString() };
	const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
	const a = document.createElement('a');
	a.href = URL.createObjectURL(blob);
	a.download = `wafflelist-export-${new Date().toISOString().slice(0, 10)}.json`;
	a.click();
	setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
