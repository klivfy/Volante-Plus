# Teste contra o acaso na CPU e na GPU: contrato

Este documento define o cálculo do teste contra o acaso da Análise Avançada. Ele basta para escrever duas implementações, uma em TypeScript e outra em WGSL, que devolvem os mesmos inteiros, bit a bit.

O teste pergunta se os pesos medidos no histórico levaram a mais acertos, ou a menos, do que os mesmos pesos distribuídos ao acaso entre as dezenas. Ele não prevê sorteios. Mais repetições reduzem a margem de erro do valor p. Não aumentam a chance de acertar nem a capacidade do teste de enxergar um desvio pequeno, que depende do número de concursos.

O protocolo para o histórico real está em [estudos/teste-contra-o-acaso/protocolo.md](estudos/teste-contra-o-acaso/protocolo.md).

## 1. Decisões

| Assunto | Decisão | Motivo |
|---|---|---|
| Aritmética | Inteiros de 32 bits, módulo 2^32 | WGSL não tem `f64` nem `u64` |
| Pesos das dezenas | `round(peso × 2^24)`, mínimo 1 | A soma de 80 pesos fica abaixo de 2^31 |
| Pesos de popularidade | `round(peso × 100.000)`, com sinal | Os pesos publicados têm 5 casas: a conversão é exata |
| Gerador aleatório | `xoshiro128++`, estado inicial por `pcg4d` | Só somas, deslocamentos e multiplicação de 32 bits |
| Semente | Um fluxo por par (repetição, concurso) | Qualquer trecho de uma repetição pode ser calculado em qualquer lugar |
| Permutação dos rótulos | Só em TypeScript, enviada pronta à GPU | Custa quase nada e evita uma segunda implementação |
| Jogos por concurso | 5 | Melhor equilíbrio entre 2 e 8 nos históricos sintéticos (seção 10) |
| Repetições | De 1.000 a 100.000, conforme a velocidade do computador | Seção 8 |
| Modalidades | Mega-Sena e Quina | Seção 9 |
| Alfa | 5% no conjunto, 2,5% por modalidade | Duas modalidades testadas |
| Rótulo do resultado | `p ≤ 0,025` | Com o centro da seção 5, o erro fica em até 2,5% para qualquer número de repetições |

A semente por concurso amplia a ideia de semente por repetição. Ela depende só da semente base, da repetição e do concurso. Sem ela, fatiar uma repetição exigiria guardar o estado do gerador entre envios à GPU.

## 2. Entrada do núcleo

`KernelProblem` é um objeto simples, copiável por `postMessage`:

| Campo | Tipo | Conteúdo |
|---|---|---|
| `seed` | u32 | Semente base |
| `universe` (N) | número | 60 ou 80 |
| `picks` (K) | número | 6 ou 5 |
| `games` (G) | número | Jogos por concurso, de 1 a 8, com `G × K ≤ N` |
| `contests` (M) | número | Concursos da validação |
| `candidates` (C) | número | `PAYOUT_CANDIDATES`, hoje 12 |
| `topCut`, `midCut` | número | Primeira posição do segundo e do terceiro tier |
| `topThreshold`, `midThreshold` | u32 | Limiares do sorteio do tier |
| `prizeMask` | u32 | Bit `h` ligado quando `h` acertos premiam |
| `weights` | `Uint32Array(N)` | Peso inteiro por posição do ranking |
| `observedLabels` | `Uint32Array(N)` | Dezena menos 1 em cada posição do ranking |
| `popularity` | `Int32Array(N)` | Popularidade inteira por dezena menos 1 |
| `draws` | `Uint32Array(4 × M)` | Máscara de cada concurso |

Regras de montagem:

1. **Ranking e tiers.** Vêm de `tiersOf`, em `gameGenerator.ts`, que passa a ser exportada. Concatene os tiers na ordem devolvida. A posição 0 é o primeiro item do primeiro tier. `topCut` é o tamanho do primeiro tier e `midCut` é a soma dos dois primeiros. Com tier único (pesos iguais), `topCut = midCut = N` e todos os pesos valem `2^24`.
2. **Peso.** `max(1, Math.round(max(0, peso) × 16777216))`. Recuse peso não finito, peso acima de 1 e lista que não cubra as dezenas de 1 a N uma vez cada.
3. **Limiares.** `Math.ceil(TOP_TIER_SHARE × 2^32)` e `Math.ceil((TOP_TIER_SHARE + MID_TIER_SHARE) × 2^32)`. Valem 3006477108 e 3865470567. O arredondamento para cima torna `u < limiar` igual a `u / 2^32 < 0,7` do gerador atual.
4. **Prêmio.** `prizeMask` sai de `classifyHits`. Vale 112 na Mega-Sena e 60 na Quina.
5. **Sorteios.** Para o concurso `c`, na ordem da validação a partir de 0, a dezena `d` liga o bit `(d − 1) & 31` da palavra `4c + ((d − 1) >> 5)`. As palavras que sobram ficam em 0.

O mínimo de 1 no peso dispensa o caso especial de tier com soma zero. Uma dezena de peso zero passa a ter chance da ordem de 1 em 10 milhões por escolha enquanto houver outras no tier. Quando só restam dezenas de peso zero, a escolha é uniforme, como hoje.

### Erro da conversão

