# É possível prever o próximo sorteio com o histórico do Volante+?

**Nestes dados, o modelo uniforme previu melhor o resultado completo das três modalidades.** Avaliamos 5.297 concursos fora do período usado para escolher as dezenas fixas. Testamos tanto a persistência quanto a reversão de dois possíveis sinais: a frequência histórica e os números do último concurso elegível. Na +Milionária, avaliamos conjuntamente dezenas e trevos. As previsões se referem a combinações sem ordem.

## Quanto o modelo acertou

| Modalidade | Concursos avaliados | Ganho médio em bits por concurso | Variação da probabilidade atribuída ao resultado¹ | Maior evidência E (alerta em 60) |
|---|---:|---:|---:|---:|
| Mega-Sena | 1.532 | −0,01972 | −1,36% | 2,36 |
| Quina | 3.568 | −0,01323 | −0,91% | 1,93 |
| +Milionária | 197 | −0,02692 | −1,85% | 1,35 |

¹ Média geométrica da razão entre a probabilidade atribuída pela previsão e pela referência uniforme, menos um. Na Mega-Sena, por exemplo, a previsão atribuiu ao resultado que saiu cerca de 98,64% da probabilidade atribuída pela referência, em média geométrica. Esse percentual mede qualidade da distribuição preditiva. Uma taxa de bilhetes premiados exigiria contar apostas e aplicar cada faixa oficial.

Também medimos um palpite que a aplicação poderia efetivamente emitir: um bilhete simples por modalidade, formado pelos números mais frequentes do treino e mantido fixo até o fim. Para a +Milionária, o bilhete inclui os dois trevos mais frequentes.

| Urna | Acertos médios do bilhete por concurso | Média sob sorteio uniforme | Intervalo para a diferença em acertos por concurso² |
|---|---:|---:|---:|
| Mega-Sena | 0,6005 | 0,6000 | [−0,0435; +0,0446] |
| Quina | 0,3251 | 0,3125 | [−0,0098; +0,0350] |
| +Milionária, dezenas | 0,7005 | 0,7200 | [−0,1607; +0,1217] |
| +Milionária, trevos | 0,6548 | 0,6667 | [−0,1216; +0,0979] |

² Intervalos simultâneos aproximados de 95% sob independência entre concursos, calculados no fim da amostra. O pequeno ganho observado na Quina também é compatível com flutuação aleatória. A +Milionária apresenta a maior incerteza por ter apenas 197 concursos de avaliação. O bilhete fixo teve zero acertos integrais nas três modalidades. Mesmo sob uniformidade, a soma das quantidades esperadas de acertos integrais nos 5.297 concursos era apenas 0,00018. Contar jackpots nesse histórico teria pouquíssimo poder de discriminação.

## Por que o histórico precisaria conter um sinal real

Se cada resultado válido do próximo sorteio tem a mesma chance **condicional a tudo que já era conhecido**, escolher o bilhete por qualquer regra baseada nesse passado dá exatamente a chance de uma combinação. Isso vale inclusive para uma regra muito complexa ou para uma busca que percorra todas as combinações antes de escolher uma. A demonstração é curta: fixe o passado e a aleatoriedade interna do gerador. O bilhete que ele vai emitir fica determinado. O sorteio uniforme ainda atribui exatamente 1/|Ω| a esse bilhete.

Assim, a chance de prêmio principal por aposta simples sob essa hipótese é **1 em 50.063.860** na Mega-Sena, **1 em 24.040.016** na Quina e **1 em 238.360.500** na +Milionária. Aumentar o número de bilhetes distintos altera a cobertura. Para ganhar capacidade preditiva por bilhete seria preciso encontrar e reproduzir uma informação anterior ao sorteio que mudasse essa distribuição. O teste investigou duas famílias de informação e quatro direções por urna. Outros mecanismos continuam em aberto. [Modelo de cobertura de carteiras](../cobertura/estudo.md)

## Sensibilidade e controles

