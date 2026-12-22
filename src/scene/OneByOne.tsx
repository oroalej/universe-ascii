import { useFrame } from '@react-three/fiber';
import { Children, type ReactNode, useEffect, useState } from 'react';
import { firstPicture } from '@/app/firstPicture.ts';

interface OneByOneProps {
  children: ReactNode;
  /** Adds everything at once, for a page that opens somewhere else than usual. */
  atOnce: boolean;
}

/** Adds things to the scene after the first picture, one in each frame, so that none holds it up. */
export function OneByOne({ children, atOnce }: OneByOneProps) {
  const parts = Children.toArray(children);
  const [drawn, setDrawn] = useState(false);
  const [count, setCount] = useState(atOnce ? parts.length : 0);
  useEffect(() => void firstPicture.then(() => setDrawn(true)), []);
  useFrame(() => {
    if (drawn && count < parts.length) setCount(count + 1);
  });
  return parts.slice(0, count);
}