- Peso: até 2^-25 por dezena.
- Mapeamento da roleta: até 2^-32 de probabilidade por dezena.
- Popularidade: nenhum. Todos os pesos publicados viram inteiros exatos.

O gerador de produção alimentado com os mesmos números aleatórios devolveu o mesmo lote em 199.994 de 200.000 concursos sintéticos, com 2, 5 e 8 jogos. Nos outros 6, dois jogos candidatos tinham exatamente a mesma popularidade, e a soma em ponto flutuante desempatou pelo arredondamento.

## 3. Aleatoriedade

Todas as operações são módulo 2^32. `>>` é deslocamento sem sinal. Em TypeScript, use `Math.imul`, `| 0` e `>>> 0`.

```text
rotl(x, k) = (x << k) | (x >> (32 - k))

pcg4d(x, y, z, w):
  v = (x, y, z, w) * 1664525 + 1013904223      # em cada componente
  v.x += v.y * v.w
  v.y += v.z * v.x                             # nesta ordem, com os valores já atualizados
  v.z += v.x * v.y
  v.w += v.y * v.z
  v = v ^ (v >> 16)                            # em cada componente
  v.x += v.y * v.w
  v.y += v.z * v.x
  v.z += v.x * v.y
  v.w += v.y * v.z
  devolve v

stream(seed, repeticao, concurso, dominio):
  (s0, s1, s2, s3) = pcg4d(seed, repeticao, concurso, dominio)

next():                                        # xoshiro128++
  r = rotl(s0 + s3, 7) + s0
  t = s1 << 9
  s2 ^= s0
  s3 ^= s1
  s1 ^= s2
  s0 ^= s3
  s2 ^= t
  s3 = rotl(s3, 11)
  devolve r

mulhi(a, b):                                   # 32 bits altos de a * b
  ah = a >> 16; al = a & 65535
  bh = b >> 16; bl = b & 65535
  ll = al * bl; lh = al * bh; hl = ah * bl; hh = ah * bh
  meio = (ll >> 16) + (lh & 65535) + (hl & 65535)
  devolve hh + (lh >> 16) + (hl >> 16) + (meio >> 16)
```

Domínios: `1` para a permutação, com `concurso = 0`, e `2` para os jogos.

`pcg4d` é uma bijeção. Pares diferentes de repetição e concurso nunca recebem o mesmo estado. O estado nulo, proibido no `xoshiro128++`, só sai da entrada `(634785765, 634785765, 634785765, 634785765)`. Como o domínio é 1 ou 2, ele não ocorre.

`mulhi(next(), n)` mapeia para `0..n-1` sem rejeição. Cada valor tem erro de probabilidade menor que 2^-32.

Em TypeScript, com `b < 2^31`, a forma abaixo é exata e mais rápida:

```ts
Math.floor((a * (b >>> 16) + Math.floor((a * (b & 0xffff)) / 65536)) / 65536)
```

`Math.floor((a * b) / 2 ** 32)` está errado: o produto passa de 2^53.

## 4. Núcleo

### Rótulos de uma repetição

A repetição 0 é a observada, com os pesos nas dezenas de origem. As repetições 1 a R trocam os rótulos.

```text
labels(repeticao):
  se repeticao == 0: devolve observedLabels
  L = [0, 1, ..., N-1]
  inicia stream(seed, repeticao, 0, 1)
  para j de N-1 até 1:
    x = mulhi(next(), j + 1)
    troca L[j] com L[x]
  devolve L
```

`L[posição do ranking]` é a dezena menos 1. A popularidade acompanha a dezena, não a posição.

### Um concurso

```text
concurso(repeticao, L, c):
  inicia stream(seed, repeticao, c, 2)
  usadas = {}                                  # posições do ranking usadas no lote
  acertos = 0; premiadas = 0; premiou = 0; d = 0

  para g de 0 até G-1:
    para k de 0 até C-1:
      cand = []; pop = 0
      para i de 0 até K-1:
        u = next()                             # sempre dois números por dezena
        v = next()
        t = 0 se u < topThreshold; senão 1 se u < midThreshold; senão 2
        enquanto o tier t não tem posição livre: t = (t + 1) mod 3
        total = soma de weights das posições livres do tier t
        r = mulhi(v, total)
        a = primeira posição livre do tier t, em ordem crescente,
            cuja soma acumulada de pesos, com ela incluída, é maior que r
        cand.acrescenta(a)
        pop += popularity[L[a]]
        d = d * 31 + r + a
      se k == 0 ou pop < melhorPop:            # empate mantém a primeira candidata
        melhorPop = pop; melhor = cand
    d = d * 31 + melhorPop                     # i32 lido como u32
    usadas += melhor

    h = quantas posições a de melhor têm o bit L[a] ligado em draws[c]
    acertos += h
    se bit h de prizeMask: premiadas += 1; premiou = 1

  devolve (acertos, premiadas, premiou, 1, d)
```

"Livre" quer dizer fora de `usadas` e fora de `cand`. As dezenas de candidatas rejeitadas voltam a ficar livres. Mudar de tier não consome número aleatório. `total` nunca é zero, porque `G × K ≤ N`.

### Resultado de uma repetição

São 5 inteiros `u32`, somados sobre os concursos módulo 2^32:

