import { Text } from "react-native";
import styled from "styled-components/native";
import type { TWithBasicElementOffsets } from "@md/native/components/helpers";
import { withOffsetBottom, withOffsetsRight } from "@md/native/components/helpers";

/**
 * @visibleName Typography
 */

const sizes = {
  PlainText: {
    fontSize: 18, // Approx. 1.1rem
    lineHeight: 24, // Approx. 1.5rem
  },
  SubTitle: {
    fontSize: 20, // Approx. 1.3rem
    lineHeight: 28, // Approx. 1.8rem
  },
  SectionTitle: {
    fontSize: 24, // Approx. 1.6rem
    lineHeight: 32, // Approx. 2rem
  },
  PageTitle: {
    fontSize: 40, // Approx. 2.5rem
    lineHeight: 48, // Approx. 3rem
  },
};

const PageTitle = styled(Text) <TWithBasicElementOffsets>`
  color: ${({ theme }) => theme.colors.sectionContent};
  font-family: ${({ theme }) => theme.font.family.title};
  font-size: ${sizes.PageTitle.fontSize}px;
  line-height: ${sizes.PageTitle.lineHeight}px;
  font-weight: 600;
  text-transform: capitalize;
  margin-right: ${withOffsetsRight};
  margin-bottom: ${withOffsetBottom};
`;

const SubTitle = styled(Text) <TWithBasicElementOffsets>`
  color: ${({ theme }) => theme.colors.sectionContent};
  font-family: ${({ theme }) => theme.font.family.title};
  font-size: ${sizes.SubTitle.fontSize}px;
  line-height: ${sizes.SubTitle.lineHeight}px;
  margin-right: ${withOffsetsRight};
  margin-bottom: ${withOffsetBottom};
`;

const SectionTitle = styled(Text) <TWithBasicElementOffsets>`
  color: ${({ theme }) => theme.colors.sectionContent};
  font-family: ${({ theme }) => theme.font.family.title};
  font-size: ${sizes.SectionTitle.fontSize}px;
  line-height: ${sizes.SectionTitle.lineHeight}px;
  font-weight: 600;
  text-transform: capitalize;
  margin-right: ${withOffsetsRight};
  margin-bottom: ${withOffsetBottom};
`;

const PlainText = styled(Text) <TWithBasicElementOffsets>`
  color: ${({ theme }) => theme.colors.sectionContent};
  font-family: ${({ theme }) => theme.font.family.text};
  font-size: ${sizes.PlainText.fontSize}px;
  line-height: ${sizes.PlainText.lineHeight}px;
  margin-right: ${withOffsetsRight};
  margin-bottom: ${withOffsetBottom};
`;

const Highlighted = styled(Text) <TWithBasicElementOffsets>`
  color: ${({ theme }) => theme.colors.highlighted};
  font-family: ${({ theme }) => theme.font.family.title};
`;

const Label = styled(Text) <TWithBasicElementOffsets>`
  font-family: ${({ theme }) => theme.font.family.text};
  padding: ${({ theme }) => (theme.variables.offsets.elementContent?.mobile ? theme.variables.offsets.elementContent.mobile / 2 : 0)}px;
  color: ${({ theme }) => theme.colors.sectionContent};
  /* A label chip sits on the overlay layer of the nearest zone (README §3.3);
     the legacy labelBackground pair is gone (§5.1). */
  background-color: ${({ theme }) => theme.colors.overlay};
  border-radius: ${({ theme }) => theme.border.radius};
`;

const DescriptionText = styled(Text)`
  font-family: ${({ theme }) => theme.font.family.text};
  font-weight: 500;
  font-size: 12px;
  line-height: 15px;
`;

const HeaderText = styled(Text)`
  font-family: ${({ theme }) => theme.font.family.title};
  font-weight: 600;
  font-size: 20px; // same as in keystone
  color: #111827; // same as in keystone
`;

const LinkInForm = styled(Text)`
  font-family: ${({ theme }) => theme.font.family.title};
  color: #374151;
  font-size: 14px;
  font-weight: 600;
  text-decoration: underline;
`;

export {
  Label,
  Highlighted,
  SubTitle,
  SectionTitle,
  PageTitle,
  DescriptionText,
  PlainText,
  HeaderText,
  LinkInForm,
};
