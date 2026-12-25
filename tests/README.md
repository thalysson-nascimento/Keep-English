# Verificação do Keep English

## XP, estrelas e fonte única de progresso

```text
node --import ./scripts/with-project-variables.mjs --import ./tests/server-only-hook.mjs --import tsx --test tests/experience.integration.test.ts
node --import tsx --test tests/study-rewards.test.ts
```

Usa um schema PostgreSQL temporário e isolado, com contas descartáveis, para aplicar as migrações e validar a preservação do saldo anterior, metas com recompensa única, alterações para o próximo dia, repetição com diferença positiva, sessões idempotentes/concorrentes, nova prova premiável após 30 minutos, histórico agrupado e saldo idêntico no header e no ranking. Também verifica estrelas sem atribuição retroativa e exclusão em cascata. As contas reais não são usadas. Os testes de domínio cobrem todos os limiares, a tabela oficial completa, valores inválidos, poucas questões, desempates e mudança de dia no fuso do app. Consulte `.doc/09-sistema-de-recompensas.md` para as regras e a migração.

A regressão também rejeita cadastro sem meta da data atual, ignora metas vencidas, impede que a repetição da ativação agende o dia seguinte e valida questões aleatórias por tentativa sobre o catálogo completo. Confere persistência do conjunto em andamento, compatibilidade de sessões antigas, correção no servidor contra o conjunto sorteado e melhor histórico com quantidades diferentes de questões.

Metas já concluídas no dia permanecem ativas mesmo quando a versão anterior não criou uma configuração para a data. O teste confere cadastro liberado, recompensa única e mudanças válidas apenas no próximo dia. Também verifica o calendário com datas distintas por conta e o limite de mês no fuso do app.

## Sincronização do estudo offline (aplicativo Android)

```text
node --import ./scripts/with-project-variables.mjs --import ./tests/server-only-hook.mjs --conditions=react-server --import tsx --test tests/study-sync.integration.test.ts
```

Usa um schema PostgreSQL temporário. Confere que repetir o envio, inclusive ao mesmo tempo, não duplica palavras nem XP, que cada meta fica no próprio dia, que a exclusão vale só para a conta e que metas sem palavras suficientes ou com mais de 30 dias não pagam.

## Assinatura Google Play

```text
node --import ./tests/server-only-hook.mjs --conditions=react-server --import tsx --test tests/billing.test.ts
node --import ./scripts/with-project-variables.mjs --import ./tests/server-only-hook.mjs --import tsx --test tests/billing.integration.test.ts
node tests/preview-subscription.mjs
node --test tests/subscription-flow.test.mjs
```

O último comando deve rodar em outro terminal, com a prévia em execução. Verifica os preços exatos retornados pela ponte para BRL, USD, CAD e EUR e a interface em compra confirmada, pendente, cancelada e associada a outra conta. O banco usa somente contas descartáveis; verifica vínculo exclusivo, rejeição de leituras antigas, testes Premium sem meta nem espera e exclusão em cascata. Os testes locais não comprovam produto ou conta de serviço configurados na Google Play. Siga `.doc/08-assinatura-google-play.md` para a configuração e a compra de teste na loja.

## Resultado do teste de vocabulário

Inicie a prévia isolada com os componentes reais e respostas HTTP simuladas:

```text
node tests/preview-vocabulary-test.mjs
```

Em outro terminal, execute a regressão em Chrome headless (use `CHROME_PATH` para outro caminho do executável):

```text
node --test tests/vocabulary-test-flow.test.mjs
```

Verifica os quatro resultados por estrelas, SVGs, animação da barra, resumo antes da navegação, X/Continuar com substituição real do documento e histórico sem resultado finalizado, nota confirmada pelo servidor, falha de gravação, intervalo, repetição com modal de anúncio e repetição Premium sem anúncio. A prévia `http://127.0.0.1:8768/resultado?stars=2` permite inspeção visual; adicione `locale=en`, `premium=1` ou `repeated=1` para os outros estados. A emulação usa viewport móvel real. Esses testes não gravam no banco nem carregam anúncios reais.

Para conferir a liberação por recompensa na tela inicial e no desempenho:

```text
node tests/preview-test-access.mjs
node --test tests/test-access-flow.test.mjs
```

Execute o segundo comando em outro terminal. Os componentes reais usam respostas HTTP e ponte Android simuladas. Os cenários verificam fechamento do modal, atualização do acesso sem navegação automática, desaparecimento do botão de anúncio, início de uma sessão nova, confirmação atrasada, recompensa já verificada, vídeo incompleto e falhas de anúncio/verificação. O botão permanece bloqueado até a confirmação do servidor. Também verificam que o cadastro de palavras só é liberado após confirmar a meta da data atual e que a virada do dia atualiza esse bloqueio uma única vez.

Também confere a meta infinita (∞): bloqueada até a maior meta do dia para quem é Premium e, para os demais, o modal de assinatura, com todas as opções em uma linha a partir de 320 px.

