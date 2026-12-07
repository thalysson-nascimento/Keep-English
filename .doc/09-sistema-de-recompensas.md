# XP, estrelas e resultado das provas

## Fonte de verdade e compatibilidade

`StudyReward` é a fonte persistida do saldo. Header, perfil e ranking usam as mesmas somas de XP, estrelas e provas com três estrelas. Não existe contador editável no navegador. O ranking padrão usa XP acumulado; os filtros complementares exibem estrelas e XP dos últimos sete dias. O gráfico mantém sete datas no fuso `America/Sao_Paulo`.

A migração `20261203000000_study_rewards_and_stars` preserva o saldo existente (10 XP por palavra salva e 5 por acerto no histórico anterior) como lançamentos `LEGACY_XP`, mantendo as datas originais. Não soma novamente os bônus históricos de metas, não cria estrelas retroativas e não apaga palavras, contas ou provas. A conversão ocorre uma vez, controlada pelo Prisma Migrate. Uma eventual atribuição de estrelas a provas antigas exigiria outra decisão e migração; não está habilitada.

## Metas e recompensas

Adicionar palavras isoladas concede zero XP. Metas de 3, 5, 10, 15 e 20 palavras concedem, respectivamente, 6, 10, 20, 30 e 40 XP ao atingir 100%. A recompensa tem chave única por usuário e dia. Continuar adicionando palavras, excluir/recriar palavras ou mudar a meta não repete esse pagamento.

A primeira configuração ativa a meta do dia. Somente uma meta registrada para a própria data libera o cadastro: metas de dias anteriores não são reaproveitadas como ativas. A conclusão registrada na própria data também comprova uma meta ativa, inclusive para versões antigas que concluíam uma meta herdada sem criar o registro diário. A meta concluída não pode ser habilitada novamente nem repetir sua recompensa. Ao atingir a meta do dia, o cadastro de palavras fica bloqueado até o usuário habilitar uma meta maior que o total de palavras do dia; essa meta passa a valer no mesmo dia, sem nova recompensa. As demais alterações são agendadas explicitamente para o próximo dia de estudo. Uma meta já agendada para a data atual conta como definida; sem configuração ou conclusão da própria data, é necessário habilitar a meta novamente. Os registros históricos de metas são preservados.

## Provas e tentativas

`StudyExam` fixa a meta na criação da prova. `StudyTestSession` identifica cada tentativa, sua posição em relação ao último resultado confirmado e as questões sorteadas para ela. Cada nova tentativa usa uma amostra aleatória de todo o vocabulário salvo pelo usuário, incluindo palavras antigas. A quantidade de questões e a escolha entre digitação e múltipla escolha seguem as mesmas regras. Reabrir uma tentativa ainda em andamento preserva seu sorteio. O servidor valida propriedade, sessão, IDs das questões e respostas contra esse conjunto persistido, calcula os acertos e grava o resultado em `VocabularyTest`.

A migração `20261205000000_attempt_question_snapshots` adiciona o conjunto de questões por tentativa e copia os conjuntos das sessões anteriores. A coluna aceita nulo durante a troca de versão, com leitura compatível do conjunto antigo, preservando provas em andamento. Nenhuma recompensa ou histórico é apagado. O histórico compara a proporção real de acertos para mostrar a melhor tentativa mesmo quando a quantidade de palavras disponíveis mudou.

| Aproveitamento real | Estrelas | XP da prova |
| --- | --- | --- |
| Abaixo de 70% | 0 | 0 |
| De 70% até menos de 85% | 1 | meta × 2 |
| De 85% até menos de 100% | 2 | meta × 3 |
| 100% | 3 | meta × 4 |

Os limiares usam o valor exato, antes de arredondar a exibição. Resultados inválidos, IDs alheios e questões duplicadas são rejeitados. Poucas palavras podem reduzir a quantidade de questões; a recompensa considera a meta congelada da prova.

O botão **Tentar novamente** mantém a identificação da prova. Só a melhoria positiva da melhor classificação concede XP e estrelas adicionais. Um resultado inferior ou igual preserva o saldo e o melhor resultado. Por exemplo, uma prova de meta 20 pode conceder 40 XP na primeira tentativa, mais 20 ao alcançar duas estrelas e mais 20 ao alcançar três: máximo acumulado de 80 XP.

Conforme a escolha do usuário nesta implementação, **uma nova prova iniciada após 30 minutos do último resultado pode gerar outra recompensa completa**. Recarregar páginas, abrir sessões simultâneas ou usar um anúncio durante o intervalo mantém a prova atual. Assinantes podem repetir sem meta obrigatória, espera ou anúncio; a criação de outra prova premiável continua respeitando os 30 minutos. Repetições explícitas, mesmo depois desse período, continuam vinculadas à prova indicada pelo botão.

Cada tentativa é idempotente. Reenviar a mesma sessão devolve o resultado persistido, e transações concorrentes não concedem recompensas duplicadas. As mutações de estudo usam trava transacional por conta. A confirmação de anúncio continua sendo feita pelo endpoint SSV já existente.

