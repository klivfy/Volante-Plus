# Modelo de cobertura máxima por concurso

Estudo do Volante+ no commit `a05c833`. O objetivo escolhido é maximizar a probabilidade de ao menos um prêmio em um concurso, com um orçamento fixo em bilhetes simples de uma modalidade. O cenário principal usa de dois a quatro bilhetes, faixa do gerador web. O estudo também calcula lotes maiores. As probabilidades pressupõem sorteios uniformes das combinações válidas e, na +Milionária, independência entre dezenas e trevos. Os preços de referência vêm de `web/src/engine/prizeRules.ts`.

## 1. O problema que o modelo resolve

Seja Ω o conjunto dos resultados completos de um concurso. Para cada bilhete j e resultado ω, a regra oficial representada no projeto define um indicador A(ω,j), igual a 1 se o bilhete recebe algum prêmio. Para um lote L, a função de cobertura é

    C(L) = soma em ω de 1{existe j em L com A(ω,j) = 1}
    P(algum prêmio no lote) = C(L) / |Ω|.

A formulação geral usa uma variável binária x(j) para selecionar cada bilhete e uma variável y(ω) para indicar cobertura. Maximiza-se a soma de y(ω), com y(ω) ≤ soma de A(ω,j) x(j) e soma de preço(j) x(j) ≤ orçamento. A mesma formulação aceita uma faixa-alvo ou um catálogo limitado de bilhetes ao redefinir A ou os candidatos. A matriz completa seria enorme. A construção combinatória abaixo resolve exatamente os casos estudados sem materializá-la.

As entradas são a modalidade, o objetivo e o valor disponível. O preço é R$ 6 por bilhete simples na Mega-Sena e +Milionária e R$ 3 na Quina, conforme o checkout. Com custo unitário c e orçamento B, cabem g = piso(B/c) bilhetes. Uma sobra inferior a c não amplia o lote. Sem orçamento ou limite de bilhetes, a cobertura total tem a solução trivial de incluir todas as combinações.

## 2. Por que a construção pode usar grupos disjuntos

Suponha que um bilhete A compartilhe a dezena x com outro bilhete e que exista uma dezena y ausente do lote inteiro. Em A, substitua x por y. Fixe os trevos sorteados, quando houver. Para cada jogo, receber algum prêmio é uma condição crescente no número de dezenas certas.

Os resultados que contêm x e y juntos, ou nenhum dos dois, mantêm os acertos. Emparelhe cada resultado que contém só x com aquele em que x foi trocado por y. Antes da troca no bilhete, A tem seu melhor desempenho no lado x. Os demais bilhetes também cobrem pelo menos tanto no lado x quanto no lado y, pois nenhum deles contém y. Ao trocar x por y em A, a cobertura de A se desloca para o lado menos coberto. Se o par perde cobertura no lado x, então A era indispensável ali, e os outros jogos tampouco cobriam o lado y. Nesse caso A cobre o lado y depois da troca. Logo a quantidade de resultados cobertos no par nunca diminui.

Cada troca acrescenta uma dezena distinta ao lote. Enquanto g × k ≤ N, onde k é o tamanho do bilhete e N é o universo, pode-se repetir o procedimento até que todos os bilhetes fiquem disjuntos. **Existe, portanto, um ótimo global com dezenas disjuntas**, inclusive quando admitimos como concorrentes todos os lotes simples com sobreposição. Pode haver outros ótimos. A prova vale para a métrica “algum prêmio” e para as regras monotônicas nas dezenas usadas aqui.

Isso permite resolver exatamente todos os tamanhos de 1 a 10 na Mega-Sena, de 1 a 16 na Quina e de 1 a 8 na +Milionária. Acima desses limites, a sobreposição é obrigatória. A formulação de cobertura continua válida, mas o programa deste estudo só certifica os tamanhos indicados.

## 3. Contagem exata

Para g bilhetes de k dezenas disjuntos em um universo de N, seja K o número de dezenas sorteadas. Nos bilhetes simples estudados, K = k. Defina l(i) como o máximo de acertos com que o bilhete i ainda fica sem prêmio. A quantidade de sorteios de dezenas que deixam o lote inteiro sem prêmio é o coeficiente

    [z^K] (1+z)^(N−gk) × produto em i de (soma para h de 0 a l(i) de C(k,h) z^h).

O primeiro fator escolhe as dezenas fora de todos os bilhetes. Cada outro fator escolhe as dezenas de um bilhete até seu limite de perda. A restrição de grau seleciona exatamente K dezenas. Na Mega-Sena l(i)=3 para todos. Na Quina l(i)=1.

Na +Milionária o resultado completo tem C(50,6) × C(6,2) = 238.360.500 possibilidades. Para cada uma das 15 duplas sorteáveis, o limite é 1 para um bilhete que acertou algum trevo e 3 para um que errou ambos. Basta saber quantos bilhetes estão em cada grupo. Somamos as perdas das 15 condições e subtraímos esse total de 238.360.500. O otimizador percorre todos os multiconjuntos de g duplas, inclusive repetidas. Por simetria dos blocos de seis dezenas, permutar os bilhetes preserva o valor. A busca avalia C(14+g,g) configurações. São 3.060 para quatro jogos e 116.280 para sete.

## 4. Resultados por concurso

| Bilhetes simples | Mega-Sena, quadra ou mais | Quina, duque ou mais | +Milionária, qualquer faixa |
|---:|---:|---:|---:|
| 1 | 0,04352% | 2,92585% | 8,77961% |
| 2 | 0,08705% | 5,82176% | 17,25316% |
| 3 | 0,13057% | 8,68771% | 25,42063% |
| 4 | 0,17410% | 11,52372% | 32,98899% |
| 5 | 0,21762% | 14,32977% | 40,25836% |
| 6 | 0,26115% | 17,10588% | 47,23299% |
| 7 | 0,30467% | 19,85203% | 53,62832% |
| 8 | 0,34820% | 22,56824% | 59,73458% |

