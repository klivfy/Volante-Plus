# Rede neural para as dezenas: treino e contagem

Protocolo registrado no commit `8e7e104`. Código no commit `84be973`, antes dos controles.
Controles no commit `8edf65e`, antes do histórico real. Redes treinadas uma vez e publicadas
em **30/12/2026**: só contam concursos sorteados a partir de 31/12/2026.

**Situação: em contagem. Nada muda nos jogos.** O treino não trouxe sinal de que as dezenas
sejam previsíveis.

## Controles, só com históricos sintéticos

| Controle | Mega-Sena | Quina | Exigido |
|---|---|---|---|
| Negativo: alcançaram o limite | 0 de 100 | 0 de 100 | no máximo 5 |
| Positivo: alcançaram o limite | 30 de 30 | 30 de 30 | pelo menos 24 |
| Positivo: concursos até o limite, mediana | 72 | 139 | |
| Vazamento | passou | passou | passar |

Quando existe um padrão como o do controle positivo, a rede o encontra e confirma em poucos
meses de concursos.

## Treino com o histórico real

| | Mega-Sena | Quina |
|---|---|---|
| Redes que superaram o sorteio uniforme no trecho de parada | 1 de 5 | 3 de 5 |
| Maior ganho por concurso, em log | 0,00015 | 0,0018 |
| SHA-256 dos pesos | `1711e440…` | `efaf4c93…` |

O protocolo manda contar quando pelo menos uma rede supera o uniforme, e isso ocorreu nas duas.
Não é indício de previsão: entre os históricos sorteados ao acaso dos controles, 84% na Mega-Sena e
79% na Quina também tiveram pelo menos uma rede assim.

O tamanho do ganho também é o do acaso. Em 40 históricos sorteados ao acaso por modalidade, treinados
depois só para esta comparação (`ganhos_ao_acaso.py`), o maior ganho igualou ou passou o real em 30 na
Mega-Sena e em 5 na Quina. Com o padrão do controle positivo, o ganho médio de uma rede é de 0,047 na
Mega-Sena e 0,032 na Quina.

Para confirmar em 2.000 concursos, a média das redes precisa ganhar cerca de 0,002 por concurso.
O mais provável é a contagem terminar sem confirmação.

## O que acontece agora

- Os pesos ficam em `redes.json`, com o SHA-256 completo, e não mudam.
- A evidência `E` começa em 1 e só pode influir nos jogos se alcançar 60 em até 2.000 concursos,
  todos conferidos com a Caixa. O gerador não tem hoje nenhuma ligação com a rede.
- No programa do Windows, o Placar de previsões mostra a contagem. Ele não mostra as dezenas que a
  rede prefere. O cálculo está em `web/src/engine/evidence/networkEvidence.ts`, conferido com o
  código do estudo pelos casos que `exportar.py` grava.
- A Mega da Virada de 2026, concurso 3.100, será o primeiro da Mega-Sena a contar.

## Detalhes do código que o protocolo não dizia

Decididos antes do histórico real: pesos iniciais normais de He, com a última camada zerada;
decaimento aplicado fora do Adam e só às matrizes; no controle positivo, sorteio sem reposição
com os pesos aplicados bola a bola. Os pesos publicados têm 7 algarismos significativos.

## Reproduzir

`OMP_NUM_THREADS=1 python3 treinar.py --testes` e `--controles` (cerca de 10 minutos em 4
núcleos). `--real` se recusa a rodar de novo enquanto `redes.json` existir.
