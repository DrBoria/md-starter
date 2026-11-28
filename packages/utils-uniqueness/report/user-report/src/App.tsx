import { useRoute, type ReportData } from "@md-code/sections/report";
import React from "react";

import { ReportPage } from "./ReportPage";

/** The address bar's route, resolved to the report page. */
const App = ({ data }: { data: ReportData }) => {
	const { tab, params } = useRoute();

	return <ReportPage tab={tab} params={params} data={data} />;
};

export default App;
