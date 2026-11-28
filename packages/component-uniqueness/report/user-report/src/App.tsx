import { useRoute, type ReportData } from "@md-code/sections/report";
import React from "react";

import { ReportPage } from "./ReportPage";

/**
 * The report's entry: the address bar says which screen is open, the page draws
 * it. Nothing else lives here — the tabs, the shell and the screens are the
 * section's, the words are the report's.
 */
const App = ({ data }: { data: ReportData }) => {
	const { tab, params } = useRoute();

	return <ReportPage tab={tab} params={params} data={data} />;
};

export default App;