| Posição | Conteúdo |
|---|---|
| 0 | Acertos |
| 1 | Apostas premiadas |
| 2 | Concursos com ao menos uma aposta premiada |
| 3 | Concursos calculados. Precisa ser igual a M |
| 4 | Assinatura: soma dos `d` de cada concurso |

A soma não depende da ordem. A assinatura existe porque acertos e prêmios escondem erros raros. No protótipo, retirar o vai-um de `mulhi` não mudou nenhum total em 192 repetições. Com a assinatura, o erro apareceu em todos os casos com pesos reais.

### Vetores de conferência

Fluxos com semente 20261230:

| Repetição, concurso, domínio | Estado inicial | Quatro primeiras saídas |
|---|---|---|
| 1, 0, 1 | 2373857239, 3909681906, 884069369, 603590574 | 1235088047, 1133614074, 2179816695, 1856515964 |
| 0, 0, 2 | 2651805413, 1494094063, 777645227, 689891321 | 892257864, 3662306221, 1700912530, 1076095284 |
| 19999, 774, 2 | 404713440, 310733986, 277621692, 1684551756 | 1542686238, 1003068922, 2904114843, 1585144112 |

`mulhi(4294967295, 1342177280) = 1342177279`, `mulhi(3000000000, 1234567890) = 862335709`, `mulhi(65536, 65535) = 0`.

Núcleo completo: semente 20261230, G = 5, sorteios de `honestHistory(modalidade, 100, 20261231)`, cortes de `tierCuts(N)`, `weights[i] = 16777216 − 150000 × i`, `observedLabels[i] = (7 × i + 3) mod N`, popularidade publicada.

| Modalidade | Repetição | Acertos | Premiadas | Concursos premiados | Concursos | Assinatura |
|---|---:|---:|---:|---:|---:|---:|
| Mega-Sena | 0 | 320 | 0 | 0 | 100 | 2172169310 |
| Mega-Sena | 1 | 311 | 0 | 0 | 100 | 2874218916 |
| Mega-Sena | 2 | 306 | 0 | 0 | 100 | 778918756 |
| Mega-Sena | 3 | 305 | 0 | 0 | 100 | 3918108184 |
| Mega-Sena | 19999 | 316 | 0 | 0 | 100 | 3551735426 |
| Quina | 0 | 152 | 10 | 10 | 100 | 945782051 |
| Quina | 1 | 143 | 16 | 15 | 100 | 3714628937 |
| Quina | 2 | 158 | 12 | 11 | 100 | 3047424590 |
| Quina | 3 | 148 | 10 | 10 | 100 | 1505845623 |
| Quina | 19999 | 146 | 13 | 13 | 100 | 2043298009 |

Para depurar, o lote do concurso 0 na ordem de sorteio:

- Mega-Sena, repetição 0: `49 53 16 7 46 30`, `32 37 31 38 60 39`, `55 27 14 52 57 24`, `35 26 56 11 18 28`, `42 59 10 21 58 22`.
- Quina, repetição 0: `51 50 32 26 16`, `46 74 57 30 41`, `40 72 69 78 48`, `53 3 71 64 67`, `23 38 33 75 66`.
- Dez primeiros rótulos da repetição 1: `10 25 36 49 37 7 50 55 23 16` na Mega-Sena e `24 75 11 70 77 1 5 71 53 61` na Quina. São dezenas menos 1.

Duas versões em TypeScript, uma literal e outra rápida, e uma em WGSL, executada no Chromium com adaptador por software, devolveram esses valores.

## 5. Estatística

- `T0` é o total de acertos da repetição 0. `T1..TR` são os das permutadas. `S = T0 + T1 + ... + TR`.
- Média por jogo: `T / (M × G)`.
- Valor p bicaudal: `(1 + k) / (R + 1)`, em que `k` conta as permutadas com `|Ti × (R + 1) − S| ≥ |T0 × (R + 1) − S|`.
- Margem da simulação: `wilsonInterval95(k, R)`, de `statUtils.ts`.
- `acima-do-nulo` se `p ≤ 0,025` e `T0 × (R + 1) > S`. `abaixo-do-nulo` se `p ≤ 0,025` e for menor. Nos outros casos, `consistente-com-o-acaso`.
- O valor p da quantidade de apostas premiadas usa a mesma conta com a posição 1. Ele é informativo e não muda o rótulo.

Tudo cabe em inteiros abaixo de 2^53. O resultado não depende da ordem em que as repetições terminam.

**Mudança em `empiricalTwoSidedPValue`.** Hoje o centro é a média só das permutadas. O valor observado fica fora do próprio centro, e isso o faz parecer mais distante do que é. Com 39 repetições e alfa de 2,5%, o protótipo mediu 3,3% de alarmes na Mega-Sena. O centro passa a incluir o observado, o que torna as R + 1 cópias tratadas do mesmo modo. A diferença é desprezível com 20.000 repetições. A função continua única e no mesmo arquivo. Os testes atuais dela passam com a conta nova. Atualize o comentário que hoje diz "O centro é a MÉDIA DAS RÉPLICAS".

**O que o teste enxerga.** A repetição 0 é uma única geração de jogos. Cerca de 0,019 acerto por jogo na Mega-Sena (3,1% da média de 0,600) e 0,011 na Quina (3,4% da média de 0,3125) é a diferença que chega ao limite de 2,5%, com 775 e 1.798 concursos de validação. Desvios menores passam sem alarme. Por isso, "consistente com o acaso" não prova que o sorteio é perfeito.

