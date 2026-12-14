interface AttuneLogoProps {
  size?: number;
  className?: string;
}

/**
 * Minimalist organic heart-and-leaf ATTUNE brand mark rendered strictly in the
 * product palette (#254A42 deep forest, #F7F5EF warm ivory, #9CB9A3 soft sage).
 */
export function AttuneLogo({ size = 28, className = 'shrink-0' }: AttuneLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect x="1" y="1" width="30" height="30" rx="9" fill="#254A42" />
      <path
        d="M14.7 25.2C10.0 22.3 6.2 18.2 6.2 13.0C6.2 9.4 9.0 7.4 11.9 7.7C14.1 7.9 15.2 9.7 15.5 11.9C14.8 16.0 14.3 20.6 14.7 25.2Z"
        fill="#F7F5EF"
      />
      <path
        d="M16.4 25.4C21.6 22.4 25.9 17.8 25.9 12.2C25.9 9.7 25.6 7.5 24.9 6.3C22.2 6.4 19.6 7.6 18.0 9.6C16.8 11.1 16.4 13.4 16.4 16.4C16.4 19.6 16.3 22.6 16.4 25.4Z"
        fill="#9CB9A3"
      />
    </svg>
  );
}
