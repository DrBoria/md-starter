"use strict";

// The external folder is its own lint root: its own config says what it holds,
// and its own ignores cut the machine folders.
const parser = require("@typescript-eslint/parser");

module.exports = [
	{
		files: ["**/*.ts"],
		ignores: ["**/node_modules/**", "**/dist/**"],
		languageOptions: { parser },
	},
];
