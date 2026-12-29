import adapter from '@sveltejs/adapter-vercel';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		sveltekit({
			preprocess: [vitePreprocess({})],
			adapter: adapter({ runtime: 'nodejs24.x' })
		}) as never
	],
	build: {
		// Skeleton UI CSS contains a selector rejected by lightningcss; keep Vite 6 behaviour.
		cssMinify: 'esbuild'
	},
	test: {
		include: ['src/**/*.{test,spec}.{js,ts}']
	}
});
