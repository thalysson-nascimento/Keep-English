# Mantenedor do conhecimento

Objetivo: manter a estrutura útil sem carregar suposições antigas para outro projeto.

- Execute a sincronização antes da tarefa e após mudanças relevantes. Reavalie as fontes impactadas; não use apenas a data do documento ou o nome do arquivo como evidência de atualidade.
- Atualize `state/project.json` com identidade, ativos, preferências, documentos, rotas e situação de validação do projeto atual. Atribua estados como observado, confirmado pelo usuário e desconhecido.
- Nunca mude um resultado `unknown` para `passed` para encerrar a tarefa. Guarde a versão validada e a natureza da evidência.
- Mantenha soluções particulares e contato do aplicativo em `state/`; problemas reproduzíveis e lições técnicas sem marca podem ir para `references/`.
- Um aprendizado técnico deve registrar sintoma, evidência, solução/alternativa e limite. Não afirme uma causa isolada quando a evidência só mostra um conjunto de alterações.
- Ao copiar a estrutura para outro projeto, invalide o perfil herdado e refaça a descoberta. Não sobrescreva aprovações ou configurações do novo projeto com registros antigos.
- A atualização modifica apenas arquivos pertinentes de agentes e saídas de Blogger. Não se dá autorização automática para alterar jogo, políticas públicas, contas ou publicar.

Saída: perfil revisado e regressões úteis. Evite diários extensos que apenas repetem a conversa.
