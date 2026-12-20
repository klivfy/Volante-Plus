# A cobertura exportada do lote se sustenta em modelos independentes?

**Nos seis lotes gerados nesta campanha, a cobertura exata coincidiu com a função geradora e com a re-rotulagem, e ficou dentro do intervalo de Wilson 95% do Monte Carlo.** A conferência mede a contagem de resultados com algum prêmio e a estrutura do lote. Ela não mede chance de acertar o próximo sorteio.

O protocolo v1 está em [protocolo.md](protocolo.md), commitado antes desta execução. O histórico embutido é de terceiros: Mega-Sena até o concurso 3.063 (27/09/2026), +Milionária até o 393 (27/09/2026) e Quina até o 7.149 (22/10/2026). A execução é retrospectiva. Os controles passaram: o lote canônico de dois jogos da Mega-Sena foi corroborado, e o lote com a combinação repetida foi rejeitado.

## Cobertura conferida

A semente da geração e do Monte Carlo foi `20261220`. Cada lote saiu com dezenas disjuntas. A diferença entre a função geradora e a cobertura do motor foi zero em todos os casos.

| Modalidade | Jogos | Resultados com algum prêmio | Chance uniforme | Monte Carlo | Corroborado |
|---|---:|---:|---:|---:|---|
| Mega-Sena | 4 | 87.160 de 50.063.860 | 0,17410% | 0,1575% | sim |
| Mega-Sena | 8 | 174.320 de 50.063.860 | 0,34820% | 0,3738% | sim |
| Quina | 4 | 2.770.304 de 24.040.016 | 11,52372% | 11,5225% | sim |
| Quina | 8 | 5.425.408 de 24.040.016 | 22,56824% | 22,6375% | sim |
| +Milionária | 4 | 78.632.720 de 238.360.500 | 32,98899% | 33,2263% | sim |
| +Milionária | 8 | 142.383.640 de 238.360.500 | 59,73458% | 59,9200% | sim |

Essas contagens são as mesmas do estudo de cobertura para lotes disjuntos com o arranjo econômico de trevos. Oito jogos da Mega-Sena cobrem o dobro de quatro porque, até esse tamanho, cada jogo acrescenta resultados principais distintos e a faixa mínima de prêmio não cria sobreposição entre blocos de seis dezenas. Na Quina e na +Milionária a chance cresce menos que o dobro, porque um mesmo sorteio pode premiar mais de um jogo e a união conta cada resultado uma vez.

O Monte Carlo usa 80.000 sorteios. Na Mega-Sena a taxa observada oscila mais, porque a chance de algum prêmio é pequena; o intervalo de Wilson ainda contém a probabilidade exata. Na Quina e na +Milionária a taxa observada fica a menos de 0,3 ponto percentual da contagem exata.

## O histórico não habilitou pesos

No corte de 75% já usado pela sugestão, os pesos históricos ficaram desligados nas três modalidades e nos dois tamanhos de lote. O ganho logarítmico médio foi negativo em todas as séries. O valor p pareado ficou acima de 0,05.

| Modalidade | Jogos | Validação | Prêmios, histórico / uniforme | p pareado | Ganho log médio |
|---|---:|---:|---:|---:|---:|
| Mega-Sena | 4 | 766 | 2 / 1 | 0,5000 | −0,00168 |
| Mega-Sena | 8 | 766 | 1 / 3 | 0,9375 | −0,00168 |
| Quina | 4 | 1.788 | 216 / 209 | 0,3784 | −0,00158 |
| Quina | 8 | 1.788 | 415 / 401 | 0,2709 | −0,00158 |
| +Milionária | 4 | 99 | 32 / 29 | 0,3318 | −0,04900 |
| +Milionária | 8 | 99 | 65 / 62 | 0,3776 | −0,04900 |

Oito jogos da Quina repetem a contagem 415 / 401 já publicada no estudo de viabilidade de lotes maiores, com o mesmo corte. Na +Milionária há 99 concursos de validação, acima do mínimo de 40. Os pesos ficaram desligados pelo valor p acima de 0,05 e pelo ganho logarítmico negativo.

## Benchmark de estratégias

Com quatro jogos por concurso, semente `20261220` e o mesmo corte, nenhuma das oito estratégias ficou significativa depois de Bonferroni, nas três modalidades. O gerador de produção (`tier-weighted`) não se separou de `random-uniform` nesse recorte. Esse resultado descreve o passado medido. Ele não autoriza apresentar o lote exportado como mais preciso que o acaso.

## O que a exportação passa a exigir

Copiar ou compartilhar um lote avulso na web e na extensão só inclui a chance de algum prêmio quando a conferência corrobora o lote. Se a estrutura, a função geradora ou a re-rotulagem falham, o texto declara que a cobertura não foi corroborada e omite o número.

## Limites

- O fechamento com garantia continua na verificação exaustiva de `closureDesigner`, fora desta bateria.
- Android e desktop não receberam esta conferência no texto exportado.
- O contrato de calibração documenta `calibration.yml` e `provenance.yml`, e esses workflows não estão em `.github/workflows` nesta revisão.
- O histórico embutido está atrasado em relação a 20/12/2026. A conferência do lote não corrige esse atraso; o aviso de frescor da exportação continua sendo a declaração desse limite.

## Reprodução

```sh
cd web
npx vitest run src/engine/__tests__/exportCorroboration.test.ts
npx vite-node scripts/export-reliability-study.ts
```

Os números desta execução estão em [resultados.json](resultados.json).
