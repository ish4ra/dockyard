import React, { useEffect, useState } from 'react';
import { getFaviconUrl, getHostname } from '@/lib/browser-api';

interface FaviconImgProps {
  url: string;
  cachedFavicon?: string;
  sizeClass?: string;
}

export const FaviconImg: React.FC<FaviconImgProps> = ({
  url,
  cachedFavicon,
  sizeClass = 'w-4 h-4',
}) => {
  const src = getFaviconUrl(url, cachedFavicon);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const letter = (getHostname(url)[0] || '?').toUpperCase();

  if (!src || failed) {
    return (
      <span
        className={`${sizeClass} rounded flex items-center justify-center text-[10px] font-bold shrink-0 border`}
        style={{
          background: 'var(--dy-surface)',
          borderColor: 'var(--dy-border)',
          color: 'var(--dy-accent)',
        }}
      >
        {letter}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      className={`${sizeClass} rounded-sm shrink-0 object-contain`}
      onError={() => setFailed(true)}
    />
  );
};
