import React, { useEffect, useState } from 'react';
import { getStoredToken } from '../api/client';

interface SecureImageProps {
  src: string;
  alt: string;
  className?: string;
  clickable?: boolean;
  onClick?: () => void;
}

export const SecureImage: React.FC<SecureImageProps> = ({
  src,
  alt,
  className = '',
  clickable = true,
  onClick,
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    const token = getStoredToken();

    setFailed(false);
    setBlobUrl(null);

    fetch(src, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load image');
        return res.blob();
      })
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setBlobUrl(objectUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src]);

  if (failed) {
    return (
      <div className={`flex items-center justify-center bg-[#FAF6F2] text-[11px] text-[#8D6E63] ${className}`}>
        Không tải được ảnh
      </div>
    );
  }

  if (!blobUrl) {
    return <div className={`animate-pulse bg-[#EFE8E3] ${className}`} />;
  }

  const img = <img src={blobUrl} alt={alt} className={className} />;
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="block w-full text-left cursor-zoom-in"
      >
        {img}
      </button>
    );
  }
  if (!clickable) return img;

  return (
    <a href={blobUrl} target="_blank" rel="noreferrer" className="block">
      {img}
    </a>
  );
};
