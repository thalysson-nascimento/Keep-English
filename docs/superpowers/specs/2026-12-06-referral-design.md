# Indicação de amigos — design

Data: 2026-12-06

## Intenção

Trazer novos alunos que realmente estudam. Quem indica um amigo ganha 7 dias de
Premium, mas só depois que o amigo indicado **cumprir a primeira meta diária**.
O Premium por indicação é concedido pelo próprio app (nossa API e nosso banco),
sem nenhuma integração com o Google Play ou o Play Console, e sem cobrança.

## Objetivos

- Link de convite pessoal, válido por 7 dias.
- Compartilhamento pela janela nativa do Android (escolher WhatsApp, Instagram etc.).
- Recompensa: 7 dias de Premium para quem indicou, liberados quando o amigo cumpre
  a primeira meta diária.
- **Cumulativo:** cada amigo que cumprir a primeira meta soma mais 7 dias ao
  Premium por indicação. Não há limite de amigos nem bloqueio para indicar.
- Banner roxo na Home, acima do card "Palavras anotadas", no máximo uma vez por
  semana, só para quem ainda não fez nenhuma indicação.
- Card de indicação no Perfil, onde fica o link e o status.

## Fora do escopo

- Recompensa para o amigo indicado.
- Adiar a cobrança de quem já assina pelo Play (API `subscriptions.defer`).
- Painel de administração ou relatórios de indicação.

## Anti-objetivos

- Uma conta falsa gerar Premium sem estudar.
- Qualquer alteração na assinatura do Google Play do usuário.

## Abordagens consideradas

1. **Premium concedido pelo app (escolhida).** Uma tabela no banco guarda o
   período de Premium da indicação. A checagem de premium passa a ser
   "assinatura do Play ativa **ou** Premium de indicação ativo". Simples, sem
   dependência externa e com o mesmo comportamento no web e no Android.
2. Adiar a cobrança no Play (`subscriptions.defer`): só funciona para quem já
   assina, que não é o público do banner. Descartada.
3. Códigos promocionais do Play Console: são gerados à mão em lotes e não dá para
   emitir um por indicação. Descartada.

## Regras

1. **Link.** Ao tocar em "Indicar amigo", o servidor devolve o link ativo do
   usuário ou cria um novo. O link vale 7 dias a partir da criação. Formato:
   `{BETTER_AUTH_URL}/registro?ref=CODIGO`. O código é aleatório, curto e único.
2. **Sem bloqueio.** O usuário pode indicar a qualquer momento, inclusive com
   Premium de indicação ativo. Depois que o link vence, o botão gera um novo.
3. **Cadastro do amigo.** O código só é aceito se o link existir e não estiver
   vencido, se a conta for **nova** (criada naquele momento) e se não for o próprio
   dono do link. Vale para o cadastro por email e pelo Google. Um link vencido não
   bloqueia o cadastro, só não cria a indicação.
4. **Recompensa.** Quando o amigo indicado cumpre a **primeira** meta diária, na
   mesma transação que grava a meta cumprida, a indicação é marcada como
   convertida e quem indicou ganha 7 dias de Premium.
5. **Acúmulo.** Os 7 dias começam no fim do Premium por indicação que já estiver
   ativo, ou agora, se não houver nenhum. Exemplo: com Premium até dia 10, um novo
   amigo leva até dia 17. Cada amigo do mesmo link conta separadamente. Uma mesma
   pessoa só gera recompensa uma vez, porque só pode ser indicada uma vez.
6. **Assinante do Play.** O banner não aparece para quem já é premium. O card do
   Perfil continua disponível. Se um assinante indicar alguém, o Premium de
   indicação é gravado normalmente, mas não muda nada enquanto a assinatura
   estiver ativa.

## Como fica no código

### Banco (Prisma, migração nova)

- `ReferralLink`: `id`, `code` (único), `referrerId` → User, `createdAt`,
  `expiresAt`. Índice em `(referrerId, expiresAt)`.
- `Referral`: `id`, `linkId` → ReferralLink, `referrerId` → User,
  `referredUserId` → User (**único**: uma pessoa só pode ser indicada uma vez),
  `createdAt`, `convertedAt?`, `premiumStartsAt?`, `premiumEndsAt?`.
  Índice em `(referrerId, premiumEndsAt)`. O Premium de indicação está ativo se
  existir uma indicação com `premiumStartsAt <= agora < premiumEndsAt`. O fim
  total é o maior `premiumEndsAt`.
