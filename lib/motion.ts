/** Shared framer-motion presets — GPU opacity/transform only. */

export const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export const revealTransition = (delayMs = 0) => ({
  duration: 0.5,
  delay: delayMs / 1000,
  ease: EASE_OUT,
});

export const revealHidden = { opacity: 0, y: 14 };
export const revealVisible = { opacity: 1, y: 0 };

export const drawerSpring = { type: "spring" as const, stiffness: 380, damping: 36, mass: 0.85 };
export const fadeTransition = { duration: 0.22, ease: EASE_OUT };
