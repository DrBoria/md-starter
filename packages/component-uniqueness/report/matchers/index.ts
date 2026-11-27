"use strict";

// ── MATCHERS · the one registry ─────────────────────────────────────────────
//
// The five comparison groups each live in their own folder with their own MODEL
// and their own CLI TEXT:
//
//   matchers/structure/   { model.js, text.js }
//   matchers/behavior/
//   matchers/a11y/
//   matchers/framework/
//   matchers/name/
//
// This registry binds them by the SIGNAL key the engine uses, so the page, the
// markdown report and the decision can never disagree about which group is which.
//
// The component engine already scored every pair: `decision.signals[key]` carries
// {score, evidence}. `analyze(left, right, decision)` arranges those facts into
// one model per signal; `describe` produces the CLI lines. No re-deciding here.

import { SIGNAL, SIGNAL_ORDER } from "@md-code/component-uniqueness/constants.js";
import * as structureModel from "./structure/model";
import * as structureText from "./structure/text";
import * as stylesModel from "./styles/model";
import * as stylesText from "./styles/text";
import * as behaviorModel from "./behavior/model";
import * as behaviorText from "./behavior/text";
import * as a11yModel from "./a11y/model";
import * as a11yText from "./a11y/text";
import * as frameworkModel from "./framework/model";
import * as frameworkText from "./framework/text";
import * as nameModel from "./name/model";
import * as nameText from "./name/text";

const structure = { key: SIGNAL.Structure, model: structureModel, text: structureText };
const styles = { key: SIGNAL.Styles, model: stylesModel, text: stylesText };
const behavior = { key: SIGNAL.Behavior, model: behaviorModel, text: behaviorText };
const a11y = { key: SIGNAL.A11y, model: a11yModel, text: a11yText };
const framework = { key: SIGNAL.Framework, model: frameworkModel, text: frameworkText };
const name = { key: SIGNAL.Name, model: nameModel, text: nameText };

const BY_KEY = new Map<string, any>([
	[structure.key, structure],
	[styles.key, styles],
	[behavior.key, behavior],
	[a11y.key, a11y],
	[framework.key, framework],
	[name.key, name],
]);

const MATCHERS = SIGNAL_ORDER.map((key) => BY_KEY.get(key)).filter(Boolean);

// Every model for one pair, keyed by SIGNAL: `{ structure: model, … }`.
const analyze = (left, right, decision) => {
	const out = {};
	for (const matcher of MATCHERS) {
		out[matcher.key] = matcher.model.build(left, right, decision?.signals?.[matcher.key] ?? null);
	}

	return out;
};

// The text lines for one pair, in the same order — used by the CLI report.
const describe = (left, right, decision) => {
	const out = [];
	for (const matcher of MATCHERS) {
		const model = matcher.model.build(left, right, decision?.signals?.[matcher.key] ?? null);
		if (!model) continue;
		const lines = matcher.text.text(model);
		if (lines.length > 0) out.push({ key: matcher.key, lines });
	}

	return out;
};

export const matcherOf = (key) => BY_KEY.get(key) ?? null;
export { MATCHERS, analyze, describe };
