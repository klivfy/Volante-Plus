import unittest
from datetime import date
from itertools import combinations
import numpy as np
import avaliar as a

DATAS = [date.fromordinal(730120 + 3 * i) for i in range(1500)]


class Avaliador(unittest.TestCase):
    def test_normalizacao_por_enumeracao(self):
        w = np.random.default_rng(1).random((3, 7))
        esperado = [sum(np.prod(r[list(c)]) for c in combinations(range(7), 3)) for r in w]
        np.testing.assert_allclose(a.esimetrico(w, 3), esperado)

    def test_bilhete_nao_ve_o_concurso_pontuado(self):
        # Sob sorteio uniforme a média de acertos é K²/N. Um bilhete escolhido com os
        # pesos já atualizados pelo próprio concurso fica acima disso.
        medias = [a.avaliar_urna(a.sintetico(np.random.default_rng(i), 1500, 60, 6), DATAS, 60, 6, 100)
                  ["bilhete"]["media"] for i in range(12)]
        erro = 0.698 / (12 * 1400) ** 0.5  # desvio-padrão hipergeométrico por concurso
        self.assertLess(abs(np.mean(medias) - 0.6), 3.5 * erro)


if __name__ == "__main__":
    unittest.main()
