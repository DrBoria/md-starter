import Avatar from '../../../atoms/Avatar/index.js';
import { PlainText } from '../../../atoms/Typography/index.js';

import { OneLineCell } from './styles.js';

type TBrandCellProps = {
  text: string;
  src: string;
  alt?: string;
  align?: 'center' | 'left' | 'right';
};

const BrandCell = ({ text, src, alt, align }: TBrandCellProps) => {
  return (
    <OneLineCell $align={align}>
      <Avatar src={src} alt={alt} />
      <PlainText>{text}</PlainText>
    </OneLineCell>
  );
};

export default BrandCell;