O valor p também muda com a semente, porque os jogos da repetição 0 mudam. A semente é fixa e a tela não permite trocá-la.

## 6. Princípio V: uma regra, duas execuções

O gerador de produção usa ponto flutuante, segue a mesma ordem de contas do Kotlin e não roda na GPU. O núcleo inteiro é uma segunda execução da mesma regra. Ela é aceita com três condições:

1. **Constantes e tiers têm uma fonte.** O núcleo importa `tiersOf`, `PAYOUT_CANDIDATES`, `TOP_TIER_SHARE`, `MID_TIER_SHARE`, `POPULARITY_MODELS`, `classifyHits` e `lotteryRules`. Nenhum desses valores é digitado de novo, nem no WGSL.
2. **O teste de reprodução passa.** Para cada concurso, `createBatchGenerator` recebe um `RandomSource` em que `nextFloat()` devolve `next() / 2^32` do fluxo (repetição, concurso, 2). As dezenas de cada jogo precisam ser iguais às do núcleo.
3. **`simulateValidation` não muda.** Ela continua sendo o gerador do backtesting.

Aceite do teste de reprodução: 20.000 concursos por modalidade, G = 5, pesos sem empate. Todo lote é idêntico ou a primeira diferença é um empate exato de popularidade inteira. No máximo 10 concursos por modalidade podem cair no segundo caso. Pesos empatados precisam ficar fora, porque o ranking desempata pela dezena e a permutação muda essa ordem. Basta subtrair `i × 1e-6` do peso da posição `i`. `nextInt` deve lançar erro no teste.

`runNullCalibration` continua como está, com o gerador de produção, e serve de referência nos testes. Nenhuma tela a usa. A tela usa o núcleo inteiro, e as duas compartilham `empiricalTwoSidedPValue`.

O gerador não muda, então `shared/` e os testes dourados com Kotlin também não.

## 7. GPU

### Fatias

Uma repetição da Quina tem cerca de 1.800 concursos de validação. Uma linha de execução da GPU é muito mais lenta que um núcleo de CPU, e uma repetição inteira em uma linha passaria de 0,2 s. Por isso cada invocação calcula um **bloco de 4 concursos** de uma repetição.

- `blocos = ceil(M / 4)`.
- A unidade `n` do lote é a repetição `floor(n / blocos)` do lote e o bloco `n mod blocos`.
- Um lote é um conjunto de repetições seguidas. Um envio calcula um trecho de unidades `[unitStart, unitEnd)`.
- Cada invocação soma os 5 inteiros na sua repetição com `atomicAdd`.
- O resultado é lido uma vez, no fim do lote.

### Dados

Grupo 0, `@workgroup_size(64)`, dentro dos limites padrão do WebGPU. Nenhum recurso opcional é pedido.

| Binding | Tipo | Conteúdo |
|---|---|---|
| 0 | `uniform` | 16 palavras `u32`, na ordem abaixo |
| 1 | `storage, read`, `array<u32>` | `weights` |
| 2 | `storage, read`, `array<i32>` | `popularity` |
| 3 | `storage, read`, `array<vec4<u32>>` | `draws`, um `vec4` por concurso |
| 4 | `storage, read`, `array<u32>` | Rótulos: 80 palavras por repetição do lote |
| 5 | `storage, read_write`, `array<atomic<u32>>` | 5 totais por repetição do lote |

Ordem do `uniform`: `seed`, `firstReplicate`, `contests`, `blockContests`, `blocksPerReplicate`, `unitStart`, `unitEnd`, `universe`, `picks`, `games`, `candidates`, `prizeMask`, `topCut`, `midCut`, `topThreshold`, `midThreshold`.

A invocação com `unitStart + global_invocation_id.x ≥ unitEnd` termina sem somar. O último bloco para em M. Os totais são zerados com `clearBuffer` no início do lote.

O shader não calcula a permutação. Ele recebe os rótulos de `replicateLabels`. As variáveis locais sugeridas são os pesos livres (peso 0 na posição ocupada), a soma livre de cada tier e as posições escolhidas. A roleta vira `cum = w[a]; while (cum <= r) { a++; cum += w[a]; }`, a partir do início do tier.

### Tamanho do envio

- Alvo de 60 ms por envio e teto de 200 ms. O alvo menor deixa a GPU livre para desenhar a tela.
- Um envio por vez. O tempo vai de `queue.submit` até `queue.onSubmittedWorkDone()`.
- Primeiro envio: 64 unidades.
- Depois de cada envio com duração `t` ms: `unidades × min(2, max(0,25, 60 / t))`, arredondado para baixo a múltiplo de 64, entre 64 e 65.535 × 64. `unidades` é o tamanho vigente. A sobra do fim do lote, menor que ele, pode reduzi-lo, mas não aumentá-lo: ela termina rápido por ser pequena. O valor continua no lote seguinte.
- Envio de 64 unidades acima de 200 ms, ou qualquer envio acima de 1 s: desligue a GPU.
- Sem resposta em 5 s: trate como dispositivo perdido.

### Início

