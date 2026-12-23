"""Demanda (prevista no protocolo) e análises posteriores ao resultado (declaradas como tais).

Uso: python3 complementar.py <pasta com os JSON da API>. Grava complementar.json.
"""
import json, sys
from datetime import datetime
from math import comb
from pathlib import Path
import numpy as np
import popularidade as P

PRECOS = {  # posterior ao resultado: preço oficial por data, no lugar do inferido
    'megasena': [('2015-05-24', 3.5), ('2019-11-10', 4.5), ('2023-05-03', 5.0), ('2025-07-13', 6.0)],
    'quina': [('2015-05-24', 1.5), ('2019-11-10', 2.0), ('2023-05-03', 2.5), ('2025-07-13', 3.0)],
}
day = lambda d: datetime.strptime(d['data'], '%d/%m/%Y')


def demanda(folder, name):
    raw = sorted(json.loads((Path(folder) / f'{name}.json').read_text()), key=lambda d: d['concurso'])
    raw = [d for d in raw if (d.get('valorArrecadado') or 0) > 0]
    arr = np.array([d['valorArrecadado'] for d in raw], float)
    sp = np.array([bool(d['concursoEspecial']) for d in raw]) | (arr >= 5 * P.rolling_median(arr, 21, True))
    rows, y, naive, ids = [], [], [], []
    for i in range(12, len(raw)):
        est = raw[i - 1].get('valorEstimadoProximoConcurso') or 0
        if est <= 0 or sp[i] or sp[i - 1] or raw[i]['concurso'] != raw[i - 1]['concurso'] + 1: continue
        past = [arr[j] for j in range(i - 12, i) if not sp[j]]
        wd = np.zeros(7); wd[day(raw[i]).weekday()] = 1
        le = np.log(est / 1e6)
        rows.append([le, le ** 2, le ** 3, np.log(np.median(past)), *wd]); y.append(np.log(arr[i])); naive.append(np.log(arr[i - 1])); ids.append(raw[i]['concurso'])
    X, y, naive = map(np.array, (rows, y, naive)); cut = int(.7 * len(y))
    b = np.linalg.solve(X[:cut].T @ X[:cut] + 1e-3 * np.eye(X.shape[1]), X[:cut].T @ y[:cut])
    ape = lambda p: np.abs(np.exp(p - y[cut:]) - 1)
    m, n = ape(X[cut:] @ b), ape(naive[cut:])
    return dict(n=len(y), teste=len(y) - cut, teste_de=ids[cut], erro_mediano=float(np.median(m)), erro_p90=float(np.quantile(m, .9)), erro_mediano_repetir=float(np.median(n)), erro_p90_repetir=float(np.quantile(n, .9)))


def share(m, lam):
    return -np.expm1(-lam * m) / (lam * m)


def extra(folder, name):
    d = P.load(folder, name); ok = ~d['special']; N, k = d['N'], d['k']
    dates = np.array([day(z) for z in d['raw']])
    price = np.zeros(len(dates))
    for ini, v in PRECOS[name]: price[dates >= datetime.fromisoformat(ini)] = v
    s = ok & (price > 0)
    r = np.log(d['W'][s] / (d['arr'][s] / price[s] * P.p_hit(N, k, d['hits'])))
    sens = P.evaluate(d['X'][s], r, np.random.default_rng(1))
    # por ano, modelo ajustado só no treino do protocolo
    X, y = d['X'][ok], d['r'][ok]; m = P.evaluate(X, y, np.random.default_rng(1)); c = m['cut']
    yr = np.array([t.year for t in dates[ok]])[c:]
    ano = {int(a): dict(n=int((yr == a).sum()), corr=float(np.corrcoef(m['pred'][yr == a], y[c:][yr == a])[0, 1])) for a in np.unique(yr)}
    ratio, pr = np.exp(y[c:]), np.exp(m['pred']); q = np.argsort(np.argsort(pr)) * 5 // len(pr)
    quint = [dict(previsto=float(pr[q == i].mean()), observado=float(ratio[q == i].mean()), n=int((q == i).sum())) for i in range(5)]
    prem = np.array([z['premiacoes'][d['tier']]['valorPremio'] for z in d['raw']], float)[ok][c:]
    rel = prem / P.rolling_median(prem, 51, True)
    premio = [float(np.median(rel[q == i])) for i in range(5)]
    e = np.exp(d['r'][d['special']]); f = np.exp(m['a'] + d['X'][d['special']] @ m['th'])
    return dict(sensibilidade_preco_oficial=dict(n=int(s.sum()), r2=sens['r2'], p=sens['p'], corr=sens['corr'], razao_media=float(np.exp(r).mean())), por_ano=ano, quintis=quint, premio_relativo_por_quintil=premio, especiais_corr=float(np.corrcoef(np.log(e), np.log(f))[0, 1]), especiais_n=int(d['special'].sum()), theta=m['th'].tolist())


def virada():
    """Retorno por aposta de R$ 6 na Virada; apostas do concurso 2.955 e prêmio de R$ 1 bi anunciado."""
    bets, pot = 3052e6 / 6, 1e9; lam = bets / comb(60, 6); out = {}
    low = 6 * .4168 * (.05 * .7 + .05)  # Virada: 5% para a quina (menos 30% de imposto) e 5% para a quadra
    comum = 6 * .4168 * .28  # divisão que o Android usava em todo concurso até 23/12/2026
    for rot, mtop, mlow in [('media', 1, 1), ('10%_c_teorico', .62, .62 ** (1 / 1.5)), ('10%_c_estimado', .62 ** (.85 / 1.5), .62 ** (1 / 1.5))]:
        top = pot / comb(60, 6) * share(mtop, lam)
        out[rot] = dict(principal_por_aposta=top, menores=low / mlow, retorno=(top + low / mlow) / 6, ganho_premio_principal=share(mtop, lam) / share(1, lam) - 1, premio_se_acertar=pot * share(mtop, lam))
    n = 5987580  # apostas do 3.099, base usada pelo Android
    a = -np.expm1(-n / comb(60, 6)); base = 2.5008 * .4 * a + comum
    out['android_hoje'] = dict(apostas=n, retorno=(base + 198928671.22 * a / n) / 6)
    out['android_com_apostas_reais'] = dict(apostas=bets, retorno=(2.5008 * .4 + comum + 198928671.22 / bets) / 6)
    lo = 5987580 / comb(60, 6); out['ganho_concurso_comum_c_teorico'] = share(.62, lo) / share(1, lo) - 1
    return dict(lambda_=lam, **out)


res = dict(demanda={n: demanda(sys.argv[1], n) for n in ('megasena', 'quina', 'maismilionaria')}, extra={n: extra(sys.argv[1], n) for n in P.CFG}, virada=virada())
Path(__file__).with_name('complementar.json').write_text(json.dumps(res, ensure_ascii=False, indent=1))
for n in res['extra']: res['extra'][n].pop('theta')
print(json.dumps(res, indent=1, ensure_ascii=False))
