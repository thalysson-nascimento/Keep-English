# Keep English Premium — Google Play

## O que está implementado

Assinatura mensal com renovação automática, vendida pela Google Play. O perfil apresenta o preço retornado pela loja, assinar, restaurar compras e gerenciar/cancelar. O app gratuito continua disponível.

Enquanto a assinatura verificada estiver ativa, em carência ou cancelada com período pago ainda válido:

- Não são carregados/exibidos anúncios App Open nem vídeos premiados.
- Testes ficam disponíveis sem intervalo e sem meta diária obrigatória, desde que existam palavras salvas. Sem meta definida, o teste usa até cinco palavras; com meta, respeita o tamanho da meta e o limite de vinte questões.
- O contrato de benefícios já contém `unlimitedBattles` para autorização da funcionalidade futura. Nenhuma batalha foi implementada ou anunciada como disponível.

Pendência de pagamento, suspensão, pausa, expiração e revogação não concedem Premium. Cancelar a renovação mantém o acesso somente até o fim do período pago. Apagar a conta Keep English não cancela a cobrança na Google Play; o perfil e o aviso de exclusão oferecem o link para gerenciar a assinatura.

## Identificadores fixos

| Item | Valor |
| --- | --- |
| Pacote Android | `com.keepenglish.app` |
| ID da assinatura | `keep_english_premium` |
| Nome sugerido | Keep English Premium |
| ID do plano básico | `monthly` |
| Modalidade | Renovação automática, mensal |
| Período de cobrança | `P1M` |
| Notificações RTDN | `https://keep-english.vercel.app/api/billing/google-play/notifications` |

Crie os IDs exatamente assim: os identificadores de produto da Play não podem ser alterados depois da criação. Esta primeira integração seleciona o plano mensal normal, sem oferta promocional, teste grátis ou período introdutório.

## Preços e país

| Mercado | Preço mensal pretendido |
| --- | --- |
| Brasil | R$ 9,99 (BRL) |
| Estados Unidos | US$ 4,99 (USD) |
| Canadá | CA$ 4,99 (CAD) |
| Países da zona do euro | € 4,99 (EUR) |

Esses valores são configurados na Play Console, não no código. O país de cobrança da conta Google Play determina a oferta e a moeda. O aplicativo usa `ProductDetails` e mostra `formattedPrice` sem recalcular o valor por IP, idioma ou localização do celular.

Use US$ 4,99 como referência para gerar preços nos demais mercados e revise os valores locais sugeridos na Console. A Google Play define as moedas permitidas por país: não é possível forçar USD para todas as contas de países que usam outra moeda na loja. Europa também não é sinônimo de euro: Reino Unido, Suíça e outros mercados usam moedas próprias. Os quatro preços acima precisam ser ajustados manualmente para que não sejam apenas conversões automáticas do preço brasileiro. Confira tributos e o preço final mostrado pela loja antes de ativar.

## Configurar na Play Console

