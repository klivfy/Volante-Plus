# O que acontece quando se escolhe o padrão depois de olhar os sorteios?

**Origem dos dados.** Este estudo usou o histórico de terceiros embutido no Volante+ até os concursos 3.063 da Mega-Sena, 7.149 da Quina e 393 da +Milionária. O último registro é de 27/09/2026 nas loterias de seis dezenas e de 22/10/2026 na Quina. O verificador offline comparou respectivamente 2.797, 7.149 e 199 registros com o espelho versionado e encontrou zero divergências nos registros comparados. A verificação descreve os arquivos disponíveis. Ela não equivale a uma inspeção dos equipamentos ou da cadeia de custódia.

**Nenhuma das nove verificações atingiu o critério de alerta na segunda metade do histórico.** O contraste mais instrutivo aparece na Mega-Sena. Entre 1.770 pares, 05–33 ocorreu 30 vezes em 1.531 concursos. Se o par tivesse sido especificado antes, o p unilateral seria 0,0000333. Ele foi escolhido justamente por ser o mais frequente. Quando a escolha ficou congelada, apareceu 9 vezes nos 1.532 concursos seguintes, para 12,98 esperadas sob sorteio uniforme.

O protocolo v1 foi registrado no commit `38c6ed1` antes de executar este novo teste no histórico. Os dados já estavam disponíveis e haviam sido usados em estudos anteriores. A verificação é retrospectiva e os limites foram definidos por número de concurso. [Protocolo](protocolo.md)

## Pares que mais se destacaram na seleção

| Série | Pares examinados | Par selecionado | Ocorrências na seleção | Ocorrências na confirmação | Esperadas na confirmação | p unilateral na confirmação |
|---|---:|---|---:|---:|---:|---:|
| Mega-Sena | 1.770 | 05–33 | 30 / 1.531 | 9 / 1.532 | 12,98 | 0,9004 |
| Quina | 3.160 | 11–29 | 25 / 3.574 | 9 / 3.575 | 11,31 | 0,7951 |
| +Milionária, dezenas | 1.225 | 21–22 | 10 / 196 | 3 / 197 | 2,41 | 0,4341 |
| +Milionária, trevos | 15 | 2–5 | 18 / 196 | 13 / 197 | 13,13 | 0,5558 |

Divulgar apenas a coluna de seleção mostra os vencedores de 6.170 comparações. O número de ocorrências da confirmação é o que permite testar a afirmação de persistência. Sob o modelo uniforme, a chance do par pré-escolhido em um concurso é k(k−1)/(N(N−1)), onde k é a quantidade sorteada e N é o tamanho do universo. O protocolo usou p ≤ 0,05/9 e exigiu também um excesso relativo mínimo de 20%.

## Repetição de um concurso para o seguinte

| Série | Transições com alguma repetição | Esperadas sob independência | p unilateral para excesso |
|---|---:|---:|---:|
| Mega-Sena | 731 / 1.531 | 741,18 | 0,7075 |
| Quina | 1.007 / 3.574 | 1.008,07 | 0,5222 |
| +Milionária, dezenas | 108 / 196 | 108,93 | 0,5825 |
| +Milionária, trevos | 112 / 196 | 117,60 | 0,8134 |

O teste verifica se ao menos um elemento do concurso anterior reaparece mais vezes do que o esperado na segunda metade. Nos trevos, a probabilidade normal de alguma repetição é **60%**, mesmo com concursos independentes. A frequência visualmente alta é compatível com um universo de apenas seis trevos. Efeitos que mudem somente a quantidade de elementos repetidos dentro de cada transição podem escapar a esse indicador binário.

## Associação entre as urnas da +Milionária

A seleção percorreu 750 associações entre uma dezena e uma dupla exata de trevos. A dezena 21 acompanhou os trevos 3–6 em seis dos primeiros 196 concursos. Nos 197 seguintes, a dezena saiu 25 vezes e a dupla 12 vezes. Coincidiram **zero** vezes, frente a 1,52 coincidências esperadas dadas essas margens. O teste exato de Fisher para associação positiva retornou p = 1. A amostra admite grande incerteza para eventos dessa raridade.

## O que os controles e o tamanho da amostra permitem dizer

- Em 64 painéis simulados sob independência e uniformidade, **2** tiveram pelo menos um alerta. Em um painel separado com distorção forte e conhecida, as **9 de 9** verificações acusaram o desvio. A injeção combinou cópia de sorteios com favorecimento de pares e dependência entre urnas. Esse controle avalia detecção nesse cenário conjunto.
- Como diagnóstico adicional, calculei a sensibilidade da confirmação dos pares. Mesmo supondo que a seleção encontre o verdadeiro par enviesado e que sua taxa seja 20% superior ao normal em concursos independentes, a chance de disparar o alerta seria **2,78%** na Mega-Sena, **2,14%** na Quina, **0,92%** nas dezenas da +Milionária e **2,62%** nos trevos. Para o tamanho de confirmação disponível, o alerta exigiria respectivamente 24, 22, 8 e 24 ocorrências. A chance de detectar o viés pelo processo completo depende ainda de selecionar o par correto.
- A família de testes examina excessos em pares, persistência de um passo e associação específica entre urnas. A inspeção física, auditoria independente dos registros originais e metadados de máquinas, conjuntos de bolas e substituições responderiam a perguntas diferentes. Datas e regras de corte precisam ser fixadas antes de estudar esses possíveis regimes.

## Consequência para o Volante+

A distribuição dos bilhetes pode ampliar a cobertura de resultados premiados a custo fixo. O sinal selecionado no histórico precisaria se sustentar em outros concursos antes de entrar no gerador. Com os resultados disponíveis, a aplicação pode exibir, para cada hipótese, o número de alternativas procuradas, o corte de confirmação, as ocorrências esperadas e observadas e o poder do teste. Um painel assim tornaria visível o efeito da divulgação seletiva.

A etapa prospectiva pode congelar o protocolo e os candidatos atuais e usar uma janela de concursos posteriores ao último registro de cada modalidade. O horizonte, o tamanho de efeito de interesse e os novos critérios de decisão precisam ser definidos antes de acompanhar essa janela.

[Modelo de cobertura](../cobertura/estudo.md) · [Resultados com hashes e controles](resultados.json) · [Script de reprodução](verificar.py)

Para reproduzir, execute `python3 docs/estudos/verificacao/verificar.py` a partir do repositório. O script executa os controles antes de abrir os arquivos históricos. A opção `--somente-controles` restringe a execução aos dados sintéticos. Para conferir a procedência, execute `node scripts/provenance-check.mjs --offline --no-save` com as dependências web instaladas.
