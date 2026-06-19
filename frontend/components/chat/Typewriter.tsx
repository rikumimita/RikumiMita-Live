"use client";

import { useEffect, useState } from "react";
import Markdown from "./Markdown";

/**
 * Reveals text character-by-character, then renders it as markdown. Animation is
 * skipped for messages that aren't fresh (e.g. restored from history on reload).
 */
export default function Typewriter({
  text,
  animate,
  speed = 16,
}: {
  text: string;
  animate: boolean;
  speed?: number;
}) {
  const [n, setN] = useState(animate ? 0 : text.length);

  useEffect(() => {
    if (!animate) {
      setN(text.length);
      return;
    }
    setN(0);
    let i = 0;
    const id = setInterval(() => {
      i += 1;
      setN(i);
      if (i >= text.length) clearInterval(id);
    }, speed);
    return () => clearInterval(id);
  }, [text, animate, speed]);

  return <Markdown>{text.slice(0, n)}</Markdown>;
}