O mesmo comando confere a meta concluída desabilitada e o calendário do header em 320, 402 e 800 px, com modo escuro e movimento reduzido: dias ativos, navegação mensal, fundo desfocado, bloqueio de rolagem e fechamento animado. Para inspecionar o painel, abra `http://127.0.0.1:8769/?mode=activity&preview=activity`. Os limites mensais e anos bissextos podem ser testados com `node --import tsx --test tests/activity-calendar.test.ts`.

## Anúncios recompensados

```text
node --import ./tests/server-only-hook.mjs --conditions=react-server --import tsx --test tests/rewarded-tests.test.ts
node --import ./scripts/with-project-variables.mjs --import ./tests/server-only-hook.mjs --conditions=react-server --import tsx --test tests/rewarded-tests.integration.test.ts
node tests/preview-delete-account.mjs --reward
```

Os testes cobrem assinatura da confirmação, query decodificada como no verificador oficial do Google, assinatura escapada com padding, adulteração, delimitação de campos de autorização, identificação numérica do bloco, verificação da URL com dados de demonstração sem conceder recompensa, bloqueios de estudo, expiração, vínculo com a conta, consumo único em concorrência e exclusão em cascata. A prévia mostra o modal real; no navegador sem a ponte Android, Assistir informa que é necessário abrir o app atualizado. A configuração real do bloco e da confirmação no AdMob deve ser testada separadamente no Android.

## Documentos legais

Com o aplicativo em execução local, confira privacidade e termos contra a prévia do Blogger:

```text
node --test tests/legal-documents-parity.test.mjs
```

O teste verifica título, introdução, todas as seções, versão, data, aviso e link de privacidade do Google, com o idioma de interface em português e inglês. Os documentos permanecem em português para corresponder integralmente ao Blogger. A fonte editável é `src/features/auth/content/legal-documents.json`; a cópia do pacote Blogger é gerada automaticamente.

## Conta e dados

O teste de integração utiliza PostgreSQL e cria duas contas descartáveis com identificadores aleatórios. Não utiliza nem exclui a conta compartilhada de testes. Executar com as dependências existentes e uma conexão PostgreSQL válida em `.env` ou `.env.development.local`:

```text
node --import ./scripts/with-project-variables.mjs --import ./tests/server-only-hook.mjs --conditions=react-server --import tsx --test tests/auth-delete-account.integration.test.ts
```

Verifica sessão obrigatória, rejeição de origem externa, autenticação recente, cookie revogado, exclusão de todas as relações e preservação de outra conta, mesmo com um identificador alheio enviado no corpo. A limpeza final se restringe às duas contas criadas pelo próprio teste.

O carregador `with-project-variables.mjs` usa o arquivo local `.variables` sem exibir valores. Esse arquivo deve continuar fora do Git. Para criar a conta separada para exclusão manual:

```text
node --import ./scripts/with-project-variables.mjs --import tsx prisma/seed.ts --deletion-test
```

Conta pública de teste: `delete@test.com`, senha `123456`. A conta inclui palavra, meta concluída e resultado de teste. O seed normal continua criando `user@test.com` com a mesma senha pública. As credenciais são exclusivas dos testes fechados.

Para revisar somente a interface com respostas simuladas:

```text
node tests/preview-delete-account.mjs
```

Abra o endereço local informado. O componente e as traduções são os reais; o serviço de autenticação é substituído apenas nessa prévia. Isso permite conferir Cancelar, Excluir, Aguarde..., erro, sessão antiga e retorno ao login, sem apagar nenhuma conta. Essa prévia não comprova exclusão no banco.

## Indicação de amigos

```text
node --import tsx --test tests/referral.test.ts
node --import ./scripts/with-project-variables.mjs --import ./tests/server-only-hook.mjs --import tsx --test tests/referral.integration.test.ts
node tests/preview-referral.mjs
```

O teste de integração usa um schema PostgreSQL temporário e aplica todas as migrações. Ele cobre link de 7 dias, convite inválido, vencido ou do próprio usuário, cadastro por email com o cookie `keep_referral`, conversão só na primeira meta diária, acúmulo de 7 dias por amigo (inclusive conversões simultâneas), Premium nas permissões, API com sessão e origem e Premium preservado quando o amigo apaga a conta. A prévia (`?state=new|pending|premium`) mostra o banner e o card reais com a API simulada.

## Jogos de vocabulário

Regras, catálogo, desenhos e montagem das rodadas:

```text
node --import tsx --test tests/games.test.ts
```

Progresso, liberação de níveis, XP sem repetição e palavras acertadas, num schema isolado:

```text
node --import ./scripts/with-project-variables.mjs --import ./tests/server-only-hook.mjs --import tsx --test tests/games.integration.test.ts
```

Prévia das telas reais com API simulada (`?view=home|hub|levels|play&level=1`):

```text
node --import tsx tests/preview-games.mjs
```

Os desenhos ficam em `scripts/generate-game-art.mjs`; depois de alterá-los, gere os WebP com `node scripts/generate-game-art.mjs`.
