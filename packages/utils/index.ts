// The catalogue lives in README.md. This file is the historical single entry:
// every name below is also reachable through its own subpath, and the folders
// behind those subpaths do not need this file.
export { normalizeTypeString, typeTokens, tokenDice, typeSimilarity, stringSimilarity } from "./similarity/index";
export { getDateFromNow } from "./date/index";
export { debounce } from "./function/debounce";
export { page, withPagination } from "./collection/page";
export { mergeDeep, isObject } from "./mapping/index";
export {
	lowerCaseFirstLetter,
	toKebabCase,
	toPlural,
	toReadablePascalCase,
	upperCaseFirstLetter,
} from "./text/index";
