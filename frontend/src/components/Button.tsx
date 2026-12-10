import type { ComponentProps } from 'react';

const VARIANT_CLASSES = {
  primary: 'bg-emerald-600 text-white hover:bg-emerald-700',
  secondary: 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100',
  danger: 'border border-red-300 bg-white text-red-700 hover:bg-red-50',
} as const;

type ButtonProps = ComponentProps<'button'> & {
  variant?: keyof typeof VARIANT_CLASSES;
};

/** Our one button style. `type` defaults to "button", so it never submits a form by accident. */
export function Button({
  variant = 'primary',
  type = 'button',
  className = '',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`rounded-md px-4 py-2 text-sm font-medium focus:ring-2 focus:ring-emerald-600/40 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${VARIANT_CLASSES[variant]} ${className}`}
      {...props}
    />
  );
}
