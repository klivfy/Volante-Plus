# Plano de evolução — estabilização e Release Candidate

## Referência e escopo
- Diagnóstico inicial: commit 24cfc51ead3f1f459280f355c9ef999890f885ea.
- Android CI #162, Web CI #130, Desktop CI #127 e Lighthouse #25 falharam; logs indisponíveis (404), passos não retornados pela API. Causa raiz ainda desconhecida.
- Não desativar gates, reduzir exigências estatísticas ou publicar em produção para contornar falhas.
- O produto é um laboratório estatístico; não promete previsão de sorteios.

## P0 — Estabilização
- [ ] Reproduzir os quatro pipelines em PR, coletar logs e registrar a primeira falha de cada execução.
- [ ] Corrigir causas comprovadas em commits isolados e executar novamente.
- [ ] Padronizar Node entre Web CI e Lighthouse (validar lockfile e dependências).
- [ ] Tornar E2E bloqueante e impedir deploy quando build ou E2E falharem.
- [ ] Executar testes do domínio compartilhado Kotlin no CI desktop.
- [ ] Obter APK debug, build web, instaladores Windows e relatório Lighthouse válidos.
- Critério de saída: quatro pipelines verdes no mesmo commit candidato; testes E2E executados e verdes, sem relaxamento de budgets.

## P1 — Qualidade e segurança
- [ ] Executar auditoria estatística com N=2000 e verificar contrato, controles negativos, paridade e procedência dos dados; anexar resultados vinculados ao SHA.
- [ ] Revisar dependências web e Gradle, baseline de vulnerabilidades, permissões dos workflows, segredos e privacidade; tratar riscos críticos/altos ou documentar exceção com validade.
- [ ] Validar PWA, fluxo offline, acessibilidade, E2E e ambiente de preview Vercel sem publicar.
- Critério de saída: relatórios reproduzíveis, riscos críticos tratados e testes de aceitação aprovados.

## P2 — Release Candidate
- [ ] Inventariar diferenças entre Web, Android e Windows; documentar ou resolver conforme escopo e cobertura matemática.
- [ ] Atualizar changelog e versão após validação; gerar artefatos assinados quando aplicável.
- [ ] Validar checklist de distribuição, privacidade e requisitos das lojas; revisão humana antes de publicação.
- Critério de saída: RC versionada, artefatos íntegros, plano de rollback e aprovação de publicação.

## P3 — Evolução
- [ ] Coletar feedback consentido de usuários e validar usabilidade e proposta de valor.
- [ ] Priorizar melhorias por impacto, esforço e evidência, sem alegações de aumento de chance em apostas equivalentes.

## Registro de evidências
Para cada tarefa, registrar SHA, comando/workflow, resultado, link do run, artefatos, risco residual e responsável quando definido. Nenhuma etapa é concluída apenas com uma alteração de configuração.
