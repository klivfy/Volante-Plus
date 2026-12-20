/** Empurrão tátil curto para campo inválido. Sem movimento amplo se o sistema pedir redução. */
export function nudgeInvalid(node: HTMLElement | null, reducedMotion: boolean): void {
  if (!node) return;
  if (reducedMotion) {
    node.focus();
    return;
  }
  node.animate(
    [
      { transform: 'translateX(0)' },
      { transform: 'translateX(-6px)' },
      { transform: 'translateX(5px)' },
      { transform: 'translateX(-3px)' },
      { transform: 'translateX(0)' },
    ],
    { duration: 300, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  );
  node.focus();
}