1. `navigator.gpu` ausente, `requestAdapter({ powerPreference: 'high-performance' })` nulo ou adaptador por software (`adapter.info.isFallbackAdapter`): sem GPU. Só o teste automatizado aceita adaptador por software. `requestAdapter` sem resposta em 5 s também conta como sem GPU.
2. `requestDevice()`, `createComputePipelineAsync` com limite de 15 s, e escopos de erro `validation` e `out-of-memory`.
3. **Conferência inicial.** As repetições 0 a 3, com todos os concursos e os pesos reais da execução. Os 20 inteiros precisam ser iguais aos da CPU.

A CPU começa antes disso e não espera pela GPU.

## 8. Divisão do trabalho

O worker da Análise Avançada coordena. Ele prepara o problema, calcula as repetições 0 a 3 e abre a fila com as seguintes, em ordem crescente. A repetição 0 não entra em `k`. As de 1 a R entram.

- **CPU.** `partsFor(draws.length, núcleos)` workers filhos do mesmo arquivo, no máximo 8. Cada pedido leva 4 repetições. O filho continua vivo entre pedidos. Se não puder criar worker dentro de worker, o coordenador calcula uma repetição por vez e devolve o controle entre elas.
- **GPU.** O coordenador envia. O primeiro lote tem 16 repetições. Os seguintes miram 1,5 s, até o dobro do anterior, no máximo 256 e no máximo a metade do que falta, sempre com pelo menos 1.
- **Fila.** Entrega primeiro os trechos devolvidos. Guarda a origem de cada resultado, CPU ou GPU.
- **Auditoria.** A CPU refaz a primeira repetição de cada lote da GPU e compara os 5 inteiros. A posição 3 das demais precisa ser M.

### Volta para a CPU

| Situação | O que acontece |
|---|---|
| Sem adaptador | Só na CPU, com o alvo que ela alcança |
| Falha ao criar dispositivo ou shader, ou nenhum motor devolvido | GPU desligada. O alvo segue a regra abaixo |
| Conferência inicial diferente | GPU desligada. As repetições 0 a 3 da CPU valem |
| Erro, tempo esgotado ou dispositivo perdido | O lote em andamento volta à fila. Os lotes concluídos e auditados valem |
| Auditoria diferente ou contagem de concursos errada | Todos os resultados da GPU nesta execução são descartados e voltam à fila |
| Worker da CPU falha | O pedido dele volta à fila. Se nenhum restar, o coordenador calcula |

Na divergência durante o cálculo, os lotes anteriores também saem, porque não há como saber quando a GPU começou a errar. É a única situação em que trabalho concluído se perde.

### Quantas repetições

A quantidade segue a velocidade do computador, medida no início de cada execução. Regras em `PACE`, em `nullTestQueue.ts`:

1. A execução começa sem alvo, até o máximo de 100.000. A medição dura 4 s, contados depois que a GPU passa na conferência inicial ou é descartada. Todos os motores precisam ter entregado ao menos um pedido.
2. O alvo é a maior quantidade entre 1.000, 2.000, 5.000, 10.000, 20.000, 50.000 e 100.000 que cabe em 60 s na velocidade medida. O mínimo é 1.000, mesmo que passe do tempo. O que a fila já entregou também conta.
3. Se a GPU parar depois disso, o alvo cai para o que a CPU alcança sozinha, sem perder o que já foi entregue. Na divergência, em que tudo da GPU é refeito, vale só o que a CPU alcança.
4. Aos 120 s, a execução termina só o que já foi entregue, com o mínimo de 1.000.

O alvo só diminui e depende só do tempo, nunca do valor p parcial. A tela não mostra o valor p antes do fim. A repetição `k` é a mesma em qualquer computador: quem calcula menos usa as primeiras.

A velocidade medida, e não o nome da placa, define o alvo. Assim ele acompanha também a bateria e os outros programas abertos. O estudo registrado não usa esta regra: ele tem 20.000 repetições fixas.

Para p = 0,025, a margem de 95% é de ±0,97 ponto com 1.000 repetições, ±0,43 com 5.000, ±0,22 com 20.000 e ±0,10 com 100.000.

Tempos do protótipo, em um núcleo de servidor: 11 ms por repetição na Mega-Sena e 22 ms na Quina, com os tamanhos atuais. `simulateValidation` levou 51 ms e 108 ms. Com o ganho de 2,8 vezes que 7 workers deram em um PC de referência, 5.000 repetições da Quina levam perto de 40 s e 20.000 levam perto de 3 minutos. A medição em GPU física está na seção 13.

## 9. +Milionária

Fica fora. A popularidade dela vem de `unpopularity.ts`, que usa somas em ponto flutuante, alinhamento no volante e progressão aritmética. Os trevos exigiriam mais um gerador e mais um arranjo no núcleo. A validação teria cerca de 100 concursos, pouco para enxergar algo além de um desvio grande.

A tela mostra, no lugar do botão: "Este teste ainda não cobre a +Milionária. Ela tem poucos concursos, e o cálculo precisaria incluir os trevos." `supportsNullTest` decide. O núcleo recusa a modalidade com `RangeError`.

## 10. Critérios de aceite

Só históricos sintéticos. A semente do núcleo, a da análise e a primeira do histórico são 20261230. A validação é o último quarto do histórico, e G = 5.

### Teste 1: chance exata

