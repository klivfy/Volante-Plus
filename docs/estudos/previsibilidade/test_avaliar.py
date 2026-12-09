import math
import unittest
from datetime import date, timedelta
from itertools import combinations, product

from avaliar import HORIZONTE, avaliar, poder_grupo_conhecido


class TestePrevisao(unittest.TestCase):
    def test_duas_urnas_contra_enumeracao_das_previsoes(self):
        # Duas urnas pequenas permitem enumerar todas as combinações. O primeiro
        # treino repetido define o grupo fixo; o terceiro registro define o lag.
        treino = [[[1, 2], [1]], [[1, 2], [1]], [[3, 4], [2]]]
        futuros = [[[1, 3], [2]], [[2, 4], [3]], [[3, 4], [1]]]
        dados = [[i, f"2026-01-0{i}", *s] for i, s in enumerate(treino+futuros, 1)]
        urnas = ((4, 2), (3, 1))
        resultado = avaliar(dados, urnas, 3)
        razoes = []
        for modelos in product(range(5), repeat=2):
            if modelos == (0, 0):
                continue
            razao = 1
            for t, observado in enumerate(futuros):
                anterior = futuros[t-1] if t else treino[-1]
                for i, (n, k) in enumerate(urnas):
                    modelo = modelos[i]
                    grupo = treino[0][i] if modelo <= 2 else anterior[i]
                    theta = (1, 4/3, 3/4, 4/3, 3/4)[modelo]
                    z = sum(theta**len(set(s).intersection(grupo))
                            for s in combinations(range(1, n+1), k))
                    razao *= math.comb(n, k)*theta**len(set(observado[i]).intersection(grupo))/z
            razoes.append(razao)
        self.assertAlmostEqual(2**resultado["log2_e_final"], sum(razoes)/24)

    def test_corte_calendario_e_horizonte(self):
        inicio = date(2026, 12, 10)
        linhas = [[1, "2026-10-01", [1]], [2, "2026-12-09", [2]]]
        for i in range(HORIZONTE+1):
            dia = (inicio+timedelta(days=i)).isoformat()
            linhas.append([len(linhas)+1, dia, [1]])
            if i == 0:
                linhas.append([len(linhas)+1, dia, [2]])
        r = avaliar(linhas, ((3, 1),), 1, futuro=True)
        self.assertEqual((r["primeiro"], r["ultimo"], r["avaliados"]), (3, 203, 200))
        self.assertEqual((r["excluidos_por_data"], r["aquecimento"]), ([4], 1))
        self.assertEqual(r["bilhete_fixo"]["integrais"], 200)
        self.assertTrue(r["criterio_futuro"])
        sem_futuro = avaliar(linhas[:2], ((3, 1),), 1, futuro=True)
        self.assertIsNone(sem_futuro["bits_por_concurso"])
        self.assertIsNone(sem_futuro["criterio_futuro"])
        self.assertEqual(sem_futuro["log2_e_final"], 0)

    def test_sensibilidade_contra_binomial(self):
        # K=1 dá uma binomial simples sob a alternativa.
        p = 4/7
        n = HORIZONTE
        esperado = sum(math.comb(n, h)*p**h*(1-p)**(n-h) for h in range(n+1)
                       if (2*p)**h*(2*(1-p))**(n-h) >= 60)
        self.assertAlmostEqual(poder_grupo_conhecido(2, 1), esperado)


if __name__ == "__main__":
    unittest.main()
