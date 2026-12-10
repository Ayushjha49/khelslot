import type { ComponentProps } from 'react';

import { type ButtonVariant, buttonClass } from './ui-classes';

type ButtonProps = ComponentProps<'button'> & {
  variant?: ButtonVariant;
};

/** Our one button: a pill. `type` defaults to "button", so it never submits a form by accident. */
export function Button({
  variant = 'primary',
  type = 'button',
  className = '',
  ...props
}: ButtonProps) {
  return <button type={type} className={buttonClass(variant, className)} {...props} />;
}
