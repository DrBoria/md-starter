import { PlainText } from '@md-code/components/typography';
import type { TWithBasicElementOffsets } from '@md/styles';
import React from 'react';

import {
  CardContainer,
  Content,
  Description,
  Footer,
  Image,
  ReadMore,
  Title,
} from './styles.js';

interface ICard extends TWithBasicElementOffsets {
  image?: string,
  title: string,
  description?: string,
  date?: string,
  link: string,
}

/**
 * A content card: image, title, description and a footer link painted on the
 * current theme's section surface.
 */
const Card = ({ image, title, description, date, link, ...rest }: ICard) => {
  return (
    <CardContainer {...rest}>
      {image && <Image src={image} alt={title} />}
      <Content>
        <Title>{title}</Title>
        <Description>{description}</Description>
      </Content>
      <Footer>
        <PlainText>{date}</PlainText>
        <ReadMore href={link}>Read more →</ReadMore>
      </Footer>
    </CardContainer>
  );
};

export { Card };
