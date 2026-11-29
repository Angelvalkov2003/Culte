"use client";

import { useEffect, useRef, useState } from "react";
import { CldImage, getCldImageUrl } from "next-cloudinary";
import { ProductPlaceholder } from "@/components/site/product-placeholder";
import { cn } from "@/lib/format";

/**
 * Снимка на продукт от Cloudinary.
 * Докато се зарежда: мигновено малка размазана версия (~1 KB, 24 px) + лека пулсация,
 * после истинската снимка се появява плавно — без празни бели кутии.
 */
export function ProductImage({
  publicId,
  name,
  category,
  sizes = "(min-width: 1024px) 25vw, 50vw",
  large = false,
  priority = false,
}: {
  publicId: string | null;
  name: string;
  category?: string | null;
  sizes?: string;
  large?: boolean;
  priority?: boolean;
}) {
  const [loaded, setLoaded] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // Снимка от кеша може да е заредена преди hydration → onLoad не идва
  useEffect(() => {
    const img = box.current?.querySelector("img");
    if (img?.complete && img.naturalWidth > 0) setLoaded(true);
  }, [publicId]);

  if (!publicId || !process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME) {
    return <ProductPlaceholder name={name} category={category} large={large} />;
  }

  const blur = getCldImageUrl({ src: publicId, width: 24, height: 32, crop: "fill", gravity: "auto", quality: 30, format: "jpg", blur: "800" });

  return (
    <div ref={box} className="absolute inset-0 overflow-hidden bg-sand">
      {/* Размазана мини-версия: зарежда се почти веднага и показва цветовете на снимката */}
      <div
        aria-hidden
        className={cn("absolute inset-0 scale-110 bg-cover bg-center blur-xl transition-opacity duration-700", loaded ? "opacity-0" : "animate-[img-wait_1.6s_ease-in-out_infinite] opacity-100")}
        style={{ backgroundImage: `url("${blur}")` }}
      />
      <CldImage
        src={publicId}
        alt={name}
        fill
        sizes={sizes}
        priority={priority}
        crop="fill"
        gravity="auto"
        onLoad={() => setLoaded(true)}
        className={cn("object-cover transition-opacity duration-700 ease-out", loaded ? "opacity-100" : "opacity-0")}
      />
    </div>
  );
}