- Todas as relações com `onDelete: Cascade`.

### Feature `src/features/referral/`

- `domain/referral.ts`: regras puras (duração de 7 dias, se o link está válido,
  cálculo do início e do fim do próximo período acumulado, se o banner deve
  aparecer).
  Sem Prisma, React ou Next.
- `application/`: contratos e schemas Zod das respostas da API.
- `infrastructure/`: repositório Prisma, `attachReferral` (chamada no cadastro) e
  `convertReferral(transaction, userId)` (chamada na meta diária).
- `presentation/`: `referral-banner.tsx` (Home), `referral-card.tsx` (Perfil) e
  o botão de compartilhar.

### Pontos de integração

- **Cadastro:** a página `/registro` lê `?ref=` e grava o código num cookie
  temporário (7 dias, `SameSite=Lax`), para que ele sobreviva ao redirecionamento
  do login com Google. O hook `databaseHooks.user.create.after` em
  `src/core/auth/auth.ts` lê o cookie da requisição, chama `attachReferral` e o
  cookie é apagado. Uma falha nesse passo nunca impede o cadastro. (Quem for
  implementar deve confirmar na versão instalada do Better Auth, 1.7, que o
  contexto do hook `after` traz os headers da requisição também no retorno do
  Google.)
- **Meta diária:** `rewardDailyGoal` em
  `src/features/gamification/infrastructure/study-transactions.ts` chama
  `convertReferral(transaction, userId)` logo depois de criar a
  `DailyGoalCompletion`. Ela já roda com o lock por conta, o que evita
  conversão duplicada.
- **Premium:** `getUserEntitlements` e `getBillingStatus` em
  `src/features/billing/infrastructure/billing-service.ts` passam a usar
  `hasPremiumAccess(subscription) || referralPremiumActive`. A resposta de status
  ganha `referralPremiumEndsAt` (ou `null`) para o card de assinatura mostrar
  "Premium por indicação até DD/MM".
- **API:** `GET /api/referral` devolve o status (link ativo, se pode indicar,
  Premium até quando, quantos amigos converteram, se já indicou alguém). `POST /api/referral/link` devolve ou
  cria o link. Ambos
  validam a sessão no servidor e nunca recebem `userId` do navegador.
- **Compartilhar:** `navigator.share({ title, text, url })`. Se não existir ou
  der erro (exceto quando o usuário cancela), o link é copiado e aparece "Link
  copiado".
- **Banner semanal:** a data em que o banner foi mostrado ou fechado fica no
  `localStorage` (`referral-banner-seen-at`). Ele volta depois de 7 dias. Aparece
  só se `GET /api/referral` disser que o usuário nunca indicou e não é premium.
- **Textos:** chaves novas em `src/shared/i18n/messages.ts`, em inglês e pt-BR.

### Layout aprovado

Banner roxo escuro (`#4c1d95`, sombra `#2e1065`), texto branco:
- Topo: selo "🎁 PRESENTE PRA VOCÊ" à esquerda e X branco num círculo à direita.
- Meio: "Estude junto com um amigo e ganhe Premium grátis" e o ingresso dourado
  `+7 DIAS PREMIUM` (`#fcd34d`), com animação leve de flutuar (desligada com
  `prefers-reduced-motion`).
- Rodapé: separado por linha tracejada. Bolinha "+" à esquerda e o botão
  "INDICAR AMIGO", com ícone de compartilhar, à direita.
- Círculos decorativos e estrelinhas no fundo.
- Cores novas viram variáveis em `src/shared/styles/tokens.css`.

## Testes

- Regras do domínio (`node:test` + `tsx`, o padrão em `tests/`): validade do link, recompensa só na primeira meta,
  acúmulo (o novo período começa no fim do atual, ou agora se não houver
  nenhum), autoindicação, frequência do banner.
- `convertReferral`: a primeira meta dá 7 dias, a segunda meta do mesmo amigo não
  dá nada e dois amigos somam 14 dias.
- Entitlements: premium com o Play, com indicação, com os dois e sem nenhum.

## Decisões minhas (para você conferir)

- O link usa `/registro?ref=` em vez de uma rota nova `/convite/...`.
- A frequência do banner fica no aparelho (`localStorage`), não no banco: em dois
  aparelhos ele pode aparecer duas vezes na mesma semana.
- Fechar o banner pelo X conta como "visto nesta semana".
