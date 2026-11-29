#!/usr/bin/env node
// md-starter's scan scope, printed as CLI flags: `--ignore '<glob>'` per entry.
//
// The list itself is NOT here. It is `REPOSITORY_IGNORE` in `packages/config/eslint/scope.js`, the same constant the
// ESLint pass hands to the architecture rule (`ignores` in
// packages/config/eslint/base.js). One list, two callers:
// a second copy would be a second scan scope, and a lint run and a scan run would
// quietly disagree about which files they cover.
//
// Quoted on purpose: `**/*.js` and `apps/**` are patterns, and an unquoted result
// would be expanded by the shell that interpolates this output into the CLI call.
import { createRequire } from "node:module";

const { REPOSITORY_IGNORE: MD_STARTER_IGNORE } = createRequire(import.meta.url)("@md-code/config/eslint/scope");

process.stdout.write(MD_STARTER_IGNORE.map((glob) => `--ignore '${glob}'`).join(" "));