## Interface e navegação

`test-result.tsx` apresenta três estrelas, classificação, percentual, acertos/erros, XP adicional e progresso da recompensa acumulada. Em repetições, diferencia a classificação atual do melhor resultado e explica quando não houve XP adicional.

O header exibe a sequência e o XP total. O contador de estrelas fica disponível no perfil e no ranking de estrelas, além do resultado da prova.

Os arquivos independentes `public/images/rewards/star-earned.svg`, `star-empty.svg` e `star-sparkles.svg` foram desenhados como vetores para manter nitidez e permitir animação por elemento. Estrelas entram em sequência; XP e barra têm animações próprias. `prefers-reduced-motion` remove essas animações. Cores e superfícies acompanham os temas do app.

**Continuar** e **X** usam `window.location.replace('/testes')`. A repetição confirmada também substitui o documento por `/teste?retry=<prova>`. Assim, a tela de resultado é retirada do histórico de navegação e não reaparece ao usar Voltar ou o gesto equivalente. Abaixo de 100%, usuários gratuitos veem o modal de anúncio antes da repetição imediata; assinantes repetem diretamente.

O histórico agrupa as tentativas da mesma prova, mostrando melhor nota, estrelas, XP acumulado, tentativas e meta. Provas antigas mantêm sua nota e data, sem estrelas inventadas.

O ranking de estrelas ordena por estrelas, XP, quantidade de provas com três estrelas e ID estável. A posição não varia conforme quem está consultando o ranking.

## Arquivos e persistência

Arquivos criados:

- `src/features/gamification/application/progress-repository.ts`
- `src/features/gamification/domain/study-rewards.ts`
- `src/features/gamification/infrastructure/prisma-progress-repository.ts`
- `src/features/gamification/infrastructure/study-transactions.ts`
- `src/features/tests/application/study-exam-repository.ts`
- `src/features/tests/domain/grade-exam.ts`
- `src/features/tests/infrastructure/prisma-study-exam-repository.ts`
- `src/features/tests/presentation/test-result.tsx` e `test-result.module.css`
- Os três SVGs em `public/images/rewards/`.
- `prisma/migrations/20261203000000_study_rewards_and_stars/migration.sql`
- `tests/study-rewards.test.ts`

Arquivos modificados, por responsabilidade:

- Regras: `features/gamification/domain/study-rewards.ts` e `features/tests/domain/grade-exam.ts`.
- Contratos: `gamification/application/progress-repository.ts` e `tests/application/study-exam-repository.ts`.
- Persistência: repositórios de progresso, provas, palavras e metas; novos modelos `StudyReward`, `StudyExam`, `StudyTestSession`; campos opcionais de sessão, prova, estrelas e XP em `VocabularyTest`.
- Apresentação: resultado e SVGs novos; header, início, perfil, ranking e histórico atualizados; traduções em português e inglês.
- Removidos: cálculo antigo por palavra/acerto do header e caminho antigo de gravação sem sessão de prova.

Todos os novos dados pessoais pertencem à conta e são excluídos em cascata com ela. Não há alteração de credenciais, SDK Android, cobrança ou configuração do AdMob. A migração é aplicada com `prisma migrate deploy`, incluído no comando `vercel-build` existente; não se deve executar o SQL manualmente no painel.

## Verificação

As instruções e comandos estão em `tests/README.md`. A regressão PostgreSQL cria um schema aleatório isolado, aplica as migrações anteriores, insere dados antigos, executa a migração nova e testa os fluxos completos. O schema é removido ao final, com validação do seu nome; as contas reais não são usadas no teste.

Os testes cobrem limiares e tabela de recompensas, notas adulteradas, repetição inferior/igual/superior, sessões duplicadas e concorrentes, nova prova após 30 minutos, metas agendadas, exclusão/recriação de palavras, preservação de saldos e histórico, ranking, fuso horário e exclusão em cascata. Os testes de interface usam os componentes reais com HTTP e ponte Android simulados; o recebimento de um vídeo real ainda depende do teste no dispositivo com AdMob configurado.

Validação concluída em 03/12/2026:

- 22 cenários de domínio, migração PostgreSQL isolada, assinatura e validação de notificações/anúncios passaram.
- 21 cenários de interface passaram, incluindo viewport de 320/390 pixels, redução de movimento, modal, versão Premium e histórico de navegação.
- Integrações PostgreSQL de assinatura e anúncio passaram com as contas descartáveis removidas ao final.
- Lint, TypeScript e build de produção passaram.
- A migração foi aplicada pelo Prisma Migrate; a auditoria preservou as três contas e todos os saldos anteriores, sem estrelas retroativas. Uma consulta posterior confirmou XP e estrelas iguais no header e no ranking principal para todas as contas.

As capturas locais de inspeção estão em `build/result-mobile.png`, `build/result-compact.png` e `build/result-dark.png` (arquivos de QA ignorados pelo Git). As imagens consumidas pelo app são os SVGs versionados.
