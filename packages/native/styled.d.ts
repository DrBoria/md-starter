import "styled-components/native";
import type { ThemeInterface } from "@md-code/styles";

declare module "styled-components/native" {
	export interface DefaultTheme extends ThemeInterface {
		_brand?: "native";
	}
}
