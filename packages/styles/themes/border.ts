import { basicOffset } from "./offsets.js";
import type { ThemeInterface } from "./types.js";

const border: ThemeInterface['variables']['border'] = {
    size: 1,
    radius: basicOffset / 2,
};

export default border;