O simulador usou uma urna de três elementos dentre sete e uma semente fixa. No cenário uniforme o processo não disparou em 800 concursos de avaliação. No cenário com um grupo persistentemente favorecido pelo fator 4/3 por elemento marcado, o primeiro alerta saiu no **161º concurso de avaliação** (561º no total). A implementação também passou por conferência da normalização, enumeração direta de um exemplo com duas urnas e verificação do corte temporal. Esse ensaio positivo demonstra capacidade de detectar um mecanismo especificado.

Como diagnóstico adicional, calculamos por convolução a probabilidade de terminar uma janela de 200 concursos com E ≥ 60 quando **o verdadeiro grupo favorecido já é conhecido**, o fator é exatamente 4/3 e o teste usa apenas a alternativa correta. Os valores foram **55,9%** na Mega-Sena, **26,7%** na Quina, **63,6%** nas dezenas da +Milionária e **35,1%** nos trevos. Esses números são específicos a cada urna e cenário. A mistura real precisa aprender onde está o sinal. O histórico também não contém metadados confiáveis por máquina ou conjunto de bolas. O experimento não permite excluir vieses menores ou descontínuos.

## Decisão para a aplicação e continuidade

Os resultados sustentam usar no gerador a **cobertura combinatória a orçamento fixo** e apresentar a probabilidade da faixa que o usuário escolheu. Por exemplo, quatro bilhetes simples com a alocação ótima já estudada para a +Milionária cobrem 78.632.720 de 238.360.500 resultados com **algum prêmio** (32,9890%). Os mesmos quatro bilhetes cobrem **quatro** resultados com prêmio principal. Os resultados preditivos desta rodada não justificam mudar os pesos de produção.

O avaliador já aceita históricos ampliados para uma janela de até 200 concursos elegíveis de cada modalidade, com datas a partir de **10/12/2026**. Com a base atual, o contador começa em zero. O protocolo especifica o modelo, a regra de atualização e o limiar antes de incorporar novos resultados. Aos 200 concursos, o limiar E ≥ 60 já exige ganho geométrico de pelo menos **2,068%**. Mesmo um sinal que atravesse esse limiar exigirá conferência da fonte, replicação independente e comparação de bilhetes de mesmo custo antes de qualquer mudança no aplicativo. Um estudo com protocolo publicado antecipadamente é mais informativo que reanalisar este mesmo histórico.

Uma linha pouco explorada para uma próxima campanha é testar **mudanças de regime por equipamento**, caso existam identificadores públicos de máquina e lote de bolas. Seria preciso registrar quando esse identificador passou a ser conhecido, ajustar o modelo apenas com concursos anteriores da mesma configuração e recorrer à referência uniforme para equipamentos novos. Se o identificador só for divulgado depois de fecharem as apostas, ele serve à auditoria física e não a uma sugestão feita ao usuário naquele concurso.

## Dados e reprodução

A base congelada pertence ao commit `d254065`. Os cortes finais são os concursos 3.063, 7.149 e 393. Na avaliação da Quina foram excluídos os concursos 3.873, 3.933, 4.318, 4.466, 4.657, 4.907 e 5.383 por compartilharem a data do concurso anterior. No treino da Quina há também uma inversão de data entre 379 e 380. Os dois entram apenas na contagem estática daquele período, inteiro anterior à avaliação. Na verificação offline, o espelho versionado coincidiu em 2.797, 7.149 e 199 registros comparados, respectivamente. A procedência é de terceiros. Não houve nova conferência integral diretamente com a CAIXA. [Origem do histórico](../../historico.md)

Execute na raiz do repositório com Python 3.10 ou superior. Os relatórios JSON vão para a saída padrão. A opção `--dados DIRETORIO` aceita os três arquivos JSON no formato do projeto, com validação do prefixo por SHA-256.

```sh
python3 -B -m unittest discover -s docs/estudos/previsibilidade -v
python3 docs/estudos/previsibilidade/avaliar.py
python3 docs/estudos/previsibilidade/avaliar.py --futuro
```

[Protocolo, modelo matemático e referências](protocolo.md) · [Avaliador](avaliar.py) · [Testes independentes](test_avaliar.py)
