import type { FormEventHandler } from "react";
import styled from "styled-components";

import type { TWithBasicElementOffsets, TFullWidth } from "@md-code/styles";
import { withOffsetBottom, withOffsetsRight } from "@md-code/styles";

type TFormProps = {
	onSubmit: FormEventHandler<HTMLFormElement>;
} & TWithBasicElementOffsets &
	TFullWidth;

/**
 * The form element owns only layout and offsets; every control inside it
 * paints itself from the theme contract.
 */
const Form = styled.form<TFormProps>`
	${({ $fullWidth }) => ($fullWidth ? "width: 100%;" : "")}
	margin-right: ${withOffsetsRight};
	margin-bottom: ${withOffsetBottom};
`;
/** @component */
export default Form;
