// The catalogue lives in README.md. This file is the historical single entry:
// every name below is also reachable through its own subpath, and the folders
// behind those subpaths do not need this file.
export { normalizeTypeString, typeTokens, tokenDice, typeSimilarity, stringSimilarity } from "./similarity/index.js";
export { getDateFromNow } from "./date/index.js";
export { debounce } from "./function/debounce.js";
export { page, withPagination } from "./collection/page.js";
export { mergeDeep, isObject } from "./mapping/index.js";
export {
	lowerCaseFirstLetter,
	toKebabCase,
	toPlural,
	toReadablePascalCase,
	upperCaseFirstLetter,
} from "./text/index.js";
