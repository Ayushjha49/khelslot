import type { ComponentProps } from 'react';

import { CARD_CLASS } from './ui-classes';

type CardProps = ComponentProps<'div'> & {
  /** Floating elements (over a picture, popovers) get a soft shadow; cards in the page don't. */
  isFloating?: boolean;
};

/** A white panel with the design's 16px radius and 1px border. */
export function Card({ isFloating = false, className = '', ...props }: CardProps) {
  return (
    <div
      className={`${CARD_CLASS} ${isFloating ? 'shadow-xl shadow-shadow/10' : ''} ${className}`}
      {...props}
    />
  );
}
