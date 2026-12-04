# Stage A -> Stage B: what changed in Stage A files

`MANIFEST_STAGE_A.sha256` is the unmodified Stage A manifest (the immutable baseline). Of its files, exactly two differ in Stage B;
every other Stage A file is byte-identical (verify: compare `MANIFEST_STAGE_A.sha256` with `MANIFEST.sha256`, plus the two files below).

| File | Change | Why |
|---|---|---|
| `r/g1faxqz.../cribb/actions.gno` | `productionResolver` returns `newGRC20Resolver(cur)` instead of `unverifiedTokenResolver{}` (2 code lines + comment) | Stage B objective 1 |
| `r/g1faxqz.../cribb/resolver_test.gno` | 3 assertions: Stage A asserted the placeholder error `ErrTokenRegistryUnverified` from the production path; Stage B asserts the adapter's fail-closed errors (`ErrTokenKeyInvalid`, `ErrTokenNotRegistered`) | The behaviour they pinned (placeholder) is intentionally gone; the property (production path fails closed on bad tokens, moves nothing) is still asserted |

Files NOT modified: `engine.gno`, `oracle.gno`, `tokens.gno`, `storage.gno`, `render.gno`, `cribb.gno`, `cribb_test.gno`, `actions_test.gno`, the whole pure package, `tools/stage_a_checks.py`.

Documentation files `ARCHITECTURE.md`, `BUILD_STATUS.md`, `CHANGELOG.md`, `SECURITY_NOTES.md` also differ from Stage A: a Stage B section was added at the top; all Stage A text below it is retained as history.
