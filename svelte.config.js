import adapter from '@sveltejs/adapter-node';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	kit: {
		adapter: adapter(),
		// Absolute asset URLs, so the single cached app shell works at any route depth
		// (e.g. /list/<id>) — relative './_app/...' paths would break there.
		paths: { relative: false },
		csp: {
			directives: {
				'default-src': ['self'],
				'script-src': ['self'],
				'style-src': ['self', 'unsafe-inline'],
				'img-src': ['self', 'data:'],
				'connect-src': ['self'],
				'font-src': ['self'],
				'worker-src': ['self']
			}
		}
	}
};

export default config;
