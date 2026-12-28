// Set by `define` in vite.config.ts.
declare const __CORE_ENTRY__: string;

// Vite turns the import into the file's address. A `data:` address would break the app's content security policy.
declare module "*.png?no-inline" {
	const address: string;

	export default address;
}
