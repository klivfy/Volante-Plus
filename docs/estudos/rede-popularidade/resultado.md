# Rede neural para a popularidade: resultado

Protocolo no commit `0c5c31b`, antes do download. Código no commit `83cbc18`,
antes da execução. Rodado uma vez, em 30/12/2026.

**Conclusão: a rede não substitui o modelo por dezena.** Ela não passou na
Mega-Sena, e o controle negativo falhou na Quina. O programa não muda.

| Medida no teste | Mega-Sena | Quina |
|---|---|---|
| Concursos de treino / teste | 964 / 414 | 2.369 / 1.016 |
| R² do modelo por dezena (M2) | 0,732 | 0,785 |
| R² da rede | 0,751 | 0,845 |
| Ganho (mínimo 0,02) | 0,0193 | 0,0598 |
| p (limite 0,01) | 0,031 | 0,0001 |
| Critério 1 | não passa | passa |
| Controle positivo | passa | passa |
| Controle negativo: aprovações em 100 (máximo 0) | 0 | **8** |
| Controle negativo: maior ganho | 0,0015 | 0,0224 |

## Leitura

- O critério 1 exigia as duas modalidades. A Mega-Sena ficou logo abaixo do
  mínimo no ganho e longe do limite no p.
- Na Quina, 8 dos 100 controles sem estrutura passaram. O embaralhamento preservou
  a soma dos pesos do M2, que também entra na rede. Uma explicação possível é a
  rede ganhar só por curvar essa soma. Isso não foi testado.
- O ganho real da Quina (0,060) supera o maior dos controles (0,022). É uma pista
  de que a estrutura do jogo importa, não uma confirmação: precisa de protocolo
  novo, com controle corrigido, e de concursos posteriores ao 7.193.

## Detalhes do código que o protocolo não dizia

- O resíduo é dividido pelo desvio padrão do treino antes do ajuste.
- O decaimento entra no gradiente como `10 × valor / número de concursos`.
- O valor escolhido foi 1, o maior da lista, em todos os ajustes reais e nos
  controles positivos. Um valor maior poderia ser melhor. Não foi tentado.

## Limites

Uma só fonte de dados. O trecho de teste se sobrepõe ao do estudo de 23/12/2026.
Nada aqui muda a chance de acertar.

## Reproduzir

`OMP_NUM_THREADS=1 python3 rede.py <pasta>`, com `megasena.json` e `quina.json` da
API (cerca de 25 minutos em 4 núcleos).
