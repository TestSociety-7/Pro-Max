"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A photo that shows a soft shimmer in its place until it has loaded, then fades in
 * (person 2026-12-17). The shimmer is drawn by the parent (`.has-skel` in store.css).
 */
export function SkelImg(props: React.ImgHTMLAttributes<HTMLImageElement>) {
  const ref = useRef<HTMLImageElement>(null);
  const [inn, setIn] = useState(false);
  useEffect(() => {
    if (ref.current?.complete) setIn(true);
  }, []);
  const { className, onLoad, onError, alt = "", ...rest } = props;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      alt={alt}
      {...rest}
      className={`skel-img${inn ? " is-in" : ""}${className ? ` ${className}` : ""}`}
      onLoad={(e) => (setIn(true), onLoad?.(e))}
      onError={(e) => (setIn(true), onError?.(e))}
    />
  );
}
