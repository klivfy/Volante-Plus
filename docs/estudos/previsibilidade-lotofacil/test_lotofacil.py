import unittest
import numpy as np
import confirmar as c
import lotofacil as l


class Lotofacil(unittest.TestCase):
    def test_sorteio_uniforme_e_valido(self):
        s = l.sortear(np.random.default_rng(1), 4000)
        self.assertTrue(all(len(set(x)) == 15 and min(x) >= 1 and max(x) <= 25 for x in s.tolist()))
        # Cada dezena sai em 15/25 dos concursos.
        self.assertLess(abs(l.contar(s, 25) / 4000 - 0.6).max(), 0.035)

    def test_bilhete_nao_ve_o_concurso_pontuado(self):
        datas = [l.date.fromordinal(731500 + 2 * i) for i in range(1500)]
        medias = [l.avaliar_urna(l.sortear(np.random.default_rng(i), 1500).tolist(), datas, 25, 15, 100)
                  ["bilhete"]["media"] for i in range(8)]
        erro = 1.225 / (8 * 1400) ** 0.5  # desvio-padrão hipergeométrico por concurso
        self.assertLess(abs(np.mean(medias) - 9), 3.5 * erro)

    def test_validacao_exclui_registro_ruim_e_interrompe_acima_de_um_por_cento(self):
        def reg(c, dezenas=range(1, 16), data="01/02/2020"):
            return dict(concurso=c, data=data, dezenas=[f"{d:02}" for d in dezenas])
        bons = [reg(c) for c in range(1, 401)]
        linhas, exc, falt = l.validar(bons + [reg(401, range(1, 15)), reg(402, data="31/02/2020"), reg(7)])
        self.assertEqual((len(linhas), sorted(exc), falt), (400, [7, 401, 402], [401, 402]))
        with self.assertRaises(SystemExit):
            l.validar(bons[:50] + bons[60:])

    def test_evidencia_e_razao_de_probabilidades_e_media_um_no_acaso(self):
        w, _ = c.congelado()
        g = c.bits(l.sortear(np.random.default_rng(3), 200000), w)
        self.assertLess(abs(np.mean(2 ** g) - 1), 0.003)

    def test_placar_recusa_lacuna_e_concurso_anterior_ao_registro(self):
        w, _ = c.congelado()
        d = list(range(1, 16))
        self.assertEqual(c.placar([[3862, "2026-12-23", d], [3863, "2026-12-24", d]], w)["concursos"], 2)
        for ruim in ([[3863, "2026-12-24", d]], [[3862, "2026-12-22", d]], [[3862, "2026-12-23", d[:14]]]):
            with self.assertRaises(SystemExit):
                c.placar(ruim, w)


if __name__ == "__main__":
    unittest.main()
