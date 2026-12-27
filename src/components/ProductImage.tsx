import { useState } from 'react';
import { Sprout } from 'lucide-react';

interface ProductImageProps {
  src: string;
  alt: string;
  title: string;
  className?: string;
}

export function ProductImage({ src, alt, title, className = '' }: ProductImageProps) {
  const [hasError, setHasError] = useState(false);
  const [loaded, setLoaded] = useState(false);

  if (!src || hasError) {
    return (
      <div
        className={`w-full h-full bg-gradient-to-br from-[#F2F5F0] to-[#E5ECE2] dark:from-[#1B241D] dark:to-[#131914] flex flex-col items-center justify-center p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Sprout className="w-8 h-8 text-[#1B6E3A]/60 dark:text-[#74B88B]/60 mb-2" aria-hidden="true" />
        <span className="text-xs font-medium text-[#4A5D50] dark:text-[#9BA49A] line-clamp-1">{title}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      decoding="async"
      loading="eager"
      onLoad={() => setLoaded(true)}
      onError={() => setHasError(true)}
      className={`w-full h-full object-cover transition-opacity duration-300 ${
        loaded ? 'opacity-100' : 'opacity-0'
      } ${className}`}
    />
  );
}
