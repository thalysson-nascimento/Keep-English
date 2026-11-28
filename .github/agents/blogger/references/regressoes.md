# Regressões conhecidas de Blogger

## Página publicada, mas apenas cabeçalho e rodapé visíveis

Observado em um projeto real, em novembro de 2026. O editor possuía conteúdo, o contexto público reconhecia `static_page`, título e descrição, mas o corpo entregue continha somente uma seção `no-items`. A validação da prévia não tinha exercitado a execução do widget na plataforma.

Não culpe o conteúdo colado nem peça para recriar a página antes de inspecionar essa diferença. Não foi demonstrada uma causa isolada universal para widgets vazios. Alterar apenas número de versão ou ID de widget não foi suficiente naquele caso.

Alternativa usada: documentos institucionais completos fora do widget Blog, com um único conjunto de fontes gerando o XML e a prévia. A operação continua dependente da existência das páginas publicadas, para evitar conteúdo legal servido em uma resposta 404.

## Conteúdo integrado ainda oculto pela regra do endereço

A condição `data:blog.url contains "/p/..."` não selecionou o documento no blog observado, embora o endereço estivesse correto. A versão aplicada foi confirmada no HTML público. A comparação por **título exato** (`data:blog.pageName == "TÍTULO CONFIRMADO"`), dentro de uma condição separada `data:blog.pageType == "static_page"`, resolveu o caso; o usuário confirmou o funcionamento após instalar essa revisão.

Use essa comparação como alternativa comprovada para documentos integrados e confira o título real. Não transforme os títulos, caminhos ou IDs do projeto de origem em constantes universais. A lição não prova que todo uso de `contains` seja inválido nem que todas as versões do Blogger tenham o mesmo comportamento.

## O que validar para não repetir

- Versão nova realmente aplicada, em vez de atribuir o problema a cache por suposição.
- Página com endereço e título esperados, HTTP 200 e documento presente no corpo.
- Regra de seleção com os metadados reais; prévia extraída do mesmo bloco do XML.
- Português acessível inicialmente; versão traduzida completa; só um idioma visível.
- Link de retorno real no alto à esquerda, sem depender de histórico de navegação.
- Relatório separando XML, navegador local, aceitação e resultado publicado.
