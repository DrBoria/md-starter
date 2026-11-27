import React from "react";
import { Shell } from "./components/Shell";
import { SummaryScreen } from "./screens/SummaryScreen";
import { TreeScreen } from "./screens/TreeScreen";
import { GraphScreen } from "./screens/GraphScreen";
import { RulesScreen } from "./screens/RulesScreen";
import { FindingsScreen } from "./screens/FindingsScreen";
import { useRoute } from "./utils/router";
import type { OverviewData } from "@md-code/follow-architecture/entities/overview/data.js";
import type { ScreenProps } from "./screens/contract";

const SCREENS: Record<string, (props: ScreenProps) => React.JSX.Element> = {
	summary: SummaryScreen,
	tree: TreeScreen,
	graph: GraphScreen,
	rules: RulesScreen,
	findings: FindingsScreen,
};

const App = ({ data }: { data: OverviewData }): React.JSX.Element => {
	const { tab, params } = useRoute();
	const Screen = SCREENS[tab] ?? SummaryScreen;

	return (
		<Shell data={data} tab={tab}>
			<Screen data={data} params={params} />
		</Shell>
	);
};

export default App;
