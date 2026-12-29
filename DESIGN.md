# Design do Volante+

Regras de aparência que valem para todas as plataformas. Os valores moram no código; aqui fica a regra e o motivo.

## Cor

| Plataforma | Cor principal | Onde está |
|---|---|---|
| Web e extensão | Uma por loteria: Mega-Sena verde `#216A00`, +Milionária azul `#005CA9`, Quina roxo `#5E35B1` (tema claro) | `web/src/theme.ts`, `extension/popup-app/src/styles/globals.css` |
| Android e desktop | Verde em todas as loterias (`#1B7D3C` no tema claro) | `ui/theme/Color.kt` de `app/` e `desktop/` |

- Fundos, cartões e menu da web são cinzas sem matiz, para a cor da loteria não se misturar com o fundo.
- Amarelo é só para problema (histórico incompleto, limite de gasto). Resultado estatístico e ressalva de estimativa ficam em tom neutro.
- Todo par de texto e fundo passa em WCAG AA. Na web, `web/src/theme.md3.test.ts` confere.

## Movimento

Com "reduzir movimento", nada desliza nem cresce. O que aparece e some ganha um fade curto.

## Componentes

A web usa MUI. `web/src/components/tactile-ui` guarda só as microinterações em uso (ver `docs/TACTILE-UI.md`).
