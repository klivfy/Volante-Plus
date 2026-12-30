# Quantos lotes comparar por geração

Medido em 30/12/2026. Vale só para o programa do Windows, na Mega-Sena e na Quina. O site
segue com 200 lotes. Nada aqui muda a chance de acertar.

**Decisão:** 500 lotes quando a pessoa pede 2 jogos e 5.000 a partir de 3 jogos.

## Por que não o máximo possível

O programa sorteia vários lotes com a mesma chance de prêmio e fica com o menos disputado,
pelos pesos de `../popularidade-brasil/`. Comparar mais lotes tem dois efeitos opostos:

- o jogo fica menos disputado pelo público em geral;
- os usuários do programa passam a receber jogos mais parecidos entre si e, se um deles
  sair, dividem o prêmio uns com os outros.

`R` mede o segundo efeito: quantas vezes mais provável que em um sorteio uniforme é outro
usuário receber um jogo igual ao seu. A repetição anula o ganho quando muita gente usa o
programa no mesmo concurso. Esse número de pessoas é o **ponto de equilíbrio**.

Regra: a maior busca da tabela com ponto de equilíbrio acima de 5.000 pessoas, no pior caso
entre as duas loterias. Os 5.000 são uma suposição de projeto, não uma medição. Se o
programa passar disso, a conta precisa ser refeita.

## Resultado

Disputa frente à média de todos os jogos (1 = média), com o expoente mais cauteloso.

| Loteria e jogos | 200 lotes | Escolhido | Ponto de equilíbrio | Com 20.000 lotes |
|---|---|---|---|---|
| Mega-Sena, 2 | 0,72 | 0,70 (500) | 15.790 | 0,66, equilíbrio 3.733 |
| Mega-Sena, 3 | 0,77 | 0,72 (5.000) | 22.168 | 0,70, equilíbrio 20.747 |
| Mega-Sena, 4 | 0,81 | 0,76 (5.000) | 29.566 | 0,75, equilíbrio 24.534 |
| Mega-Sena, 8 | 0,91 | 0,89 (5.000) | acima de 100.000 | 0,88, acima de 100.000 |
| Quina, 2 | 0,72 | 0,69 (500) | 5.273 | 0,65, equilíbrio 1.166 |
| Quina, 3 | 0,76 | 0,70 (5.000) | 6.276 | 0,69, equilíbrio 4.579 |
| Quina, 4 | 0,79 | 0,74 (5.000) | 8.855 | 0,72, equilíbrio 6.394 |
| Quina, 8 | 0,87 | 0,83 (5.000) | 12.424 | 0,82, equilíbrio 12.439 |

Tabela completa em `resultados.json`. A partir de 5.000 lotes o ganho quase para.

## Escolhas

- **Sem placa de vídeo.** 5.000 lotes levam cerca de um décimo de segundo em um núcleo.
- **Igual em todo computador.** O limite vem da repetição entre usuários, não da velocidade.
- **Limite da faixa medida.** O estudo quase não tem concursos abaixo do 1% de jogos menos
  disputados. Nessa faixa os jogos empatam e o acaso decide. O programa não persegue um ganho
  que ninguém mediu, e os usuários ficam menos parecidos.

## Limites

O ponto de equilíbrio usa o quartil inferior de apostas dos 120 concursos até o 3.099 e o
7.193 (6,27 e 2,42 milhões) e supõe todos com lotes do mesmo tamanho. Os valores vêm de
simulação: com 8 jogos, a diferença de `R` é menor que o erro, e o ponto de equilíbrio é
só uma ordem de grandeza. A disputa herda os limites do estudo de popularidade: uma só fonte e
um modelo aditivo.

## Reproduzir

`node docs/estudos/lotes-comparados/medir.mjs`, com as dependências de `web/` instaladas. O
script confere a fórmula de `R` contra a repetição contada em um universo pequeno.
