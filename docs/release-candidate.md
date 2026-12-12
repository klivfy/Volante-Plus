# Release Candidate — critérios e procedimento

Estado: candidato de integração em avaliação, não é uma release publicada.

## Identidade
- Base original: 24cfc51ead3f1f459280f355c9ef999890f885ea.
- Integração dos PRs #33 (estabilização), #34 (calibração/procedência) e #35 (segurança).
- Web: 2.3.0; Android: 2.1.0 (versionCode 2); Windows: 1.1.0. Ciclos independentes; não aumentar versões antes de fechar escopo e validar.
- Registrar SHA efetivamente testado (incluindo merge de PR quando aplicável), data, links dos runs e hashes dos artefatos.

## Gates técnicos
- [ ] Android: testes unitários e APK debug; teste de instalação em dispositivo.
- [ ] Desktop: compilação, testes compartilhados, MSI/EXE; instalação e atualização em Windows real.
- [ ] Web: npm audit validado, lint, testes, build, extensões e E2E, incluindo offline.
- [ ] Lighthouse: budgets existentes aprovados nas quatro rotas.
- [ ] Calibração N=2000: contrato estrito, controles negativos e artefatos JSON/PDF.
- [ ] Procedência offline aprovada; comparação ao vivo com fontes respondentes antes da publicação; indisponibilidade não equivale a aprovação online.
- [ ] Evidências do mesmo candidato integrado; não somar resultados de SHAs distintos como aprovação final.
- [ ] Revisar vulnerabilidades da baseline, permissões, segredos e privacidade. Não ampliar exceções para tornar CI verde.

## Distribuição
- [ ] Android: produzir AAB/APK de release assinado com chave autorizada; verificar com apksigner; debug não é pacote de produção.
- [ ] Windows: assinatura Authenticode, teste de upgrade sem alterar upgradeUuid; MSIX e Partner Center se aplicável.
- [ ] Extensões: conferir ZIPs, manifest, versões e permissões.
- [ ] Web: validar preview, domínio, política de privacidade, cache/service worker e estratégia de rollback.
- [ ] Atualizar versões e changelog após aprovação; gerar hashes SHA-256; arquivar evidências.
- [ ] Confirmar proteção de branch, regras de checks e estratégia de deploy. O Web CI atual pode publicar automaticamente em push na main se os secrets estiverem configurados.
- [ ] Autorizar publicação separadamente, sem tag ou deploy prematuro.

## Rollback
- Web: identificar o último deployment saudável antes da promoção; reverter para ele se smoke test, acessibilidade ou disponibilidade falhar.
- Android/Windows/extensões: conservar artefatos e notas anteriores; planejar versão corretiva compatível com chaves e requisitos de atualização de cada canal.
- Git: reverter os commits problemáticos por PR; não reescrever a main.
- Registrar incidente, evidências e nova validação antes da republicação.

## Go/no-go
Aprovar RC somente depois de todos os gates técnicos no candidato integrado e riscos residuais documentados. A RC não implica autorização para publicar. Aprovação de loja, assinatura, testes manuais e produção exigem evidências próprias.
