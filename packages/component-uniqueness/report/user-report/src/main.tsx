import React from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider } from "styled-components";
import App from "./App";
import { GlobalStyle } from "@md-code/report-shared/theme";
import { reportTheme } from "@md-code/report-shared/report-theme";

const node = document.getElementById("utils-data");
const data = JSON.parse(node.textContent);

createRoot(document.getElementById("root")).render(
	<ThemeProvider theme={reportTheme}>
		<GlobalStyle />
		<App data={data} />
	</ThemeProvider>,
);
