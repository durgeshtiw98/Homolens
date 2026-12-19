'use client';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Draggable } from 'gsap/Draggable';
import { SplitText } from 'gsap/SplitText';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';
import { InertiaPlugin } from 'gsap/InertiaPlugin';
import { useGSAP } from '@gsap/react';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger, Draggable, SplitText, DrawSVGPlugin, InertiaPlugin, useGSAP);
}

export const REDUCED = '(prefers-reduced-motion: reduce)';
export const MOTION = '(prefers-reduced-motion: no-preference)';

export { gsap, ScrollTrigger, Draggable, SplitText, useGSAP };
