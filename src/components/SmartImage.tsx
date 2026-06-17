import { useState, type ImgHTMLAttributes } from "react";
import { transformImage, imgBlur, type ImgOpts } from "@/lib/imageTransform";
import { cn } from "@/lib/utils";

/**
 * SmartImage — drop-in <img> replacement with:
 *  - Automatic WebP via Supabase Storage transforms (browser Accept negotiation)
 *  - srcSet at 1x / 2x for retina without paying bandwidth on 1x screens
 *  - Tiny blurred LQIP background while the real image loads (prevents grey flash)
 *  - Explicit width/height → avoids CLS without forcing inline sizes on the layout
 *  - `priority` flag → fetchpriority="high" + eager loading for the LCP image only
 *
 * Usage:
 *   <SmartImage src={item.image} alt={item.name} preset="card" className="..." />
 *   <SmartImage src={hero} alt="" priority preset="banner" />
 */
type Preset = "thumb" | "card" | "banner";

const PRESET_WIDTH: Record<Preset, number> = {
  thumb: 200,
  card: 400,
  banner: 1200,
};
const PRESET_QUALITY: Record<Preset, number> = {
  thumb: 65,
  card: 70,
  banner: 75,
};

export interface SmartImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "loading" | "srcSet"> {
  src: string | null | undefined;
  preset?: Preset;
  /** Override transformer (e.g. specific width). Falls back to preset. */
  transform?: ImgOpts;
  /** Mark this as the LCP candidate — eager load + high fetch priority. */
  priority?: boolean;
  /** Disable the blurred placeholder backdrop (default: enabled). */
  noPlaceholder?: boolean;
}

export function SmartImage({
  src,
  preset = "card",
  transform,
  priority = false,
  noPlaceholder = false,
  className,
  alt = "",
  style,
  onLoad,
  onError,
  ...rest
}: SmartImageProps) {
  const [loaded, setLoaded] = useState(false);
  // If the transformed URL fails (e.g. Supabase Pro transforms not enabled),
  // fall back to the original src so images still display on Vercel/prod.
  const [failedTransform, setFailedTransform] = useState(false);

  const opts: ImgOpts = {
    width: PRESET_WIDTH[preset],
    quality: PRESET_QUALITY[preset],
    resize: "cover",
    ...transform,
  };
  const baseW = opts.width!;
  const url1x = transformImage(src, opts);
  const url2x = transformImage(src, { ...opts, width: baseW * 2 });
  const lqip = !noPlaceholder ? imgBlur(src) : "";

  if (!src) return null;

  const effectiveSrc = failedTransform ? src : (url1x || src);
  const effectiveSrcSet = !failedTransform && url1x && url2x && url1x !== url2x
    ? `${url1x} 1x, ${url2x} 2x`
    : undefined;

  return (
    <img
      {...rest}
      src={effectiveSrc}
      srcSet={effectiveSrcSet}
      alt={alt}
      width={rest.width ?? baseW}
      height={rest.height}
      loading={priority ? "eager" : "lazy"}
      decoding={priority ? "sync" : "async"}
      fetchPriority={priority ? "high" : "auto"}
      onLoad={(e) => {
        setLoaded(true);
        onLoad?.(e);
      }}
      onError={(e) => {
        // Transform URL failed → retry with original src (one attempt only).
        if (!failedTransform && effectiveSrc !== src) {
          setFailedTransform(true);
        } else {
          onError?.(e);
        }
      }}
      className={cn(
        "transition-opacity duration-300",
        loaded ? "opacity-100" : "opacity-0",
        className,
      )}
      style={{
        ...(lqip && !loaded
          ? {
              backgroundImage: `url(${lqip})`,
              backgroundSize: "cover",
              backgroundPosition: "center",
            }
          : undefined),
        ...style,
      }}
    />
  );
}

