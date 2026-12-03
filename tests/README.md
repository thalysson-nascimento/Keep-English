# Verificação da exclusão de conta

## XP total e ranking semanal

```text
node --import ./scripts/with-project-variables.mjs --import ./tests/server-only-hook.mjs --import tsx --test tests/experience.integration.test.ts
```

Usa duas contas descartáveis no PostgreSQL para verificar a regra de 10 XP por palavra e 5 XP por acerto. Confere o total histórico no cabeçalho, os últimos sete dias no ranking, o limite de datas no fuso do app, a sequência, o isolamento entre contas e a atualização após adicionar/excluir palavras e concluir testes. Bônus históricos de metas não entram nesse cálculo. A limpeza se restringe às contas criadas pelo teste.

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

Verifica o resumo antes da navegação, a substituição real do documento ao abrir `/testes`, o Voltar sem retornar ao resultado finalizado, a nota recebida do servidor, nova tentativa após falha de gravação e preservação da mensagem de intervalo. A prévia em `http://127.0.0.1:8768` também permite inspeção visual. Esses testes não gravam no banco nem carregam anúncios reais.

Para conferir a liberação por recompensa na tela inicial e no desempenho:

```text
node tests/preview-test-access.mjs
node --test tests/test-access-flow.test.mjs
```

Execute o segundo comando em outro terminal. Os componentes reais usam respostas HTTP e ponte Android simuladas. Os cenários verificam fechamento do modal, atualização do acesso sem navegação automática, desaparecimento do botão de anúncio, início de uma sessão nova, confirmação atrasada, recompensa já verificada, vídeo incompleto e falhas de anúncio/verificação. O botão permanece bloqueado até a confirmação do servidor.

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
