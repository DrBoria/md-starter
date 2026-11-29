// The architecture rule, wired once for every package that extends this config.
// `packages/styles/README.md` is the styles contract; the repo-root
// `architecture.yaml` is its enforcement (the STYLES block). The rule scans the
// repository itself, so it carries its own skip list — ESLint's `ignores` only
// stops files from being linted, it does not feed a rule option.
//
// `@md-code/follow-architecture` is an OPTIONAL peer: this package is the config
// the tool is linted WITH, so it has to load when the tool is absent. Nothing is
// required at load time — the tool is resolved on the first access to the
// exported array, and only that access fails (with a message saying what to
// install). `require("@md-code/config/eslint")` and destructuring always work.

// `architecture.yaml` is named RELATIVE to the project root on purpose. The rule
// walks up from each linted file to find that file (its `findRepoRoot`), so the
// same config works here and in any consumer app that installs `@md-code/config` from
// the registry — there the file lives in `node_modules/@md-code/config/eslint`, and
// `__dirname` says nothing about where the consumer's architecture.yaml is.
const ARCH_CONFIG_FILE = "architecture.yaml";

const MISSING_TOOL = "Cannot load the architecture config: install @md-code/follow-architecture";

// The overview HTML is opt-in: `pnpm lint:overview`. The root script runs the
// products pass with LINT_OVERVIEW=1, and the flag is part of the turbo task
// hash, so a cached plain-lint result is never replayed for an overview run.
const overviewExportPath = () =>
	process.env.LINT_OVERVIEW
		? process.env.LINT_OVERVIEW === "1"
			? "reports/architecture-overview.html"
			: process.env.LINT_OVERVIEW
		: false;

const loadTool = () => {
	const firstLine = (message) => String(message).split("\n")[0];

	let plugin;

	try {
		plugin = require("@md-code/follow-architecture");
	} catch (error) {
		throw new Error(`${MISSING_TOOL} (${firstLine(error.message)})`);
	}

	// Scan scope for the architecture rule: the folders the tool never scans. The
	// list is FA's own, so the rule and the CLI look at the same files — a second
	// copy here would be a second scan scope, and a lint run paid for files a scan
	// run skips. The rule ADDS `ignoreDirs` to that list, so this option states the
	// contract instead of restating it.
	try {
		return { plugin, ignore: require("@md-code/follow-architecture/ignore.js") };
	} catch (error) {
		throw new Error(
			`Cannot load the architecture config: @md-code/follow-architecture must expose "ignore.js" (${firstLine(error.message)})`,
		);
	}
};

let built;

const config = () => {
	if (built) return built;

	const { plugin, ignore } = loadTool();

	built = [
		{
			files: ["**/*.ts", "**/*.tsx"],
			plugins: { "md-code": plugin },
			rules: {
				"md-code/follow-architecture": [
					"error",
					{
						config: ARCH_CONFIG_FILE,
						ignoreDirs: ignore.IGNORE_DIRS,
						// The same list, for paths: the apps, the platform packages and the
						// tooling scripts are outside the contract, so the rule stays silent
						// on them even where ESLint still hands those files over.
						ignores: ignore.IGNORE_PATHS,
						exportPath: overviewExportPath(),
					},
				],
			},
		},
	];

	return built;
};

// A Proxy over an empty array, so `Array.isArray()` and a spread keep working
// while the real config is only built on the first read. Reading anything — even
// `Symbol.iterator` in `...architecture` — is where a missing tool surfaces.
module.exports = new Proxy([], {
	get(target, property) {
		const real = config();
		const value = Reflect.get(real, property, real);

		return typeof value === "function" ? value.bind(real) : value;
	},
	has: (target, property) => Reflect.has(config(), property),
	ownKeys: () => Reflect.ownKeys(config()),
	getOwnPropertyDescriptor: (target, property) => Reflect.getOwnPropertyDescriptor(config(), property),
});
