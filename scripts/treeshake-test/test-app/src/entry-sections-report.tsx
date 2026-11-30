import { FindingsTable } from "@md-code/sections/report";

/**
 * E-sections-report: ONE surface of the report section (`FindingsTable`), not the
 * barrel. The package has a single `./report` subpath, so this is the finest
 * granularity a consumer can ask for — the measurement shows what that subpath
 * drags in (`model/*`, components atoms) and how much of the entry survives.
 */
const data = { findings: [], pairs: {}, signals: [] } as never;

export const App = () => <FindingsTable data={data} statusOf={() => undefined} kinds={[]} />;
