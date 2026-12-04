# 15 — Contributing

## 15.1 How to Contribute

Cribb Finance is an evolving open-source project focused on building lending infrastructure for Gno.land.

Contributions from developers, researchers, testers, and members of the Gno.land ecosystem are welcome.

You can contribute by:

- Improving Gno smart contracts
- Reviewing financial calculations and accounting logic
- Expanding automated tests
- Improving oracle reliability
- Reviewing liquidation behavior
- Improving frontend usability
- Writing technical documentation
- Identifying bugs and potential security issues
- Building integrations and developer tools

Before starting substantial work, check the repository for existing issues or ongoing changes. The repository does not currently include issue templates or a continuous-integration pipeline, so all checks described below are run locally.

Cribb is released under the MIT License, and contributions are accepted under the same license.

## 15.2 Repository Structure

The Cribb Finance repository contains the protocol contracts, frontend application, and supporting project documentation.

The main areas include:

- `contracts/p/<namespace>/cribb/` — the pure package: types, financial math and validation, with its tests
- `contracts/r/<namespace>/cribb/` — the persistent realm: entry points, engine, oracle, GRC20 adapter, views and tests
- `contracts/tools/` — Python scripts for manifests, static checks, mutation testing and fixture generation
- `frontend/src/lib/` — RPC, wallet, ABI and parsing code
- `frontend/src/docs/` — the documentation pages shown on the website
- `frontend/tests/` — frontend tests and their fixtures
- `frontend/docs/` — `ABI.md` and `REALM_GAPS.md`
- `README.md` — Project overview and development information
- `DEPLOYMENT_ONYX.md` — Onyx testnet deployment notes

The `<namespace>` is `g1faxqz4h5ydulcswfjpykka8umdemmcgj006slm`.

The contracts directory also contains vendored upstream Gno packages (`p/nt/*`, `p/moul/*`, `r/nt/grc20reg/v0`) and test token realms (`r/test/*`). The vendored packages are unmodified copies, with hashes recorded in `contracts/VENDORED_UPSTREAM.sha256`, and the test realms are never deployed. Do not edit them as part of a Cribb change.

The exact directory structure may evolve. Contributors should inspect the current repository before making assumptions about file locations.

## 15.3 Development Workflow

A typical contribution workflow is:

1. Fork or clone the repository.
2. Create a dedicated branch for your changes.
3. Review the relevant contract, frontend, or documentation code.
4. Implement the change.
5. Run the relevant tests and checks.
6. Review the final diff for unintended changes.
7. Submit a pull request describing the work.

Keep changes focused and avoid combining unrelated modifications in a single contribution.

The repository tracks file hashes in `contracts/MANIFEST*.sha256`, and `contracts/tools/verify_source_unchanged.py` compares code files against the manifest of the verified release. A deliberate code change will therefore fail that comparison until the manifests are regenerated with `contracts/tools/make_manifest.py` and the change is re-verified. Mention this in your pull request.

Never commit private keys, mnemonics or populated `.env` files. The `.gitignore` excludes common patterns, but check your diff.

## 15.4 Coding Conventions

Contributors should follow the conventions already established in the relevant part of the codebase.

General expectations include:

- Prefer clear and descriptive names.
- Keep financial calculations explicit and easy to review.
- Avoid unnecessary complexity in contract logic.
- Validate inputs and state transitions.
- Handle errors explicitly.
- Keep frontend components maintainable.
- Document important assumptions and non-obvious behavior.
- Avoid introducing dependencies without a clear reason.

Conventions already used in the code include:

- Financial amounts are unsigned integers. There is no floating-point arithmetic, and wide intermediate products use the package's 192-bit helpers.
- The pure package has no imports and no dependence on a particular Gno release's math libraries.
- Errors are typed values with a `cribb:` message prefix, defined in the pure package.
- Realm entry points take the `cur realm` argument and panic on error. Payable ones check that the caller is a direct user call.
- Read-only views return JSON in which every `uint64` is a quoted string.
- The frontend is ES-module React with Vite and Tailwind, and its tests use Node's built-in test runner.

For smart contracts, correctness and predictable state transitions should take priority over code brevity.

## 15.5 Testing Requirements

Contributions should include appropriate verification.

Depending on the change, this may involve:

- Pure package tests
- Persistent realm tests
- Financial calculation tests
- Boundary-value and rounding tests
- Oracle behavior tests
- Liquidation tests
- Frontend tests
- Production build verification

The commands are:

- From `contracts/`: `gno test -v ./p/<namespace>/cribb` and `gno test -v ./r/<namespace>/cribb`. Do not use `gno test ./...` as the pass criterion.
- From `contracts/`: `python tools/stage_b_checks.py static` and `python tools/stage_a_checks.py static`. These need only Python.
- From `contracts/`: `python tools/stage_b_checks.py mutate`, which needs `gno` on the path and `GNOROOT` set. A new safety check should come with a mutant that the tests catch.
- From `frontend/`: `npm test` and `npm run build`.

If you change a realm function signature or view output, update `frontend/src/lib/abi.js` as well. The frontend test `abi-vs-realm.test.mjs` compares the ABI against the realm source, and `tools/gen_view_fixtures.py` regenerates the view fixtures.

Changes affecting lending calculations, collateral, debt, reserves, or oracle behavior require particular care.

Do not claim that a change is verified unless the relevant checks have actually been executed, and state which Gno version you used.

## 15.6 Pull Request Guidelines

Pull requests should provide enough information for maintainers and reviewers to understand the proposed change.

Include:

- A concise description of the change
- The problem or motivation
- Relevant implementation details
- Tests and checks performed
- Any known limitations
- Screenshots or transaction references when useful
- Whether manifests were regenerated

For changes affecting financial logic, explain the expected behavior and any relevant assumptions.

Pull requests may require revisions before they are accepted.

## 15.7 Reporting Bugs

When reporting a bug, provide:

- A clear description of the issue
- Steps to reproduce it
- Expected behavior
- Actual behavior
- Relevant error messages or logs
- Network and environment details
- Transaction hashes or market identifiers, where relevant
- Gno toolchain version, browser and Adena version, where relevant

Avoid including private keys, seed phrases, passwords, or other sensitive information in bug reports.

## 15.8 Security Contributions

Security-related findings should be handled responsibly.

Avoid publishing exploitable vulnerability details in public issues before the project has had an opportunity to assess the report.

Include reproduction details and potential impact through a private channel.

**Security contact:** Cribb does not yet publish a dedicated security mailbox. Reach the maintainers through the project repository at [github.com/samuelegin/Cribb-Finance](https://github.com/samuelegin/Cribb-Finance). Use private vulnerability reporting if it is enabled there, and do not post exploitable details in public issues.

## 15.9 Community and Project Direction

Contributors are encouraged to discuss proposed improvements, integrations, and broader ecosystem opportunities.

Documentation contributions are welcome too. Pages live in `frontend/src/docs/` as `NN-slug.md`, are listed in `toc.js`, use numbered headings such as `15.1`, and support only a small Markdown subset: headings, paragraphs, lists, tables, bold, inline code and links. Raw HTML is not rendered.

Ideas that improve protocol safety, developer accessibility, user experience, and the reliability of Gno.land financial infrastructure are especially relevant to Cribb's direction.

---

**Related documentation:** Introduction · Protocol Architecture · Testing and Verification · Security · Reference