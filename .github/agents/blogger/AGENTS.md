# Coordenação de agentes para Blogger

## Escopo e acionamento

Use estas instruções em tarefas de Blogger deste repositório. Não exigem plugin, serviço pago nem execução paralela. Os agentes em `roles/` são responsabilidades que o assistente pode exercer sequencialmente. Delegue a agentes separados somente quando o usuário, as instruções aplicáveis e as ferramentas permitirem; a arquitetura não depende dessa disponibilidade.

Primeiro leia `README.md` e execute, a partir da raiz do projeto:

```text
python agents/blogger/scripts/sync_project.py
```

Depois leia `state/inventory.json` e `state/project.json`, se existir. O inventário apenas aponta arquivos: não interpreta sozinho o produto, não comprova comportamento e não altera o aplicativo.

## Fluxo

1. **Analista:** `roles/analista.md`. Reconheça o projeto e as evidências reais. Registre o perfil local em `state/project.json` com o `project_key` do inventário atual.
2. **Designer:** `roles/designer.md`. Use a marca e o layout deste projeto, respeitando o que o usuário já aprovou.
3. **Conteúdo e privacidade:** `roles/conteudo.md`, quando houver documentos legais ou alegações sobre o produto. Separe fatos da implementação, declarações do usuário e pontos ainda não verificados.
4. **Construtor:** `roles/construtor.md`. Produza um tema Blogger, páginas reais, conteúdo completo e instruções de instalação coerentes.
5. **Validador:** `roles/validador.md`. Verifique o XML, rotas, conteúdo, idiomas e, quando disponível, o resultado publicado. Falha de exibição exige diagnóstico, não mais instruções para o usuário recolar conteúdo sem evidência.
6. **Mantenedor:** `roles/mantenedor.md`. Atualize o perfil e os aprendizados pertinentes após resultados confirmados.

Carregue os papéis conforme a tarefa. Uma mudança pequena não exige refazer design ou documentos sem motivo. Uma nova marca ou alteração de práticas de dados exige reanálise pertinente.

## Portabilidade e atualização de contexto

O material reutilizável é este arquivo, `README.md`, `roles/`, `references/`, `scripts/` e `templates/`. `state/` é um retrato local e **não é um modelo para novos projetos**.

Se `state/project.json.project_key` diferir de `state/inventory.json.project_key`, considere o perfil herdado de outro projeto: não use seu nome, e-mail, domínio, logo, textos legais, recursos ou aprovações. O sincronizador marca essa divergência, preservando o arquivo para revisão. Recrie o perfil a partir do projeto de destino; não edite o perfil antigo para fingir que continua válido.

Mesmo quando a chave do projeto coincide, uma mudança em `source_digest` exige examinar os arquivos relevantes antes de reutilizar conclusões sobre funcionalidades e dados. Reexecute a sincronização no início de uma tarefa e após mudanças relevantes. Isso não é um serviço permanente em segundo plano.

## Regras essenciais

- Sem nome, contato ou logo herdados em arquivos reutilizáveis. Nunca promova uma suposição a fato confirmado.
- Não leia `Signing`, chaves, credenciais, `.env`, cookies, perfis de navegador ou bases pessoais para descobrir o produto. Use fontes públicas ou de desenvolvimento apropriadas.
- Não anuncie backend, login, ranking real, pagamento, classificação etária, certificação ou disponibilidade sem evidência. Também não transforme tudo o que falta no produto em texto desnecessário na página pública.
- Dados locais não eliminam o tratamento de SDKs. Termos não substituem consentimento, configuração infantil ou funcionamento real.
- Confira regras e APIs atuais em fontes oficiais quando a tarefa depender delas. Os links de `references/fontes.md` são pontos de partida, não prova de que uma regra continua igual.
- Preserve o layout aprovado nas correções funcionais. Gere imagens somente quando necessário ao pedido, mantendo a marca fornecida.
- XML válido, prévia funcionando, importação aceita e site publicado funcionando são verificações diferentes. Registre cada uma; nunca declare a última com base na primeira.
- Não publique, troque o tema ao vivo ou altere conta/configurações externas apenas porque este arquivo descreve o procedimento. Respeite a autorização atual e os controles das ferramentas.

## Saída de uma construção completa

Entregue XML versionado, conteúdos necessários, prévia, instruções simples, relatório de validação com limites e pacote de instalação. Use caminhos relativos ao repositório nas configurações. Não escreva material de Blogger dentro dos arquivos do jogo.

Após construir o XML, use o verificador portátil:

```text
python agents/blogger/scripts/validate_theme.py --theme CAMINHO_DO_XML --profile agents/blogger/state/project.json
```

Para uma página pública já autorizada como alvo da tarefa, acrescente `--public-url URL --page CHAVE_DA_PAGINA`. Esse teste faz somente leitura HTTP, não autentica e não publica.
