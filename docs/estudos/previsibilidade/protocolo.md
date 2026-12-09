# Protocolo de previsão do resultado completo, versão 1

Data de definição: 09/12/2026. A pergunta é se informações disponíveis antes de um concurso melhoram a distribuição de probabilidade atribuída ao seu resultado completo. O histórico de terceiros do Volante+ já serviu a outros estudos. Esta primeira execução é retrospectiva. Os mesmos parâmetros ficam especificados para uma avaliação futura.

## Hipóteses

Na referência, cada subconjunto de tamanho K dentre N tem probabilidade 1/C(N,K), os concursos são independentes e as duas urnas da +Milionária também são independentes. Para K dezenas escolhidas por qualquer função do passado, a chance de acerto integral condicional ao passado continua sendo 1/C(N,K). Na +Milionária, multiplicam-se as probabilidades das duas urnas. Para g bilhetes simples distintos a chance do prêmio principal é g dividida pelo número de resultados completos.

O experimento procura duas formas de desvio. Um grupo A contém os K números mais frequentes no treino, com desempate pelo menor número. Esse grupo fica **fixo** em toda a avaliação. Outro grupo contém os números do último concurso elegível. Para cada grupo, há uma alternativa que favorece os seus elementos e outra que os desfavorece. Para um resultado S com h elementos de A, cada alternativa atribui

    Q(S | A, θ) = θ^h / Z
    Z = soma de C(K,j) C(N−K,K−j) θ^j, para j viáveis.

Fixamos θ em 4/3 ou 3/4. Trocar um elemento de fora de A por um de dentro multiplica por θ a probabilidade da combinação. Cada alternativa distribui exatamente uma unidade de probabilidade pelo espaço de resultados, sem exigir que se enumerem todos. No modelo uniforme θ = 1.

## Comparação e margem de erro

- Na Mega-Sena e na Quina a previsão é uma mistura com pesos iniciais iguais das quatro alternativas. Na +Milionária, cada urna admite essas quatro e a referência uniforme. São 24 pares de modelos com pesos iguais após retirar o par uniforme–uniforme. Isso permite sinal em apenas uma urna. Cada componente da mistura conjunta supõe independência entre urnas dada a informação anterior. O modelo não explora associações específicas entre uma dezena e um trevo.
- Para cada componente, multiplicar a cada concurso a razão entre sua probabilidade para o resultado observado e a probabilidade uniforme. A média desses produtos é a evidência acumulada E. Isso equivale a prever o próximo concurso com os pesos atualizados exclusivamente pelos **resultados já avaliados**. Registrar o maior E (incluindo o início em 1), o E final, o primeiro cruzamento e o ganho médio em bits por concurso, log₂(E final)/n. Um valor positivo significa que o resultado observado recebeu mais probabilidade em média geométrica.
- Sob a referência, cada razão tem esperança condicional 1. A média dos produtos é um martingal não negativo que começa em 1. Pela desigualdade de Ville, a chance de alguma vez alcançar 60 é no máximo 1/60 por modalidade. A união das três dá no máximo 5% de chance de algum alarme falso numa campanha especificada antecipadamente, ainda que se consulte o acumulado várias vezes. Este limite controla alarmes de pesquisa. A chance de errar um palpite depende do tamanho do espaço de resultados.
- Critério de interesse prático escolhido para este estudo: no fechamento em 200 concursos elegíveis **futuros por modalidade**, exigir E final ≥ 60 e ganho médio de pelo menos log₂(1,01) bits, equivalente a 1% de ganho relativo em probabilidade geométrica. Um cruzamento anterior é um alerta para conferir dados. Publicar o desempenho mesmo quando negativo. Antes de propor integração ao gerador, exigir confirmação em outra janela especificada previamente e ganho no objetivo do usuário com o mesmo número de bilhetes. A pontuação de uma distribuição e os acertos do bilhete emitido medem coisas diferentes.
- Como diagnóstico diretamente legível em um bilhete simples, acompanhar também o jogo formado pelos grupos fixos do treino. Registrar acertos integrais e média de acertos por urna versus K²/N. Para a diferença de médias usar média ± z × desvio amostral/√n, com z = Φ⁻¹(1−0,05/8). São quatro intervalos simultâneos de aproximadamente 95% por Bonferroni sob concursos independentes e aproximação normal. As dezenas de um concurso contam como uma observação conjunta. Esses intervalos não são válidos para paradas opcionais.

## Dados e cortes

1. Usar o histórico empacotado no commit `d254065`, verificando integridade dos três arquivos, sequência dos identificadores desde 1, data ISO, cardinalidade, faixa e unicidade. O treino retrospectivo usa os primeiros 1.531 concursos da Mega-Sena, 3.574 da Quina e 196 da +Milionária. Reservar para avaliação até os concursos 3.063, 7.149 e 393, respectivamente.
2. O primeiro concurso avaliado precisa ter data posterior a todas as datas do treino. Percorrer em ordem de concurso, considerando para a avaliação apenas a primeira observação com data estritamente posterior à última data aceita. Concursos empatados ou retroativos ficam registrados como exclusões e não atualizam o modelo. No treino estático todos os concursos anteriores ao corte entram na contagem. Para obter a primeira referência móvel, usar o último concurso de treino por identificador.
3. Para avaliação futura, congelar o ranking usando todo o acervo original e reiniciar a evidência em 1. Exigir um arquivo completo com prefixo idêntico ao histórico congelado. Resultados entre o fim do acervo e 09/12/2026 inclusive podem atualizar o último concurso conhecido, mas não pontuam. Pontuar no máximo os primeiros 200 concursos elegíveis por modalidade com data **posterior a 09/12/2026**. Manter as regras de calendário. Uma correção no prefixo exige reconciliação documentada e outra versão. Para uma confirmação pública, registrar o protocolo e os hashes com carimbo de tempo antes de incorporar resultados futuros.
4. Antes de interpretar dados históricos, verificar a normalização por enumeração numa urna pequena, o cálculo da mistura conjunta e o teste com uma urna simulada de viés conhecido. Rodar um painel uniforme como controle de funcionamento. Uma simulação isolada não estima a taxa geral de falsos alarmes. Divergências na implementação suspendem a interpretação.

## Fontes metodológicas consultadas

A lei de Fisher para a hipergeométrica não central dá a normalização do número de acertos no grupo A. A probabilidade de uma combinação individual usa apenas θ^h no numerador, pois o fator combinatório já conta quantas combinações têm h acertos. [Documentação matemática do SciPy](https://github.com/scipy/scipy/blob/main/doc/source/tutorial/stats/discrete_nchypergeom_fisher.rst)

A abordagem de inferência uniforme no tempo usa martingais e explicita como controlar o erro ao inspecionar resultados sucessivamente. [Howard et al., referências e implementação dos autores](https://github.com/gostevehoward/confseq) · [Time-uniform, nonparametric, nonasymptotic confidence sequences](https://doi.org/10.1214/20-AOS1991)

O conector da Exa estava indisponível e a consulta ao seu serviço MCP retornou HTTP 403 no ambiente. As fontes acima foram localizadas diretamente. [Documentação oficial do serviço Exa](https://github.com/exa-labs/exa-mcp-server)
