# Arquitetura offline-first: diagnóstico, POC e plano

Especificação: `KeepEnglish_Arquitetura_Offline_First.md`. Estado em 20/12/2026: POC implementada e compilada, **ainda não validada em aparelho Android**. Nada foi commitado nem publicado.

## Diagnóstico: onde a especificação difere do código

| Especificação | Código real | Consequência |
| --- | --- | --- |
| App Capacitor com `server.url` | Java nativo com uma WebView; não havia Capacitor, `webDir` nem npm | Capacitor 8.7.1 foi introduzido, mantendo pacote, assinatura, anúncios, cobrança, voz e compartilhamento. O 9 exige Node 24 (a máquina tem 22). O build passa a usar JDK 21 |
| Preservar OAuth | Só existe e-mail e senha no Better Auth | Nenhum deep link de OAuth é necessário |
| Sessão possivelmente separada, com troca de código | O cookie é por host e as WebViews do app compartilham o `CookieManager` | Chamadas nativas usam o mesmo cookie `HttpOnly`. Sem CORS, sem token no JavaScript, sem mudança no servidor. Quem já está logado continua logado |
| ML Kit substitui a consulta de palavras | `/api/words/lookup` também corrige a ortografia e busca frase de exemplo | ML Kit só traduz (decisão 2) |
| Enviar meta concluída mais tarde | `POST /api/words` só aceita o dia corrente e usa a hora do servidor | Exige endpoint em lote com data do estudo (decisão 1) |
| Novas palavras após a meta vão em lotes | Após a meta, o cadastro bloqueia até habilitar uma meta maior | As palavras seguintes pertencem à nova meta e só são liberadas quando ela for atingida |
| Aprender Português | `Word.word` é sempre inglês; provas, voz e jogos também | A escolha muda a direção e os textos; o dado continua com inglês em `word` |

## Decisões do usuário

1. **Data e XP de metas concluídas offline.** Proposta: o servidor aceita a data informada pelo app por até 30 dias, recalcula contagem e XP, e paga no máximo uma meta por dia. Risco: adiantar ou atrasar o relógio do celular permite ganhar XP de dias passados.
2. **Correção e exemplo.** Proposta: no celular a palavra fica sem correção automática e sem frase de exemplo. A versão Web mantém as duas.
3. **Meta incompleta.** Pela especificação, as palavras de um dia sem meta concluída ficam só no celular: não aparecem em Palavras, provas, ranking nem no navegador, e somem se o app for desinstalado. Proposta: cumprir a regra, mostrando essas palavras na Home local e enviando-as junto com a próxima meta concluída, com a data original e sem XP retroativo.

## POC

- Android, em `C:\Users\thalysson\projetos\app-keep-english-offline` (worktree, branch `offline-first-poc`). A pasta original não mudou.
- Web: `(main)/layout.tsx`, `app-shell.tsx`, `app-shell.module.css`. O user agent com `KeepEnglishShell/` omite cabeçalho e menu; não altera autorização.
- O shell importa os componentes reais do site sem cópia. A cópia da última Home em `localStorage` é provisória, até o SQLite.

### Verificado

- Shell no Chrome em 360x640, 412x915 e 915x412: login local, Home, área da tab entre cabeçalho e menu, voltar, tela cheia, aviso offline, Home offline, saída da conta limpa os dados locais. A parte nativa foi simulada.
- Better Auth com adaptador em memória: login gera cookie persistente `Secure; HttpOnly`; origem do shell continua recusada (403).
- Rotas remotas e caminhos de API permitidos: testes unitários Java.
- Release compila com R8; assinatura igual à do APK atual (SHA-256 `fc141ba8...674b85`), `versionCode` 13, sem `server.url`, 3,7 MB.
- Site: TypeScript, ESLint, `next build` e 23 testes unitários.

### Pendente: exige aparelho e o site com o modo embutido publicado

1. Instalar sobre a versão atual e confirmar que a sessão permanece.
2. Ranking abre na área da tab, sem segundo login, com o menu local clicável. Sem o deploy, aparecem dois menus.
3. Voltar para a Home não recarrega o shell; voltar do Android dentro de `/jogos`.
4. Barras do sistema, teclado, rotação, tema escuro, tela dividida.
5. Modo avião: Home abre, tab avisa, retorno da conexão funciona.
6. Anúncio de abertura, anúncio recompensado na Home e em Testes, assinatura, voz, compartilhar.
7. Sair da conta em Perfil leva ao login local; entrar com outra conta não mostra dados da anterior.

Também falta o teste integrado do layout embutido com banco PostgreSQL.

## Etapas após validar a POC

1. **Servidor:** `POST /api/study/sync` em lote, com tabela de operações e unicidade por usuário/operação, na mesma transação e trava de `study-transactions.ts`; `GET /api/study/snapshot` para importar a conta. Testes de integração em PostgreSQL.
2. **Dados locais:** `@capacitor-community/sqlite` 8.1.1, migrations, dados por conta, implementando `WordsRepository`, `DailyGoalsRepository` e `ProgressRepository`. `getHomeData` e as demais regras são reutilizadas sem cópia.
3. **Tradução:** `@capacitor-mlkit/translation` 8.2.2, tela de idioma, atribuição do Google.
4. **Outbox:** `@capacitor/network` e `@capacitor/app`, elegibilidade por meta, backoff e recuperação de envios interrompidos.
5. **Migração e release:** importação retomável, política de privacidade, segurança de dados da Play, requisitos do SQLCipher, matriz da seção 16 em aparelho, APK final.

`/api/words/lookup` permanece: a Web e os APKs antigos dependem dele.
