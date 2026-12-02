import React, { useState } from 'react';
import { ShoppingBag } from 'lucide-react';

interface ProductImageProps {
  src?: string | null;
  alt: string;
  width?: number;
  height?: number;
  className?: string;
  iconClassName?: string;
  onImageError?: () => void;
}

export const ProductImage: React.FC<ProductImageProps> = ({
  src,
  alt,
  width,
  height,
  className = 'max-h-full max-w-full object-contain mix-blend-multiply',
  iconClassName = 'w-7 h-7 text-slate-300',
  onImageError,
}) => {
  const [failed, setFailed] = useState(false);
  const cleanSrc = src?.trim();

  if (!cleanSrc || failed) {
    return <ShoppingBag className={iconClassName} aria-hidden="true" />;
  }

  return (
    <img
      src={cleanSrc}
      alt={alt}
      width={width}
      height={height}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className={className}
      onError={() => {
        setFailed(true);
        onImageError?.();
      }}
    />
  );
};