Pesos iguais, de `analyzeBacktest([], modalidade)`, com o problema montado direto por `buildKernelProblem`. O `z` compara o total com o valor exato. As variâncias são exatas: a dos acertos é a de `chanceMeanRange`, e a das apostas premiadas inclui a chance de dois jogos premiarem juntos, por `batchAnyPrizeProbability`.

| Caso | Concursos × repetições | O que prova |
|---|---|---|
| A: popularidade zerada | 200 × 500 | Jogos uniformes contra sorteios fixos |
| B: popularidade publicada | 100.000 × 1 (repetição 0) | A escolha entre 12 candidatas não muda a chance |

Sorteios: `honestHistory(modalidade, M, 20261231)`. **Aceite: `|z| ≤ 4`** em acertos, apostas premiadas e concursos premiados, nas duas modalidades. A chance de falha por sorte é de cerca de 1 em 1.300 nas 12 comparações.

Resultado do protótipo:

| Modalidade e caso | Acertos | Apostas premiadas | Concursos premiados | Maior `\|z\|` |
|---|---:|---:|---:|---:|
| Mega-Sena A | 300.181 (300.000) | 234 (217,6) | 234 (217,6) | 1,11 |
| Mega-Sena B | 300.581 (300.000) | 211 (217,6) | 211 (217,6) | 1,57 |
| Quina A | 156.117 (156.250) | 14.702 (14.629,3) | 14.386 (14.329,8) | 0,64 |
| Quina B | 156.064 (156.250) | 14.524 (14.629,3) | 14.237 (14.329,8) | 0,92 |

Entre parênteses, o esperado exato. Os totais são reprodutíveis e podem ser fixados no teste. A folga de 4 desvios equivale a 0,5% dos acertos na Mega-Sena e 3,1% dos prêmios na Quina, mas a 27% dos prêmios na Mega-Sena, que são raros.

No caso A a popularidade precisa ser zero. Com ela ligada, os jogos preferem dezenas menos apostadas, e a taxa contra um conjunto fixo de sorteios se afasta da teórica sem que haja erro.

### Teste 2: controle negativo

Históricos de 400 concursos por `honestHistory`, com 39 repetições. O menor valor p possível é 1/40, igual ao alfa. O erro nominal é 2,5%, e os empates só o reduzem.

| Onde | Históricos | Aceite |
|---|---:|---|
| Teste de unidade, Mega-Sena | 300 | Limite superior de Wilson ≤ 7,5% |
| Contrato de calibração, por modalidade | 2.000 | Limite superior de Wilson ≤ 4,5% e taxa ≥ 1,5% |

Resultado do protótipo, com 5 jogos:

| Modalidade | Históricos | Alarmes | Taxa | Wilson 95% |
|---|---:|---:|---:|---|
| Mega-Sena | 2.000 | 58 | 2,9% | [2,3; 3,7] |
| Quina | 2.000 | 50 | 2,5% | [1,9; 3,3] |
| Mega-Sena, outras sementes | 6.000 | 153 | 2,6% | [2,2; 3,0] |

As duas primeiras linhas usam os históricos de semente `20261230 + i`. Nos 300 primeiros, foram 5 alarmes na Mega-Sena e 1 na Quina. Com essas sementes, a implementação final deve repetir essas contagens. O contrato de calibração usa a semente base dele e terá outras.

O piso de 1,5% impede que um teste que nunca acusa nada passe.

O contrato de calibração ganha `nullTest (Mega-Sena)` e `nullTest (Quina)` em `catalog.ts`, com `alpha: 0.025` e `smoke: false`, os adaptadores em `runner.ts` e as linhas em `calibration-contract.md`. O gate semanal fica cerca de 5 minutos mais longo.

### Teste 3: controle positivo

Sorteio sequencial sem reposição em que as dezenas 1 a 6 têm peso maior que as outras, no treino e na validação.

| Onde | Desvio | Tamanho | Históricos e repetições | Aceite |
|---|---|---|---|---|
| Teste de unidade | Peso 8 | 400 concursos | 30 e 39 | Pelo menos 28 `acima-do-nulo` por modalidade |
| Antes da publicação | Peso 3 | 3.099 (Mega-Sena) e 7.192 (Quina) | 100 e 199 | Pelo menos 95 `acima-do-nulo` por modalidade |

Nenhum pode sair `abaixo-do-nulo`.

Resultado do protótipo, em 100 históricos por linha:

| Desvio nas dezenas 1 a 6 | Tamanho | Mega-Sena | Quina |
|---|---|---:|---:|
| Peso 8 | 400 concursos, 39 repetições | 100 | 100 |
| Peso 3 | Atual, 199 repetições | 100 | 100 |
| Peso 2 | Atual, 199 repetições | 91 | 67 |
| Peso 1,5 | Atual, 199 repetições | 35 | 23 |
| Todas as dezenas com desvio aleatório de 7% | Atual, 199 repetições | 25 | 33 |

O teste encontra desvios grandes. Um desvio de 7% por dezena, do tamanho estimado na Mega-Sena pelo estudo de previsibilidade, passa sem alarme em cerca de 3 de cada 4 históricos.

A escolha de 5 jogos veio dessas simulações, antes de qualquer uso no histórico real. Com 8 jogos, a Mega-Sena usa 48 das 60 dezenas, e o teste perdeu desvios grandes: 10 de 20 com peso 3. Com 2 jogos, a detecção cai nos desvios médios.

### Paridade e falhas

