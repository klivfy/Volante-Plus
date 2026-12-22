# Protocolo de confirmação da anomalia da Mega-Sena, versão 1

Definido em 22/12/2026, antes de este repositório ter qualquer concurso da Mega-Sena posterior ao 3.063 (27/09/2026).

**Origem.** A análise exploratória (`anomalia.py`) encontrou frequências desiguais e persistentes nos concursos 1.532 a 3.063. O trecho foi escolhido depois de ver os dados. Por isso o achado é uma hipótese.

**H3.** As dezenas favorecidas nos concursos 1.532 a 3.063 continuam favorecidas depois deles.

**Modelo congelado.** Pesos calculados pela função `pesos` de `anomalia.py` somente sobre os concursos 1.532 a 3.063. Não são reajustados.

**Dados.** Todos os concursos a partir do 3.064, em ordem, sem exclusões, com a fonte declarada. O prefixo até 3.063 precisa ter o SHA-256 já registrado em `confirmar.py`.

**Decisão.** `E` começa em 1 e multiplica, a cada concurso, a razão entre a probabilidade do modelo congelado e a uniforme. H3 é confirmada se `E` alcançar 60 em qualquer momento até 2.000 concursos novos (sob o acaso, a chance disso é no máximo 1/60). Aos 2.000 concursos sem alcançar 60, fica como não confirmada.

**Consequência.** Nenhum gerador, texto ou peso do aplicativo muda antes da confirmação. A confirmação também exige conferência das dezenas em fonte oficial.
