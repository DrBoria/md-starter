import "styled-components";
import { ThemeInterface } from "@md-code/styles";

declare module "styled-components" {
	export interface DefaultTheme extends ThemeInterface {
		_brand?: "components";
	}
}
