import type { FC, ReactNode } from 'react';
import React, { useRef, useState } from 'react';
import { Column, ColumnsContainer } from '@md-code/components/containers';
import ConditionalWrapper from '@md-code/components/conditional-wrapper';
import CircleImage from '@md-code/components/circle-image';
import { PlainText, SectionTitle } from '@md-code/components/typography';
import { debounce, useIsMobile } from '@md-code/utils';
import ArrowIcon from './arrow.svg'
import { CarouselButton, CarouselPage, Container, Slide } from './styles.js';

type TCarouselSlide = {
    url: string,
    title: string,
    text: string | ReactNode,
}

type TCarouselProps = {
    slides: TCarouselSlide[];
    reversed?: boolean;
}

const Carousel: FC<TCarouselProps> = ({ slides, reversed = false }) => {
    const previousScrollPositionRef = useRef(0);
    const [currentSlideNumber, setCurrentSlideNumber] = useState(0);

    const isMobile = useIsMobile();
    const carousel = useRef<(HTMLDivElement | null)>(null);

    // Buttons handler
    const onSlide = (direction: 'prev' | 'next') => {
        if (!carousel.current) return;

        const slideWidth = carousel.current.offsetWidth;
        const currentScrollLeft = carousel.current.scrollLeft;
        if (direction === 'next') {
            if (slides.length - 1 <= currentSlideNumber) return;

            setCurrentSlideNumber(Math.min(currentSlideNumber + 1, slides.length - 1));
            carousel.current.scrollLeft = currentScrollLeft + slideWidth;
        } else {
            if (currentSlideNumber <= 0) return;

            setCurrentSlideNumber(Math.max(currentSlideNumber - 1, 0));
            carousel.current.scrollLeft = currentScrollLeft - slideWidth;
        }
    }

    const handleScroll = debounce((e) => {
        if (!isMobile || !carousel.current) return;

        const scrollLeft = e.target.scrollLeft;
        const direction = scrollLeft - previousScrollPositionRef.current;

        if (direction < 0) {
            setCurrentSlideNumber(Math.max(currentSlideNumber - 1, 0));
        } else if (direction > 0) {
            setCurrentSlideNumber(Math.min(currentSlideNumber + 1, slides.length - 1));
        }

        // Update the previous scroll position for the next invocation
        previousScrollPositionRef.current = scrollLeft;
    }, 50)

    return (
        <Container>
            <CarouselButton $side='prev' onClick={() => onSlide('prev')} dangerouslySetInnerHTML={{ __html: ArrowIcon }} $isActive={currentSlideNumber > 0} />
            <CarouselPage ref={(el) => { carousel.current = el; }} onScroll={handleScroll} $slidsCount={slides.length} $isMobile={isMobile}>
                {slides.map((slide) => (
                    <Slide
                        key={slide.url}
                    >
                        <ConditionalWrapper Wrapper={isMobile ? Column : ColumnsContainer}>
                            {isMobile || reversed ? (
                                <>
                                    <Column>
                                        <CircleImage src={slide.url} />
                                    </Column>
                                    <Column>
                                        <SectionTitle>
                                            {slide.title}</SectionTitle>
                                        <PlainText>
                                            {slide.text}
                                        </PlainText>
                                    </Column>
                                </>
                            ) :
                                (
                                    <>
                                        <Column>
                                            <SectionTitle>
                                                {slide.title}</SectionTitle>
                                            <PlainText>
                                                {slide.text}
                                            </PlainText>
                                        </Column>
                                        <Column>
                                            <CircleImage src={slide.url} />
                                        </Column>
                                    </>
                                )
                            }
                        </ConditionalWrapper>
                    </Slide>
                ))}

            </CarouselPage>
            <CarouselButton $side='next' onClick={() => onSlide('next')} dangerouslySetInnerHTML={{ __html: ArrowIcon }} $isActive={currentSlideNumber < slides.length - 1} />
        </Container>
    )
};

export { Carousel };