**Comparação de mesmo custo.** Com R$ 24, cabem quatro bilhetes da Mega-Sena, oito da Quina ou quatro da +Milionária. As coberturas são respectivamente 0,17410%, 22,56824% e 32,98899%. Os oito jogos da Quina são um cenário do modelo além do seletor atual da web. O valor e a distribuição dos prêmios variam entre modalidades.

**Na +Milionária, sete é a quantidade mínima de bilhetes simples para ultrapassar 50% de chance de algum prêmio.** Seis bilhetes cobrem no máximo 112.584.780 resultados. Sete cobrem 127.828.735, frente a 238.360.500 possíveis. O custo de referência passa de R$ 36 para R$ 42. O indicador conta um lote como premiado mesmo que o valor recebido seja menor que o gasto. O exemplo de sete bilhetes em `resultados.json` é uma realização concreta desse máximo.

**Prêmio principal.** Para g bilhetes simples distintos, cada bilhete cobre exatamente um resultado principal. A probabilidade é g/|Ω|. Com quatro jogos, isso dá 4/50.063.860 na Mega-Sena, 4/24.040.016 na Quina e 4/238.360.500 na +Milionária. Na +Milionária com sete jogos é 7/238.360.500, ou uma chance em cerca de 34 milhões. A escolha de trevos que maximiza a cobertura das faixas menores não altera essa conta.

## 5. Exemplo para os quatro jogos do aplicativo

Na +Milionária, distribua quaisquer 24 dezenas distintas em quatro grupos de seis. Uma alocação ótima de trevos é 1–2, 1–3, 4–5 e 4–6. É possível permutar os rótulos dos trevos, as dezenas e a ordem dos bilhetes. O cálculo cobre 78.632.720 resultados completos. O estudo anterior mediu 32,7285% de cobertura exata média nos lotes concretos do gerador atual. A construção proposta atinge 32,9890%, acréscimo de aproximadamente 0,26 ponto percentual sobre aquela amostra no mesmo custo.

A Mega-Sena e a Quina já usam dezenas disjuntas no fluxo web de jogos avulsos. Nesse regime a geometria atual já maximiza o objetivo escolhido. Um ranking histórico pode mudar as dezenas exibidas, mas sob sorteio uniforme qualquer permutação delas preserva a contagem. No gerador Kotlin, conferir a disjunção real antes de exibir os valores do modelo.

## 6. Quando o objetivo é um fechamento

Um fechamento escolhe um conjunto S de v dezenas e cobre todos os seus subconjuntos de tamanho t com bilhetes. A garantia é condicional a o sorteio conter pelo menos t dezenas de S. A probabilidade dessa condição é a soma, para h ≥ t, de C(v,h) C(N−v,K−h)/C(N,K), tomando apenas termos válidos.

**Exemplo de mesmo custo.** Na Mega-Sena, fixe sete dezenas e construa cinco bilhetes de seis, cada qual omitindo uma das cinco primeiras dezenas do conjunto. Qualquer grupo de quatro dezenas deixa pelo menos uma das cinco omitidas de fora. Logo algum bilhete contém as quatro. Nesse desenho há quadra ou mais exatamente quando pelo menos quatro das sete dezenas escolhidas saem. A chance incondicional é 49.350/50.063.860 = 0,09857%. Com cinco bilhetes disjuntos pelo mesmo preço, a cobertura global sobe para 108.950/50.063.860 = 0,21762%. O fechamento entrega uma garantia específica sobre as sete marcadas. Essa escolha só corresponde ao objetivo quando o usuário pede essa garantia.

## 7. Como reproduzir e aplicar

O arquivo `modelo.py` usa a biblioteca padrão do Python. O argumento de orçamento aceita reais inteiros. A semente apenas permuta rótulos para gerar uma realização legível. A contagem de sorteios favoráveis é inteira. O arquivo `resultados.json` traz numeradores, denominadores e exemplos para todos os 34 pares de modalidade e tamanho estudados.

```sh
python modelo.py maismilionaria --jogos 4 --semente 20261209
python modelo.py maismilionaria --orcamento 42 --semente 20261209
python modelo.py quina --orcamento 24
```

Comparei as probabilidades dos lotes de um a quatro jogos com `concreteBatchOdds` do Volante+ nas três modalidades. As 12 diferenças absolutas ficaram abaixo de 10⁻¹². Um segundo programa, `conferir.cpp`, percorreu todas as 15.890.700 combinações de dezenas da +Milionária e contou, para cada uma, quais das 15 duplas premiam. Ele reproduziu exatamente os numeradores e denominadores dos oito lotes ótimos publicados, de um a oito bilhetes. Para usá-lo, compile com C++20 e forneça uma linha por bilhete contendo seis dezenas e dois trevos. A saída traz a contagem favorável e a contagem total.

## 8. Aplicação no gerador

Os geradores web e Kotlin reservam cada dezena para um único jogo quando há dezenas elegíveis suficientes para o lote inteiro. Na +Milionária econômica, eles usam o arranjo de trevos obtido pela busca exata para a quantidade de jogos. Os pesos históricos influenciam os rótulos sorteados dentro desse arranjo. Permutar esses rótulos preserva a cobertura.

A prévia web usa o mesmo arranjo do gerador. O painel recalcula a probabilidade a partir dos bilhetes entregues. Os testes da +Milionária comparam essa probabilidade com os numeradores de `resultados.json` e exercitam o caso em que as dezenas elegíveis só comportam um jogo.
