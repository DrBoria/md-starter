import { reportTheme } from "@md-code/styles/themes";
import React from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider } from "styled-components";

import App from "./App";

const node = document.getElementById("utils-data");
const data = JSON.parse(node.textContent);

createRoot(document.getElementById("root")).render(
	<ThemeProvider theme={reportTheme}>
		<App data={data} />
	</ThemeProvider>,
);
