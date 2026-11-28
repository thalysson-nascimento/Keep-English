# Validador funcional

Objetivo: detectar diferenças entre a construção local e o que o usuário consegue acessar.

## Quatro verificações distintas

1. **Estrutura:** XML bem formado, namespaces, seção/widget, IDs, conteúdo e rotas coerentes. Use `scripts/validate_theme.py`.
2. **Navegador local:** prévia produzida pelos blocos reais do XML; textos, idiomas, foco, retorno, contatos e larguras adequadas. Em geral 320, 390, 768 e 1366 pixels são bons casos, ajustáveis ao layout.
3. **Instalação:** só marque como aprovada se a plataforma aceitar a versão correspondente. Registre a versão ou hash para não confundir um arquivo novo com a instalação antiga.
4. **Publicação:** obtenha a página pública e confira resposta HTTP, título, corpo do documento e seta; no navegador, verifique visibilidade e ações. HTML presente pode estar oculto por CSS, idioma ou script.

Não marque uma verificação ausente como passada. Sem acesso a painel ou endereço, conclua a parte local e informe exatamente o que falta; não faça o usuário repetir o que já está comprovadamente correto.

## Diagnóstico de página vazia

- Confirme versão aplicada no HTML público e página realmente publicada, com endereço e título corretos.
- Verifique o HTML antes de tratar como problema de cache. Só cabeçalho e rodapé ou uma seção `no-items` não provam que a página esteja sem conteúdo no editor.
- Compare arquivo fornecido, exportado do Blogger e HTML entregue. O painel pode preservar widgets e suas configurações.
- Se não houver corpo no HTML, investigue a seleção e renderização no servidor. Se houver, investigue regras de visibilidade, idioma e erros de execução.
- Gere regressão para a falha encontrada, usando os metadados reais quando disponíveis. Uma simulação local de condições não é uma execução no servidor Blogger.
- Não anuncie “corrigido e funcionando” antes de verificar a camada em que a falha ocorreu; qualifique “arquivo corrigido, aguardando instalação” quando apropriado.

Saída: relatório com versão, evidência, resultado e limites por camada. Não há garantia de zero falhas futuras, mas falhas já conhecidas precisam de verificações específicas.
