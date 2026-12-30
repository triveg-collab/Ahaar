import { useEffect, useState } from 'react';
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

  useEffect(() => {
    setHasError(false);
    setLoaded(false);
  }, [src]);

  if (!src || hasError) {
    return (
      <div
        className={`w-full h-full bg-gradient-to-br from-[#F2F5F0] to-[#E5ECE2] dark:from-[#16271C] dark:to-[#0F1C14] flex flex-col items-center justify-center p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Sprout className="w-8 h-8 text-[#134A28]/55 dark:text-[#6BD496]/55 mb-2" aria-hidden="true" />
        <span className="text-xs font-medium text-[#4B6152] dark:text-[#99BBA6] line-clamp-1">{title}</span>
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
      className={`w-full h-full object-cover transition-opacity duration-200 ${
        loaded ? 'opacity-100' : 'opacity-0'
      } ${className}`}
    />
  );
}
