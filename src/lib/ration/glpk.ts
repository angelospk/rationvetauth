// Browser GLPK (WASM in a Web Worker), created once and shared.
let instance: Promise<any> | null = null;

export function getGlpk(): Promise<any> {
	instance ??= import('$lib/glpk.js/dist/index.js').then((m: any) => m.default());
	return instance;
}
