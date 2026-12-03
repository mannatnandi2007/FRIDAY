import type { Transition, Variants } from 'motion/react';

/** Smooth spring for sidebar width and active indicator (no excessive bounce). */
export const SIDEBAR_SPRING: Transition = {
  type: 'spring',
  stiffness: 320,
  damping: 32,
  mass: 0.9,
};

export const ACTIVE_INDICATOR_TRANSITION: Transition = {
  type: 'spring',
  stiffness: 360,
  damping: 34,
  duration: 0.3,
};

export const TOOLTIP_VARIANTS: Variants = {
  hidden: {
    opacity: 0,
    scale: 0.94,
    x: -4,
    transition: { duration: 0.12, ease: 'easeOut' },
  },
  visible: {
    opacity: 1,
    scale: 1,
    x: 0,
    transition: { duration: 0.15, ease: [0.16, 1, 0.3, 1] },
  },
};

export const NAV_LABEL_VARIANTS: Variants = {
  hidden: {
    opacity: 0,
    x: -6,
    transition: { duration: 0.14, ease: 'easeOut' },
  },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.2, ease: [0.16, 1, 0.3, 1] },
  },
};

export const PAGE_TRANSITION_VARIANTS: Variants = {
  initial: { opacity: 0, y: 10 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.24, ease: [0.16, 1, 0.3, 1] },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: { duration: 0.16, ease: 'easeIn' },
  },
};

export const STAGGER_CONTAINER_VARIANTS: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.055,
      delayChildren: 0.03,
    },
  },
};

export const STAGGER_ITEM_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.28, ease: [0.16, 1, 0.3, 1] },
  },
};

export const MODAL_BACKDROP_VARIANTS: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.16 } },
  exit: { opacity: 0, transition: { duration: 0.14 } },
};

export const MODAL_PANEL_VARIANTS: Variants = {
  hidden: { opacity: 0, scale: 0.96, y: 8 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 0.2, ease: [0.16, 1, 0.3, 1] },
  },
  exit: {
    opacity: 0,
    scale: 0.96,
    y: 8,
    transition: { duration: 0.14, ease: 'easeIn' },
  },
};

export const DRAWER_VARIANTS: Variants = {
  hidden: { x: '-100%' },
  visible: {
    x: 0,
    transition: { type: 'spring', stiffness: 340, damping: 34 },
  },
  exit: {
    x: '-100%',
    transition: { duration: 0.2, ease: [0.4, 0, 1, 1] },
  },
};
