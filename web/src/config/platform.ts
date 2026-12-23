/**
 * `true` no build do programa de Windows (`windows-web/build-web.mjs`), que não
 * tem servidor, métricas nem diagnóstico remoto.
 */
export const IS_DESKTOP = process.env.NEXT_PUBLIC_DESKTOP === '1';

/** Contexto do i18next: chaves `..._desktop` substituem o texto do site. */
export const I18N_PLATFORM = IS_DESKTOP ? { context: 'desktop' } : {};
