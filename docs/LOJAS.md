# Publicação nas lojas

O que já está pronto no repositório e o que só o responsável pela conta faz.
Assinatura, contas e envio nunca são automáticos.

## Texto da listagem (todas as lojas)

- **Nome:** Volante+
- **Resumo (até 132 caracteres):** Gera jogos da Mega-Sena, +Milionária e Quina e mostra o que o histórico permite, e não permite, afirmar.
- **Descrição:** O Volante+ é um laboratório estatístico de loterias. Gera jogos com a chance exata de algum prêmio, sincroniza os concursos e testa hipóteses sobre o histórico. Não prevê resultados nem aumenta a chance de uma combinação ser sorteada. Não vende apostas e não tem vínculo com a Caixa.
- **Categoria:** utilitários ou entretenimento.
- **Política de privacidade:** `/privacy-policy.html` no domínio do site. A página no ar só mostra o texto novo depois da próxima publicação.
- **Contato:** privacidade@klivfy.com

As lojas tratam loteria como tema sensível: declarar que o app não processa
apostas nem pagamentos.

## Extensões (Chrome, Edge, Firefox)

Pacotes: tag `vX.Y.Z` gera a release em rascunho com os três `.zip`.

Justificativa das permissões, pedida no envio:

| Permissão | Motivo |
|---|---|
| `storage` | Guardar o histórico de concursos e as preferências |
| `alarms` | Procurar concursos novos em segundo plano |
| `loteriascaixa-api.herokuapp.com`, `api.guidi.dev.br`, `servicebus2.caixa.gov.br` | Buscar resultados dos sorteios |

Coleta de dados: nenhuma. O pacote do Firefox leva código gerado pelo build; o
AMO pede o código-fonte junto (`extension/`, comando `node build.mjs`).

Falta: conta de desenvolvedor em cada loja, capturas de tela do popup e envio.

## Android (Google Play)

1. Gerar a chave uma vez e guardar cópia fora do repositório. Perder a chave
   impede atualizar o app fora da assinatura gerenciada pela Play.
   `keytool -genkeypair -v -keystore release.jks -alias volante -keyalg RSA -keysize 2048 -validity 10000`
2. Em Settings, Secrets and variables, Actions: `ANDROID_KEYSTORE_BASE64`
   (`base64 -w0 release.jks`), `ANDROID_STORE_PASSWORD`, `ANDROID_KEY_ALIAS`,
   `ANDROID_KEY_PASSWORD`.
3. Tag `vX.Y.Z-android` gera APK e AAB assinados.
4. Testar o APK em um aparelho e enviar o AAB pelo Play Console.

## Windows

- Instalador da versão web: ver `windows-web/README.md`.
- Microsoft Store (PWA): ver `docs/MICROSOFT_STORE.md`.
- Falta um certificado de assinatura de código (Authenticode).