1. Complete o perfil de pagamentos/recebimentos e as verificações solicitadas pelo Google para vender produtos. O caminho informado pelo Google é **Gerenciar conta → Configurações dos apps do Google Play → Configurações de monetização → Perfil de pagamentos**. Confira dados de recebimento e cadastro na [orientação oficial de perfil de pagamentos](https://support.google.com/googleplay/android-developer/answer/7161426).
2. Envie o novo AAB assinado para **Teste interno**. Ele já inclui a permissão de faturamento e Play Billing 9.1.0.
3. No app Keep English, abra **Monetizar com o Google Play → Produtos → Assinaturas** e crie `keep_english_premium`. Cadastre nome, descrições e benefícios reais: remoção de anúncios e testes ilimitados.
4. Adicione o plano básico `monthly`, com renovação automática e período mensal. Defina os países onde será vendido e os preços da tabela. Revise as opções de carência, suspensão e disponibilidade para novos países e depois ative o plano.
5. Adicione as contas de teste em **Teste de licença** e à lista do teste interno. Instale a versão pelo link do teste interno com a conta cadastrada. As contas de licença permitem testar pagamentos sem uma cobrança real.
6. Configure a API e as notificações descritas abaixo. Só publique a venda para todos após conferir uma compra, restauração, cancelamento e vencimento reais no ambiente de testes Google.

Não mude o aplicativo inteiro para pago: a compra é uma assinatura dentro do app gratuito.

## Compras reais após a validação

O código Android usa o produto de produção `keep_english_premium` e o plano `monthly`, consultando preço e checkout na Google Play. Não existe uma chave de "modo teste" a ser trocada no código. Com a versão publicada e o plano ativo, usuários que não são testadores de licença fazem compras reais pelos meios de pagamento normais.

O teste sem cobrança é definido pela conta Google utilizada na Play Store. Para que uma conta cadastrada deixe de ser testadora, abra **Gerenciar conta → Configurações de apps do Google Play → Configurações de monetização → Teste de licença**, remova o e-mail da lista selecionada (ou desmarque a lista, quando todos devam sair) e salve. Confira qual conta aparece na janela de compra.

A conta de publicação é sempre considerada testadora licenciada. Para validar uma cobrança real nesse caso, use outra conta Google, fora das listas de teste de licença, com o app publicado instalado pela Play Store. Uma assinatura já criada como teste não se transforma em uma cobrança real; a compra real é uma nova transação no fluxo normal da loja.

Essa distinção segue a [documentação de testes do Play Billing](https://developer.android.com/google/play/billing/test) e a [configuração de testadores de licença](https://support.google.com/googleplay/android-developer/answer/6062777?hl=pt-BR).

## Google Cloud e acesso à API

Além da Play Console, o servidor precisa de acesso à Google Play Developer API:

1. Crie ou escolha um projeto Google Cloud e habilite **Google Play Android Developer API**.
2. Crie uma conta de serviço para o servidor. Na Play Console, em **Usuários e permissões**, convide o e-mail dessa conta, restringindo o acesso ao Keep English. Conceda as permissões de **visualizar dados financeiros/pedidos** e **gerenciar pedidos e assinaturas**, conforme os nomes exibidos na Console. Não é necessário vincular o projeto Cloud à conta de desenvolvedor para usar a API.
3. Gere uma chave JSON dessa conta de serviço e cadastre o JSON completo como variável privada `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` na Vercel. Não coloque o arquivo no Android, no Git, em variáveis `NEXT_PUBLIC_` nem em mensagens públicas.

O servidor usa `purchases.subscriptionsv2.get` como fonte de verdade e confirma compras pelo endpoint de acknowledgement. O token da compra é armazenado somente no servidor; não aparece no DTO público, nos logs ou no frontend web. A conta Google Play é associada à conta Keep English por um identificador SHA-256 ofuscado, enviado ao checkout com `setObfuscatedAccountId`.

## Declarações e revisão da Play Store

Abra **Monitorar e melhorar → Política e programas → Conteúdo do app**. Algumas versões da Console mostram diretamente **Política e programas → Conteúdo do app**. Revise também a aba de declarações já concluídas, não só as pendências.

| Caminho dentro de Conteúdo do app | Ajuste para esta atualização |
| --- | --- |
| Segurança dos dados | Declare o histórico de compras/assinatura que o Keep English passa a armazenar. Preserve as declarações anteriores de conta, estudo e AdMob. |
| Política de Privacidade | Mantenha a URL pública abaixo e publique o novo conteúdo antes da revisão. Ela deve abrir sem login. |
| Anúncios | Mantenha **Sim, contém anúncios**: o plano gratuito continua usando AdMob. |
| Classificação de conteúdo | Revise/refaça o questionário e informe a compra de bens/serviços digitais ou compras no app quando essa pergunta aparecer. Submeta as respostas atuais; não presuma que a classificação antiga foi mantida automaticamente. |
| Acesso ao app / detalhes de login | Atualize as instruções do revisor: login Keep English, Perfil → Premium, assinatura opcional, restauração e cancelamento. Providencie acesso completo e gratuito às funções que precisarem ser revisadas; uma conta gratuita não substitui acesso ao conteúdo se houver uma restrição paga. Não forneça cartão, senha da conta Google pessoal nem credenciais de serviço. |
| Recursos financeiros | Pelo escopo atual, o app oferece estudo e uma assinatura de recurso digital, não carteira, banco, crédito ou investimento. Não marque essas categorias apenas porque utiliza Play Billing; confira as definições do formulário e responda conforme os recursos efetivos. |

Fontes: [formulários e revisão](https://support.google.com/googleplay/android-developer/answer/9859455), [classificação de conteúdo](https://support.google.com/googleplay/android-developer/answer/9859655), [acesso para revisores](https://support.google.com/googleplay/android-developer/answer/15748846) e [declaração de recursos financeiros](https://support.google.com/googleplay/android-developer/answer/13849271).

Para **Segurança dos dados**, a alteração identificada no código é:

- **Informações financeiras → Histórico de compras:** coletado e vinculado à conta; não é processamento apenas temporário. A compra é opcional. As finalidades são liberar o recurso contratado e verificar/prevenir uso indevido da compra.
- **Informações pessoais → IDs de usuário:** confira se o vínculo de conta já está coberto. O identificador ofuscado continua sendo um identificador de usuário.
- **Informações de pagamento do usuário:** o Keep English não recebe número completo do cartão ou dados bancários no fluxo implementado; a cobrança acontece na interface Google Play. Isso não dispensa declarar o histórico recebido e armazenado.
- No item de compartilhamento, considere as definições e exceções do Google para prestadores e ações iniciadas pelo usuário; não marque automaticamente todos os dados como compartilhados por usar um SDK. A publicidade AdMob precisa continuar declarada conforme sua configuração e sua documentação própria.
- Confira criptografia em trânsito e mecanismos de exclusão. A API usa HTTPS em produção e o histórico privado da assinatura é removido do banco ativo com a conta; registros de pagamento mantidos pelo Google seguem as políticas do Google.

Essas são as mudanças identificadas nesta implementação, não uma substituição de todas as respostas sobre o app e seus demais SDKs. Referências: [Segurança dos dados](https://support.google.com/googleplay/android-developer/answer/10787469) e [tipos de dados e APIs de compra](https://developer.android.com/privacy-and-security/declare-data-use).

Em **Monetizar com o Google Play → Configuração da monetização**, configure RTDN. Em **Configurações → Teste de licença**, cadastre os testadores. O faturamento nativo está no AAB pela dependência e permissão `com.android.vending.BILLING`; as etapas manuais necessárias são cadastrar/ativar o produto e manter as declarações acima corretas. O app deve continuar gratuito para instalar.

Depois, abra **Visão geral da publicação**, revise as alterações pendentes e envie a versão e as declarações para análise quando o ambiente Google e os testes de compra estiverem prontos. Esta implementação não cria uma conta especial ou um desvio automático de pagamento para revisores.

## Publicar os textos atualizados no Blogger

O tema foi atualizado para **1.3.1**, com privacidade e termos sobre compra, vínculo da conta, renovação, restauração, cancelamento e exclusão. O pacote está em `blogger/keep-english-blogger-v1.3.1.zip`.

1. No Blogger, abra **Tema** e faça um **Backup** do tema atual pelo menu ao lado de Personalizar.
2. Use **Restaurar → Fazer upload** e selecione **`blogger/keep-english-blogger-v1.3.1.xml`**. `blogger/template.xml` contém o mesmo tema.
3. Não envie o ZIP como tema. Ele serve como pacote de backup com fontes e prévia.
4. Preserve as três postagens legais já publicadas, seus títulos e endereços. O tema reconhece os títulos e integra os textos; não recrie nem duplique os documentos colando os HTML junto do conteúdo atual.
5. Abra as URLs públicas e confira a versão legal **1.3.0**, datada de **30 de novembro de 2026**, e as novas seções sobre Google Play.

| Uso na Play Console | URL pública preservada |
| --- | --- |
| Política de Privacidade | `https://keepenglishworld.blogspot.com/2026/11/politica-de-privacidade.html` |
| Termos | `https://keepenglishworld.blogspot.com/2026/11/termos-de-uso.html` |
| Exclusão da conta | `https://keepenglishworld.blogspot.com/2026/11/exclusao-da-conta.html` |

O pacote foi gerado e verificado localmente. O upload no Blogger e a conferência das páginas públicas precisam ser feitos na sua conta.

## Notificações de renovação, cancelamento e reembolso

1. Habilite **Cloud Pub/Sub API** no projeto Cloud e crie um tópico, por exemplo `keep-english-play-billing`.
2. No tópico, dê a `google-play-developer-notifications@system.gserviceaccount.com` a função **Pub/Sub Publisher**.
3. Crie uma assinatura Pub/Sub com entrega **push** para `https://keep-english.vercel.app/api/billing/google-play/notifications`. Mantenha a mensagem no envelope padrão; não habilite remoção do envelope.
4. Ative a autenticação do push com uma conta de serviço dedicada. Configure o **audience** como a URL exata do endpoint. Permita que o service agent do Pub/Sub emita tokens para essa conta (função **Service Account Token Creator** quando exigida pela configuração do projeto).
5. Na Vercel, configure `GOOGLE_PLAY_RTDN_AUDIENCE` com essa URL e `GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL` com o e-mail da conta usada para autenticar o push.
6. Na Play Console, abra **Monetizar com o Google Play → Configuração de monetização → Notificações do desenvolvedor em tempo real**, informe o tópico completo `projects/PROJECT_ID/topics/keep-english-play-billing` e envie uma notificação de teste.
7. Confira a entrega HTTP 200 na assinatura Pub/Sub. Configure política de repetição e acompanhe mensagens com falha, pois falhas de API ou acknowledgement retornam 503 para permitir novas tentativas.

O endpoint valida assinatura OIDC do Google, audience e e-mail do emissor. Uma mensagem Pub/Sub não concede acesso por si só: o servidor consulta o estado atual da compra no Google e grava o resultado. Repetições são idempotentes, leituras antigas não substituem verificações mais novas e tokens substituídos deixam de conceder o benefício anterior depois da ativação da compra substituta. Uma compra pendente não revoga uma assinatura anterior ainda válida. Uma notificação para uma conta já excluída não recria a conta.

## Variáveis da Vercel

| Variável privada | Conteúdo |
| --- | --- |
| `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` | JSON completo da conta de serviço autorizada na Play Console |
| `GOOGLE_PLAY_RTDN_AUDIENCE` | URL exata do endpoint RTDN acima |
| `GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL` | E-mail da identidade autenticada do push Pub/Sub |

Depois de cadastrar as variáveis em **Production**, faça novo deploy. A interface só oferece a compra quando a configuração de faturamento está presente e a loja retorna o produto. Produto inexistente, plano inativo ou falta de permissão precisam ser resolvidos na Console antes de a oferta aparecer.

## Código, banco e publicação

- `src/features/billing`: regras Premium, vinculação/verificação da compra, persistência e interface.
- `src/app/api/billing/status`: estado privado da assinatura da conta autenticada, sem cache.
- `src/app/api/billing/verify`: validação autenticada de uma compra, com checagem de origem e vínculo de conta.
- `src/app/api/billing/google-play/notifications`: receptor autenticado de RTDN.
- `PlaySubscription`: histórico privado de estado, validade, produto e token. Excluído em cascata com a conta.
- `User.googlePlayAccountId`: vínculo ofuscado e único para associar notificações à conta correta.
- `scripts/android-billing`: fontes nativas versionadas neste repositório; `configure-android-billing.py` instala a atualização no projeto companheiro.

A migração é aditiva. `vercel-build` aplica migrações antes do build. Para aplicar a integração nativa novamente:

```text
python scripts/configure-android-billing.py --android-root CAMINHO/app-keep-english
```

Gere os artefatos com `build-release.ps1` no projeto Android. O APK permite inspeção local; a compra ponta a ponta precisa de produto, permissões, notificações e conta de licença configurados no Google. Publicar o site não atualiza o Android instalado.

Pacote final preparado nesta entrega: **1.0.10, versionCode 11**, em `../app-keep-english/dist/KeepEnglish-v1.0.10-code11.aab`. Envie esse AAB para o teste interno. `KeepEnglish-v1.0.10-code11.apk` é o APK correspondente para inspeção local.

O Android consulta o estado pelo servidor usando o cookie Better Auth existente, pela URL HTTPS fixa do app. O cliente web não pode remover anúncios enviando um booleano. O anúncio de abertura aguarda a verificação e a reconciliação das compras. Falhas temporárias não fazem o aplicativo mostrar um anúncio enquanto o estado está desconhecido.

Termos e privacidade foram atualizados na fonte única do app e no pacote Blogger. Atualize também o tema publicado no Blogger antes de oferecer a assinatura ao público.

## Verificação local

```text
node --import ./tests/server-only-hook.mjs --conditions=react-server --import tsx --test tests/billing.test.ts
node --import ./scripts/with-project-variables.mjs --import ./tests/server-only-hook.mjs --import tsx --test tests/billing.integration.test.ts
node tests/preview-subscription.mjs
node --test tests/subscription-flow.test.mjs
```

Os testes de interface usam o componente real com respostas simuladas; não comprovam que o produto foi criado ou que a conta de serviço tem permissão na Google Play. A integração de banco usa apenas contas descartáveis próprias e não concede Premium a contas reais.

Fontes oficiais consultadas em 30/11/2026:

- [Integração Play Billing](https://developer.android.com/google/play/billing/integrate)
- [Criar assinaturas e preços regionais](https://support.google.com/googleplay/android-developer/answer/140504)
- [Acesso à Google Play Developer API](https://developers.google.com/android-publisher/getting_started)
- [Ciclo de vida de assinaturas](https://developer.android.com/google/play/billing/lifecycle/subscriptions)
- [Configuração de notificações](https://developer.android.com/google/play/billing/getting-ready)
- [Autenticação push Pub/Sub](https://cloud.google.com/pubsub/docs/authenticate-push-subscriptions)
- [Testes de licença](https://developer.android.com/google/play/billing/test)
