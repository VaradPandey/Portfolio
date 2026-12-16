import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { TextPlugin } from 'gsap/TextPlugin';
import { useGSAP } from '@gsap/react';

// Register core GSAP plugins safely
gsap.registerPlugin(ScrollTrigger, TextPlugin, useGSAP);

export { gsap, ScrollTrigger, TextPlugin, useGSAP };