- **CPU contra vetores.** Tabela da seção 4, em `vitest`.
- **CPU contra GPU.** Playwright com `--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader`. Mega-Sena e Quina, G = 2, 5 e 8, pesos reais e pesos iguais, M que não seja múltiplo de 4, primeira repetição diferente de 0. Os 5 inteiros precisam ser iguais em todas. O pacote do teste afrouxa só os limites de tempo de `nullTestGpu.ts`, que um adaptador por software pode estourar.
- **Worker publicado.** O arquivo do build, com histórico sintético, termina com e sem GPU por software. O resultado é igual ao de `runNullTest` com as mesmas repetições.
- **O teste de paridade reprova.** Retire o vai-um de `mulhi` no WGSL. Com pesos medidos, a comparação precisa falhar.
- **Fatias.** O mesmo lote com envios de 64 unidades e de tamanho adaptado dá os mesmos totais.
- **Fila com motores falsos.** GPU que falha no início, no meio e na auditoria, e worker de CPU que falha. O resultado final é idêntico ao da execução só na CPU com o mesmo número de repetições.

## 11. Arquivos e interfaces

```ts
// web/src/engine/integerKernel.ts: puro, sem UI, Node ou WebGPU
export interface KernelProblem {
  seed: number; universe: number; picks: number; games: number; contests: number;
  candidates: number; topCut: number; midCut: number;
  topThreshold: number; midThreshold: number; prizeMask: number;
  weights: Uint32Array; observedLabels: Uint32Array;
  popularity: Int32Array; draws: Uint32Array;
}
/** Inteiros por repetição: acertos, apostas premiadas, concursos premiados, concursos, assinatura. */
export const RESULT_WORDS = 5;
export function buildKernelProblem(input: {
  lottery: Lottery; performances: NumberPerformance[]; validationDraws: Draw[];
  gamesPerContest: number; seed: number;
}): KernelProblem;                                    // RangeError nas entradas inválidas
export function multiplyHigh(a: number, b: number): number;
export function kernelStream(seed: number, replicate: number, contest: number, domain: 1 | 2): () => number;
export function replicateLabels(problem: KernelProblem, replicate: number): Uint32Array;
/** Mesma função interna de runReplicates; devolve as dezenas de cada jogo. Usada nos testes. */
export function contestGames(problem: KernelProblem, replicate: number, contest: number): number[][];
/** Repetições first..first+count-1, com RESULT_WORDS inteiros cada. */
export function runReplicates(problem: KernelProblem, first: number, count: number): Uint32Array;

// web/src/engine/integerKernelWgsl.ts: puro
export const KERNEL_WGSL: string;
export const LABEL_STRIDE = 80;
export const BLOCK_CONTESTS = 4;
export function kernelUniforms(
  problem: KernelProblem, firstReplicate: number, unitStart: number, unitEnd: number,
): Uint32Array;                                       // 16 palavras, na ordem da seção 7

// web/src/engine/nullTest.ts: puro
export const NULL_TEST = {
  seed: 20261230, gamesPerContest: 5, trainingShare: 0.75, analysisRounds: 200,
  replicates: 20_000, minDraws: 400, familyAlpha: 0.05,
} as const;
export const NULL_TEST_LOTTERIES: readonly Lottery[]; // Mega-Sena e Quina
export const NULL_TEST_ALPHA: number;                 // familyAlpha / NULL_TEST_LOTTERIES.length
export function supportsNullTest(lottery: Lottery): boolean;
export interface NullTestPlan {
  lottery: Lottery; problem: KernelProblem;
  trainingDraws: number; validationDraws: number; cutoffDate: string; lastContest: number;
}
export function planNullTest(lottery: Lottery, draws: Draw[], seed?: number): NullTestPlan;
export interface NullTestResult {
  lottery: Lottery; replicates: number; gamesPerContest: number;
  trainingDraws: number; validationDraws: number; cutoffDate: string; lastContest: number;
  observedMeanHits: number; expectedMeanHits: number;
  nullMeanHits: { mean: number; stdDeviation: number };
  pValue: number; pValueInterval: { lower: number; upper: number };
  observedPrizeRate: number; nullPrizeRate: { mean: number; stdDeviation: number };
  prizePValue: number; alpha: number;
  verdict: 'consistente-com-o-acaso' | 'acima-do-nulo' | 'abaixo-do-nulo';
}
/** totals tem as repetições 0..R, em ordem. */
export function summarizeNullTest(plan: NullTestPlan, totals: Uint32Array): NullTestResult;
/** Tudo na CPU, em uma thread. Testes, calibração e estudo. */
export function runNullTest(lottery: Lottery, draws: Draw[], options?: { replicates?: number; seed?: number }): NullTestResult;

// web/src/workers/nullTestQueue.ts: puro, testável com motores falsos
export interface ReplicateEngine {
  readonly kind: 'cpu' | 'gpu';
  run(first: number, count: number): Promise<Uint32Array>;
  close(): void;
}
export interface NullTestProgress { completed: number; target: number | null; gpu: boolean }
export interface NullTestExecution {
  gpuAvailable: boolean; gpuReplicates: number;
  gpuStopped: null | 'inicio' | 'conferencia' | 'erro' | 'auditoria' | 'lenta';
}
/** O motor da GPU lança este erro quando um envio passa do tempo: vira `gpuStopped: 'lenta'`. */
export class SlowGpuError extends Error {}
export const MAX_GPU_BATCH = 256;
export function runReplicateQueue(options: {
  problem: KernelProblem; cpu: ReplicateEngine[];
  gpu: Promise<ReplicateEngine | null>; gpuAvailable: boolean;
  onProgress?: (progress: NullTestProgress) => void;
}): Promise<{ totals: Uint32Array; execution: NullTestExecution }>;

// web/src/workers/nullTestGpu.ts: o único arquivo que usa WebGPU
export function requestNullTestAdapter(options?: { allowSoftware?: boolean }): Promise<GPUAdapter | null>;
export function createGpuEngine(adapter: GPUAdapter, problem: KernelProblem): Promise<ReplicateEngine>;
```

