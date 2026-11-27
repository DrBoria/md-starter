// Owner-screenshot fixtures: routers whose only "values" are SHORTHAND
// REFERENCES, and a numeric-keyed preset table whose key equals its value.
//
//   allergiesRouter { list, get, changelog }   vs NOTHING_TAKEN { undefined… }
//   documentsRouter { uploadUrl, list, … }     vs permissions ctx { undefined… }
//
// The refs point at functions / undefined — no readable value — so these pairs
// carry NO value evidence and must never be a "renamed copy". The preset table
// is a real duplicate, and its anchors must land on the VALUES (after the
// colon), not on the keys.

const list = () => [];
const get = () => null;
const changelog = () => [];
const uploadUrl = () => "";
const create = () => null;
const remove = () => null;

export const allergiesRouter = { list, get, changelog };
export const NOTHING_TAKEN = { bloodPressure: undefined, weight: undefined, allergy: undefined, medication: undefined };

export const documentsRouter = { uploadUrl, list, create, remove };
export const permissionsCtx = {
	permissionSystem: undefined,
	patients: undefined,
	users: undefined,
	cohorts: undefined,
};

export const DATE_PRESET_DAYS = { "7": 7, "14": 14, "30": 30, "90": 90 };
export const DATE_PRESET_DAYS_COPY = { "7": 7, "14": 14, "30": 30, "90": 90 };
