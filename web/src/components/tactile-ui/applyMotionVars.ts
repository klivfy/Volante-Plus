import { spatialLinear, type SpatialName } from '@/lib/motion-tokens';

const SPATIAL_NAMES: SpatialName[] = ['fast', 'default', 'slow', 'expressive'];

/** Injeta as curvas `linear()` amostradas das molas no elemento raiz. */
export function applyMotionVars(root: HTMLElement): void {
  if (typeof CSS === 'undefined' || !CSS.supports('animation-timing-function', 'linear(0, 1)')) {
    return;
  }
  for (const name of SPATIAL_NAMES) {
    root.style.setProperty(`--tactile-spatial-${name}-ease`, spatialLinear(name));
  }
}