`planNullTest` ordena por `contestNumber`. A data de corte é a do concurso na posição `floor(0,75 × n) − 1`. Treino é `data ≤ corte` e validação é `data > corte`. Os pesos vêm de `analyzeBacktest(treino, modalidade, 200, { random: createSeededRandom(semente) })`. Com menos de 400 concursos, `RangeError`.

`runReplicateQueue` faz a conferência inicial, a auditoria e a regra do alvo. O motor da GPU só calcula, fatia e lança erro.

Em `advanced.worker.ts`:

- `kind: 'nullTest'`, com resultado `NullTestResult & { execution: NullTestExecution }`;
- `kind: 'nullTestPart'`, uso interno, com `{ problem, first, count }` e resposta `Uint32Array`;
- mensagens de progresso `{ ok: true, progress: NullTestProgress }`, no máximo 4 por segundo.

`useAdvancedWorker` passa a expor `progress` e só encerra o worker na mensagem com `value` ou `ok: false`. Os tipos do WebGPU não estão no TypeScript 5.9: use `@webgpu/types` como dependência de desenvolvimento, referenciada só em `nullTestGpu.ts`.

O estudo pré-registrado roda por `scripts/null-test-study.mjs`, no molde de `scripts/audit-report.mjs`, só na CPU. O resultado é o mesmo da GPU.

## 12. Tela

Seção "Teste contra o acaso", em `NullTestSection.tsx`. A tela não oferece semente, corte, jogos nem repetições.

A seção aparece só no programa do Windows (`IS_DESKTOP`, em `web/src/config/platform.ts`). O site e as extensões não mudam.

- **Subtítulo:** "Compara os acertos dos pesos do histórico com os dos mesmos pesos trocados de dezena ao acaso."
- **Medição:** "Medindo a velocidade deste computador… 300 repetições prontas", com barra sem valor.
- **Andamento:** "8.400 de 20.000 repetições" e, quando for o caso, "Usando o processador e a placa de vídeo."
- **Resultado:** acertos por jogo com os pesos do histórico, média e desvio com pesos trocados, valor p, margem, número de repetições e os concursos usados.
- **Valor p:** "Valor p: 0,31 (entre 0,30 e 0,32, com 20.000 repetições)". Mostre duas casas significativas. No menor valor possível: "0,00005, o menor que 20.000 repetições permitem".
- **Consistente com o acaso:** "Os pesos do histórico não se distinguiram do acaso. É o resultado esperado."
- **Acima ou abaixo:** "Os acertos ficaram acima (ou abaixo) do que os pesos trocados produzem. Isso não confirma vantagem: estes concursos já foram usados em estudos anteriores. Só concursos novos podem confirmar."
- **Quem calculou:** "Calculado em 41 s, no processador e na placa de vídeo." ou "só no processador", seguido de "A quantidade de repetições segue a velocidade deste computador."
- **Rodapé, sempre no painel:** "Mais repetições deixam o valor p mais preciso. Não aumentam a chance de acertar. O teste só enxerga desvios grandes, e o limite é de 2,5% por modalidade porque são duas."

Rótulo de resultado acima do acaso usa severidade `info`, nunca `success`.

A seção só entra em produção depois de publicado o resultado do protocolo. Até lá, confira a tela com histórico sintético: abrir o teste com o histórico embutido seria olhar o resultado antes da hora.

## 13. Medição em GPU física e pontos em aberto

Worker do build, em um PC com 8 núcleos lógicos e GPU Intel integrada de 9ª geração, com históricos sintéticos do tamanho atual (`honestHistory`, semente 20261230) e 20.000 repetições fixas, antes da regra de 60 s da seção 8:

| Modalidade | Tempo | Repetições pela GPU |
|---|---:|---:|
| Mega-Sena | 41 s | 13.817 (69%) |
| Quina | 106 s | 14.430 (72%) |

Os resultados foram iguais aos do cálculo só na CPU, em outra máquina: p = 0,25398730 e p = 0,47042648. A GPU não foi desligada em nenhuma das duas.

Em aberto:

- Placa de vídeo dedicada não foi medida, nem a tela completa dentro do instalador com GPU física. No CI, o programa instalado expõe `navigator.gpu` na página e no worker, mas a máquina não tem GPU.
- Gerar vários lotes por concurso reduz o ruído da repetição 0. Quatro vezes mais cálculo levou o desvio médio observado de cerca de 1,8 para 2,3 desvios-padrão em um caso da Mega-Sena. Basta repetir a lista de sorteios em `draws`. Uma mudança dessas exige protocolo novo.
