// Transitions partagées (cohérence du mouvement dans toute l'interface).
export const easeOut = [0.23, 1, 0.32, 1]
export const popover = {
  initial: { opacity: 0, scale: 0.97, y: -4 },
  animate: { opacity: 1, scale: 1, y: 0, transition: { duration: 0.18, ease: easeOut } },
  exit: { opacity: 0, scale: 0.98, y: -2, transition: { duration: 0.12, ease: easeOut } },
}
export const fadeUp = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.32, ease: easeOut } },
}
