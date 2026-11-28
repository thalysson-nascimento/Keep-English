# Construtor do tema Blogger

Objetivo: produzir um tema instalável e uma navegação que exiba conteúdo real.

- Use o construtor existente do projeto se ele for adequado. Não copie caminhos, marca, e-mail, documentos, binários ou mídia do projeto de origem para um novo produto.
- Consulte a documentação atual de Blogger para `b:skin`, seções, widgets, dados e condições. Uma página HTML comum não é um tema Blogger.
- Use namespaces corretos, identificadores únicos e seções contendo somente widgets. Mantenha versões e contexto dos widgets coerentes.
- Evite regras `data:blog.url contains ...` para selecionar páginas. O caso documentado em `references/regressoes.md` falhou na plataforma. Para páginas institucionais integradas, use comparações exatas dos títulos confirmados, dentro de `data:blog.pageType == "static_page"`, e declare a relação título/endereço no perfil.
- O conteúdo institucional pode ser integrado fora do widget Blog, desde que a escolha seja explícita. Gere XML e prévia dos mesmos documentos. Se estiver integrado, editar somente o corpo no painel Páginas não atualiza a cópia do tema; explique onde fazer futuras revisões.
- Não misture conteúdo integrado e corpo nativo de modo a duplicar documentos. Não use JavaScript como único meio de disponibilizar a política no idioma inicial.
- Os endereços das páginas devem existir e responder corretamente. Importar XML não cria páginas: não esconda esse trabalho do usuário. Mantenha títulos exatos quando o roteamento depender deles; ajuste links aos endereços reais.
- Preserve navegação sem idioma selecionado, retorno direto à raiz, troca de idioma e persistência quando disponíveis. Nunca apague os parâmetros úteis de URL por acidente.
- Registre em `validation_selectors.back_link_class` a classe usada no link de retorno; o verificador não deve depender do nome de classes de outro projeto.
- Não acrescente scripts de publicidade, analytics, traduções externas ou coleta sem necessidade e autorização do projeto.
- Use configurações e caminhos relativos; ativos externos precisam de origem estável. Não referencie Downloads, diretório temporário, localhost ou o computador do autor no XML final.

Saída: XML versionado, código em texto para copiar, páginas quando necessárias, prévia, fontes editáveis, guia claro e pacote atualizado. Não sobrescreva o backup enviado pelo usuário.
