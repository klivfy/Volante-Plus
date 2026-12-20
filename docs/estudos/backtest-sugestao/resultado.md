# O backtesting pode tornar a sugestão mais eficaz?

**Nesta medição, ligar o ranking do backtesting ao gerador não aumentou a chance de prêmio do lote sugerido nas três modalidades.** A chance de algum prêmio ficou determinada pela estrutura do lote e pela quantidade de jogos. Ampliar simulações deixou o ranking mais repetível. Ampliar jogos aumentou a cobertura. Nenhuma dessas ampliações fez o histórico prever o concurso seguinte.

O protocolo v1 está em [protocolo.md](protocolo.md), commitado em `a22ff4a` antes desta execução. O histórico embutido é de terceiros: Mega-Sena até o concurso 3.063 (27/09/2026), +Milionária até o 393 (27/09/2026) e Quina até o 7.149 (22/10/2026). A execução é retrospectiva. Em 20/12/2026 esse seed está atrasado em relação aos concursos posteriores a essas datas. Os controles passaram: 48 painéis uniformes tiveram zero alarmes, o viés injetado na Mega-Sena foi detectado (média de acertos 0,8425 contra 0,4288 da referência uniforme) e a re-rotulagem preservou a cobertura.

## O que a tela de sugestões usa hoje

A home calcula ou lê o desempenho das dezenas e mostra essa evidência. Na geração de jogos avulsos, `suggestCoveredBatch` só recebe esse desempenho quando o cache é manual, isto é, depois de "Usar estes dados para gerar jogos". Com o cache automático, a sugestão gera candidatos com pesos uniformes. Os pesos históricos só entrariam se a validação temporal passasse no critério já fixado. Nas três modalidades, essa validação manteve os pesos desligados.

O botão do backtesting altera as dezenas que o gerador favorece. Nos 20 lotes de cada caminho, a chance exata de algum prêmio permaneceu a mesma, porque os jogos saíram com dezenas disjuntas:

| Modalidade | Chance exata com 4 jogos | Sugestão padrão, taxa média de concursos premiados | Sugestão com dados do backtesting | Referência uniforme em lote fixo |
|---|---:|---:|---:|---:|
| Mega-Sena | 0,17410% | 0,1697% | 0,0979% | 0,2023% |
| Quina | 11,52372% | 11,2528% | 11,7030% | 11,5240% |
| +Milionária | 32,98899% | 32,4242% | 30,6061% | 31,4646% |

Cada taxa média usa 20 sementes e o lote fixo gerado no corte de 75%, conferido contra a validação. Na Mega-Sena, 766 concursos produzem cerca de um concurso premiado esperado por lote; a taxa realizada de uma semente oscilou entre 0 e 0,522%. Na Quina a taxa da sugestão padrão ficou entre 9,40% e 12,98%. Na +Milionária, entre 25,25% e 42,42%. Essa oscilação é o tamanho da amostra, não um ganho do ranking.

A média de acertos de dezenas também ficou junto da média hipergeométrica: 0,600 na Mega-Sena, 0,3125 na Quina e 0,720 nas dezenas da +Milionária.

| Modalidade | Esperado | Sugestão padrão | Sugestão manual | Backtesting de produção, 4 jogos | Referência uniforme do backtesting |
|---|---:|---:|---:|---:|---:|
| Mega-Sena | 0,6000 | 0,5994 | 0,6127 | 0,6224 | 0,6113 |
| Quina | 0,3125 | 0,3112 | 0,3146 | 0,3139 | 0,3115 |
| +Milionária | 0,7200 | 0,7062 | 0,6941 | 0,6540 | 0,7399 |

O backtesting da +Milionária ficou abaixo do esperado. O erro-padrão da média por concurso nessa janela é 0,0298, e o menor desvio detectável com poder 80% é 0,0835. A janela tem 99 concursos.

## A validação que já governa os pesos

No mesmo corte, a comparação pareada já usada pela sugestão não habilitou os pesos históricos.

| Modalidade | Validação | Prêmios, histórico / uniforme | p pareado | Ganho log médio | Pesos habilitados |
|---|---:|---:|---:|---:|---|
| Mega-Sena | 766 | 2 / 1 | 0,5000 | −0,00168 | não |
| Quina | 1.788 | 216 / 209 | 0,3784 | −0,00158 | não |
| +Milionária | 99 | 32 / 29 | 0,3318 | −0,04900 | não |

Esses números repetem o corte já publicado no estudo de confiabilidade da exportação. O ganho logarítmico negativo diz que o modelo de frequência atribuiu menos probabilidade aos resultados completos do que a referência uniforme.

## Ampliar a carga do backtesting

### Mais jogos por concurso

A comparação pareada regenerou os dois lados com a mesma semente e contou concursos em que só um lado premiou. O teste é unilateral para vantagem do gerador de produção.

| Modalidade | Jogos | Concursos premiados, produção / uniforme | Só produção | Só uniforme | p |
|---|---:|---:|---:|---:|---:|
| Mega-Sena | 2 | 0 / 1 | 0 | 1 | 1,0000 |
| Mega-Sena | 4 | 2 / 1 | 2 | 1 | 0,5000 |
| Mega-Sena | 8 | 0 / 3 | 0 | 3 | 1,0000 |
| Quina | 2 | 105 / 105 | 98 | 98 | 0,5285 |
| Quina | 4 | 223 / 195 | 191 | 163 | 0,0756 |
| Quina | 8 | 407 / 431 | 291 | 315 | 0,8451 |
| +Milionária | 2 | 21 / 17 | 16 | 12 | 0,2858 |
| +Milionária | 4 | 36 / 32 | 28 | 24 | 0,3389 |
| +Milionária | 8 | 52 / 58 | 21 | 27 | 0,8438 |

