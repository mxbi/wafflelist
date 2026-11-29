// WaffleList renders entirely on the client: auth keys live in IndexedDB, so
// the server has nothing useful to render. Disabling SSR makes every route
// return the same app shell, which the service worker can cache once and
// serve instantly for any URL (including offline / on poor connections).
export const ssr = false;
