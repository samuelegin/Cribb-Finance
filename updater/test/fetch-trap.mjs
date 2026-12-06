// Preloaded into the idle-behaviour child process: any network use or signer import is a test failure.
globalThis.fetch = () => { console.error('TRAP: fetch called'); process.exit(99) }