Nenhuma linha passou no critério pré-registrado, que exigia vantagem nas três modalidades pelo critério já usado para habilitar pesos. A Quina com 4 jogos é a menor p da tabela e continua acima de 0,05. São nove comparações; escolher a menor depois de vê-las não cria uma vantagem replicada.

Uma execução isolada do backtesting da +Milionária com 4 jogos e a semente `20261225` marcou 47 concursos premiados na referência uniforme, contra 24 no relatório de produção com outra semente. Em 20 outras sementes, a referência uniforme ficou entre 24 e 39 concursos, com média 30,8. A chance exata de 4 jogos é 32,99%, cerca de 33 concursos em 99. A diferença de uma semente não descreve o gerador.

Passar de 2 para 8 jogos aumentou a taxa de concursos premiados porque aumentou a cobertura. Na execução pareada da Quina, a referência uniforme foi de 105 para 431 concursos. Na +Milionária, de 17 para 58. Na Mega-Sena a janela continua curta demais para essa taxa rara: os concursos premiados permaneceram entre 0 e 3.

### Mais simulações por dezena

Sem a componente simulada, o tier superior é o mesmo em todas as sementes. Com simulação, a sobreposição média do tier superior entre sementes vizinhas sobe quando as rodadas aumentam.

| Rodadas | Mega-Sena | Quina | +Milionária |
|---:|---:|---:|---:|
| 0 | 1,000 | 1,000 | 1,000 |
| 50 | 0,799 | 0,868 | 0,842 |
| 200 | 0,887 | 0,913 | 0,842 |
| 1000 | 0,921 | 0,957 | 0,867 |

O padrão do aplicativo é 200. Mil rodadas tornam o ranking mais estável. Estabilidade mede repetição do instrumento. Não mede acerto do próximo sorteio. A componente simulada existe justamente para impedir que frequências parecidas pareçam um ranking fixo.

### Janela de validação

Com 4 jogos, o erro-padrão da média de acertos por concurso foi 0,0104 na Mega-Sena, 0,0057 na Quina e 0,0298 na +Milionária. A +Milionária é a modalidade em que ampliar a janela mais reduz a incerteza, e essa ampliação depende de concursos novos. Recontar o mesmo histórico com outro corte não substitui essa janela.

## Por que o ranking não muda a chance da aposta

Fixado o passado, o gerador emite um lote determinado. Se o sorteio seguinte é uniforme, cada combinação válida desse lote continua com a mesma chance. Trocar as dezenas pelo ranking do backtesting troca os resultados cobertos e preserva a quantidade coberta quando os jogos são disjuntos. A medição desta campanha encontrou essa igualdade na chance exata dos 20 lotes de cada modalidade.

O que aumenta a chance de algum prêmio, com preço fixo por bilhete simples, é a quantidade de bilhetes distintos e a ausência de sobreposição, já medidas no [estudo de cobertura](../cobertura/estudo.md). O backtesting continua útil para outra pergunta: se o gerador que a tela usa reproduz, fora da amostra, a média de acertos e a taxa de prêmio compatíveis com o sorteio uniforme, e se algum método passou no Módulo B. Nesta base, o Módulo B e a validação de pesos não aprovaram vantagem.

## Ligação que os dados sustentam

A ligação eficaz entre as duas telas é de procedimento e de leitura.

1. A sugestão padrão da web pode passar a gerar com o mesmo `BACKTEST_TIERS` que o backtesting mede, para o relatório descrever o gerador que o usuário recebe. Isso alinha as plataformas com o Android, que já gera a partir do desempenho. A chance do lote disjunto permanece a da cobertura.
2. A tela de sugestões pode mostrar, no mesmo painel do lote, o corte, a média de acertos contra a esperada, os concursos premiados, o veredito da validação de pesos e a declaração de que esse veredito não habilita alegação preditiva.
3. "Usar estes dados" pode continuar escolhendo as dezenas da janela que o usuário mediu, com o aviso de que a cobertura não muda por essa escolha.
4. A carga confiável a ampliar é a janela de validação com histórico em dia, o concurso como unidade da incerteza, e a quantidade de jogos quando o objetivo é cobertura. Aumentar simulações serve à estabilidade do relatório.

Fica fora dessa ligação qualquer regra que escolha o corte, a semente ou a quantidade de jogos depois de ver qual combinação premiou mais nesta validação.

## Limites

- O histórico é de terceiros e, nesta revisão, termina antes de 20/12/2026.
- A +Milionária tem 99 concursos de validação. Taxas de prêmio nessa janela oscilam vários pontos percentuais entre sementes.
- A comparação pareada das cargas reconstrói as performances com semente própria. Ela não reproduz byte a byte o fluxo interno de `runBacktest`, que compartilha um único gerador entre análise e sorteio.
- Android e desktop não foram reexecutados nesta campanha. A diferença de caminho descrita aqui foi lida no código da web e do Android.
- Estudos anteriores do mesmo histórico já tinham medido previsibilidade, cobertura e a validação de pesos. Esta campanha acrescenta a comparação direta entre o caminho padrão da sugestão, o caminho manual do backtesting e a ampliação da carga.

## Reprodução

```sh
cd web
npx vite-node scripts/backtest-suggestion-study.ts
```

Os números estão em [resultados.json](resultados.json). O script executa os controles antes do histórico.
