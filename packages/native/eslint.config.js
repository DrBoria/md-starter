const reactConfig = require("@md-code/config/eslint/next");
// The three uniqueness products, required BY PATH like in every other package:
// `@md-code/config` is the same package, but a path keeps the resolution independent
// of how pnpm hoists the workspace link. The architecture rule stays out — it
// builds one repo-wide state per process, so it runs once from the full-repo
// products pass.
const productsConfig = require("@md-code/config/eslint/products");

module.exports = [...reactConfig, ...productsConfig];
