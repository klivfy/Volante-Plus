// Enumera cada conjunto de seis dezenas da +Milionária e as 15 duplas.
// Entrada padrão: uma linha por bilhete, seis dezenas seguidas dos dois trevos.
#include <array>
#include <bit>
#include <cstdint>
#include <iostream>
#include <vector>

struct Bilhete {
    std::uint64_t dezenas = 0;
    unsigned duplas_premiaveis = 0;
};

int main() {
    std::vector<Bilhete> jogos;
    for (int primeira; std::cin >> primeira;) {
        Bilhete jogo;
        for (int i = 0; i < 6; ++i) {
            int n = primeira;
            if (i && !(std::cin >> n)) return 2;
            if (n < 1 || n > 50) return 2;
            jogo.dezenas |= std::uint64_t{1} << (n - 1);
        }
        if (std::popcount(jogo.dezenas) != 6) return 2;
        int a, b;
        if (!(std::cin >> a >> b) || a < 1 || a > 6 || b < 1 || b > 6 || a == b) return 2;
        unsigned indice = 0;
        for (int x = 1; x <= 6; ++x) {
            for (int y = x + 1; y <= 6; ++y, ++indice) {
                if (x == a || x == b || y == a || y == b)
                    jogo.duplas_premiaveis |= 1u << indice;
            }
        }
        jogos.push_back(jogo);
    }
    if (jogos.empty()) return 2;
    std::array<int, 6> sorteio = {0, 1, 2, 3, 4, 5};
    std::uint64_t favoraveis = 0, possiveis = 0;
    while (true) {
        std::uint64_t mascara = 0;
        for (int n : sorteio) mascara |= std::uint64_t{1} << n;
        unsigned cobertas = 0;
        for (const auto& jogo : jogos) {
            int acertos = std::popcount(mascara & jogo.dezenas);
            if (acertos >= 4) {
                cobertas = (1u << 15) - 1;
                break;
            }
            if (acertos >= 2) cobertas |= jogo.duplas_premiaveis;
        }
        favoraveis += std::popcount(cobertas);
        possiveis += 15;
        int pos = 5;
        while (pos >= 0 && sorteio[pos] == 44 + pos) --pos;
        if (pos < 0) break;
        ++sorteio[pos];
        for (int i = pos + 1; i < 6; ++i) sorteio[i] = sorteio[i - 1] + 1;
    }
    std::cout << favoraveis << ' ' << possiveis << '\n';
}
