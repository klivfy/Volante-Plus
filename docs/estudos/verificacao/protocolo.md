# Verificação de sorteios e seleção oportunista de padrões

Protocolo v1, escrito para os arquivos históricos da revisão a05c833. O acervo já foi utilizado em estudos anteriores. O teste é retrospectivo. Um alerta futuro exigirá conferência em outra fonte e replicação prospectiva. A unidade é o concurso ordenado pelo seu número. Os arquivos são históricos locais de terceiros com comparação parcial ao espelho versionado. Nenhuma pessoa ou equipamento é identificado por estes testes.

## Hipóteses e critérios fixados antes da execução

A referência é o sorteio uniforme sem reposição, independente entre concursos e entre as urnas de dezenas e trevos. Usar a primeira metade, arredondada para baixo, para selecionar padrões e a metade restante para confirmá-los. Nenhum reajuste da janela pelos resultados. As quatro séries são Mega-Sena 6/60, Quina 5/80 e as duas urnas da +Milionária, 6/50 e 2/6.

1. **Escolha oportunista de pares.** Em cada série, selecionar o par com maior contagem no primeiro período, desempatar lexicograficamente e congelá-lo. Exibir o p nominal ingênuo da seleção para medir o efeito da divulgação seletiva. Na segunda metade aplicar o teste binomial unilateral de excesso para esse único par, com probabilidade k(k−1)/(N(N−1)). Efeito mínimo para alerta de 20% de excesso relativo sobre a referência na confirmação.
2. **Persistência entre concursos vizinhos.** Em cada série, na segunda metade, contar transições com pelo menos um elemento repetido, excluindo a transição de fronteira. Sob uniformidade, a probabilidade condicional é constante e vale 1−C(N−k,k)/C(N,k) para qualquer resultado anterior. Portanto os indicadores são Bernoulli independentes sob a hipótese de referência. Usar a cauda binomial superior e exigir um excesso mínimo de cinco pontos percentuais.
3. **Associação entre urnas.** Entre as 750 combinações de uma dezena com uma dupla exata de trevos da +Milionária, selecionar a de maior contagem conjunta na primeira metade, com o mesmo desempate. Testar associação positiva na confirmação com a cauda hipergeométrica unilateral do teste exato de Fisher, condicionando às frequências marginais observadas. Exigir razão de chances de pelo menos 2. Informar as contagens mesmo quando pequenas.

Aplicar Bonferroni à família fixa de nove confirmações, com alfa familiar de 5%. Um alerta requer p ≤ 0,05/9 e o efeito mínimo correspondente. As comparações da seleção são ilustrativas e não integram o veredito. Publicar todos os nove resultados. Não usar o par selecionado como sugestão de jogo.

## Controles

Antes do histórico real, avaliar 64 painéis independentes de sorteios uniformes sintéticos de 400 concursos por modalidade, com sementes 20261209 a 20261272. Mais de oito painéis com qualquer alerta suspende a interpretação. Testar também um painel sintético de 1.000 concursos por modalidade com semente 20261309. Neste controle forte, copiar o resultado anterior com probabilidade de 35%. Nos demais concursos favorecer conjuntamente, com probabilidade de 35%, as dezenas 1 e 2 de cada modalidade e a dupla 1–2 nos trevos. Exigir detecção nas nove confirmações. A distorção é aplicada apenas à memória do simulador. Os controles medem o instrumento em cenários definidos e não certificam poder para desvios pequenos.

## Procedência e alcance

Registrar hash dos arquivos, limites dos concursos e conferência offline do projeto. Falhas estruturais de sequência, cardinalidade, faixa ou unicidade invalidam a leitura. O estudo investiga excessos persistentes, repetição e uma forma específica de associação entre urnas. Mudanças de equipamento não documentadas, defeitos transitórios, supressão de ocorrências e mecanismos físicos exigem outros desenhos e dados. Um alerta estatístico abre investigação de registro ou mecanismo e não identifica sua causa.
