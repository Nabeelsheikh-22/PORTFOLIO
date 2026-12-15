"use client";

import { useEffect, useRef } from "react";

export default function Experience() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const controller = new AbortController();
    import("@/engine/start").then(({ start }) => start(host, controller.signal));
    return () => controller.abort();
  }, []);

  return <div ref={hostRef} className="stage" aria-hidden="true" />;
}
