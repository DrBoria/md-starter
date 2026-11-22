import { PlainText } from '../../../atoms/Typography/index.js';

import { StyledTextCell } from './styles.js';

type TNavigationCellProps = {
  text: string;
  link: string;
  align?: 'center' | 'left' | 'right';
};

const NavigationCell = ({ text, link, align }: TNavigationCellProps) => {
  return (
    <StyledTextCell $align={align}>
      <PlainText>
        <a href={link}>{text}</a>
      </PlainText>
    </StyledTextCell>
  );
};

export default NavigationCell;
