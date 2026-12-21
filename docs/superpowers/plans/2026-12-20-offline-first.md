# Arquitetura offline-first: diagnóstico, POC e plano

Especificação: `KeepEnglish_Arquitetura_Offline_First.md`. Estado em 20/12/2026: POC validada pelo usuário em aparelho (poc4). Cadastro local e envio das metas implementados e **ainda não testados em aparelho nem com PostgreSQL**. O modo embutido do site está publicado (`7d2797f`); o endpoint `/api/study/sync` e o código Android não foram commitados nem publicados.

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
2. **Correção e exemplo.** Decidido em 20/12/2026: o celular terá frase de exemplo (etapa 3). Sem correção automática, salvo decisão contrária. A versão Web mantém as duas.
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

### APKs poc2 e poc3: tela de teste do ML Kit

- Início > "Testar tradução offline" traduz inglês e português nos dois sentidos, sem salvar nada. Provisória até o cadastro local de palavras.
- O poc3 (`versionCode` 15) remove o texto "Carregando…" ao trocar de tab e oculta a notificação do download (`QuietDownloads`), a confirmar em aparelho.
- Notificação do download: confirmada como oculta pelo usuário no aparelho em 20/12/2026.
- O poc4 (`versionCode` 16): tela de preparação na abertura, com progresso real, baixando só o português (o inglês já vem no ML Kit). Não há seleção de idioma por enquanto: só inglês e português, em decisão do usuário. Sem Wi-Fi, pede consentimento para dados móveis ou deixa continuar.
- O poc4 também acelera as tabs: skeletons do site no shell, site pré-carregado em segundo plano e troca de rota sem recarregar a página. Em produção, sem login, a troca `/login` para `/registro` levou 392 ms no Chrome do computador e manteve o mesmo documento. A exportação de `ProfileSkeleton` e `RankingSkeleton` no site não exige deploy.
- Mesma assinatura e mesmas permissões, bibliotecas alinhadas a 16 KB. Tela testada no Chrome com o ML Kit simulado; a tradução real ainda não rodou em aparelho.
- O APK passa de 3,7 para 66,5 MB porque leva a biblioteca nativa para quatro arquiteturas (cerca de 16 MB por arquitetura). Pela Play, com AAB, cada aparelho baixa só a sua.
- Falta cumprir a atribuição visual do Google antes de publicar; a tela de teste só traz o texto "Traduzido pelo Google".

### Pendente no aparelho (tabs, skeletons, notificação oculta e preparação já confirmados)

1. Instalar sobre a versão atual e confirmar que a sessão permanece.
2. Ranking abre na área da tab, sem segundo login, com o menu local clicável.
3. Voltar para a Home não recarrega o shell; voltar do Android dentro de `/jogos`.
4. Barras do sistema, teclado, rotação, tema escuro, tela dividida.
5. Modo avião: Home abre, tab avisa, retorno da conexão funciona.
6. Anúncio de abertura, anúncio recompensado na Home e em Testes, assinatura, voz, compartilhar.
7. Sair da conta em Perfil leva ao login local; entrar com outra conta não mostra dados da anterior.
8. ML Kit: baixar o português no Wi-Fi e traduzir palavras, frases e expressões em modo avião.

Também falta o teste integrado do layout embutido com banco PostgreSQL.

## Cadastro local e envio das metas (poc5)

- **Preparação do idioma:** só depois do login e só se o português ainda não estiver no aparelho.
- **Dados locais:** SQLite (`shell/src/local/`), por conta, com migrations próprias. `shell/src/local/local-api.ts` responde no aparelho às rotas de Home, palavras e meta que as telas do site já chamavam. As regras do site são importadas, não copiadas.
- **Palavra nova:** um campo, português ou inglês. Sem acento ou final típico do português, o idioma é decidido pela ida e volta da tradução. Exemplo do Tatoeba; sem internet, a palavra é salva sem exemplo e ele é buscado antes do envio.
- **Envio:** ao concluir a meta, ao excluir palavra, ao abrir ou voltar ao app, quando a internet volta e ao sair de uma tab remota. Falhas repetem com espera de 5 s até 15 min. O aviso aparece uma vez por interrupção e só com meta esperando.
- **Sem tabela de outbox nem de operações:** a linha local com `synced = 0` é a fila, gravada na mesma transação da palavra e da meta. No servidor, as chaves únicas que já existem (palavra, meta do dia e recompensa do dia) tornam a repetição inofensiva. Por isso **não há migration** no PostgreSQL.
- **Servidor:** `POST /api/study/sync` recebe metas, palavras e exclusões e devolve o estado da conta; também importa as contas atuais no primeiro uso. Recalcula a contagem, paga até 30 dias atrás e recusa datas futuras ou dados de outra conta.
- **Sessão encerrada:** o que não foi enviado fica no aparelho, ligado à conta, e sai no próximo login dela.
- `countWordsOnDay` agora conta só o próprio dia, porque metas de dias anteriores passaram a ser aceitas.
- `wordInputSchema` aceita `example: null`, que o formulário do site já enviava quando não havia exemplo.

Verificado: shell no Chrome com o SQL real em `node:sqlite` (importação, meta offline, resposta perdida sem duplicar palavra nem XP, meta maior no mesmo dia, exclusão, sessão encerrada com palavra pendente) e uma requisição real ao Tatoeba sob a política de segurança do app.

## Pendente

1. Rodar `tests/study-sync.integration.test.ts` em um PostgreSQL de teste.
2. Publicar o endpoint. **O poc5 não abre a Home sem ele.**
3. No aparelho: plugin SQLite real, qualidade da detecção de idioma com o ML Kit real, modo avião, troca de conta e a lista da POC acima.
4. Antes da loja: atribuição visual do Google, política de privacidade, segurança de dados da Play, requisitos do SQLCipher, matriz da seção 16 e APK final.

`/api/words/lookup` permanece: a Web e os APKs antigos dependem dele.
