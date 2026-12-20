import { describe, expect, it } from 'vitest';
import {
  holdProgress,
  magneticOffset,
  parabolaPoint,
  placeAnchoredPopover,
  rubberBand,
  sheetShouldClose,
  shouldFollowStream,
  sliderTiltDeg,
  splitTickerDigits,
} from '../tactile-physics';

describe('física tátil', () => {
  it('limita o ímã a 12 px', () => {
    expect(magneticOffset(200, 100)).toBe(12);
    expect(magneticOffset(100, 100)).toBe(0);
  });

  it('inclina o tooltip no sentido oposto e satura em 22°', () => {
    expect(sliderTiltDeg(40, 10)).toBe(-22);
    expect(sliderTiltDeg(-40, 10)).toBe(22);
  });

  it('fecha a gaveta por deslocamento ou velocidade', () => {
    expect(sheetShouldClose(120, 300, 0)).toBe(true);
    expect(sheetShouldClose(20, 300, 600)).toBe(true);
    expect(sheetShouldClose(20, 300, 100)).toBe(false);
  });

  it('só acompanha o fluxo perto do fundo', () => {
    expect(shouldFollowStream(47)).toBe(true);
    expect(shouldFollowStream(48)).toBe(false);
  });

  it('inverte o popover quando falta espaço abaixo', () => {
    const placement = placeAnchoredPopover(
      { top: 700, left: 300, width: 80, height: 44 },
      { width: 200, height: 160 },
      { width: 400, height: 760 },
    );
    expect(placement.side).toBe('top');
    expect(placement.transformOrigin.startsWith('bottom')).toBe(true);
  });

  it('separa dígitos do contador e mede o hold', () => {
    expect(splitTickerDigits(1280)).toEqual({ sign: '', digits: [1, 2, 8, 0] });
    expect(holdProgress(550, 1100)).toBe(0.5);
    expect(rubberBand(-40, 200)).toBeLessThan(0);
    expect(parabolaPoint({ x: 0, y: 0 }, { x: 100, y: 0 }, 0.5).y).toBeLessThan(0);
  });
});
