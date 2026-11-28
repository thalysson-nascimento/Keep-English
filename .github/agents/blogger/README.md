# Agentes reutilizáveis para Blogger

Esta estrutura orienta um assistente a construir e manter um Blogger a partir do projeto em que estiver instalada. Ela reúne instruções, descoberta de arquivos e verificações executáveis; não é um grupo de processos rodando sozinho.

## Uso neste projeto

O `AGENTS.md` da raiz encaminha tarefas de Blogger para esta pasta. Em uma nova conversa de Codex que leia as instruções do repositório, um pedido como “construa o Blogger deste projeto” deve acionar o fluxo sem precisar repetir os cuidados desta conversa.

| Arquivo/pasta | Função |
| --- | --- |
| `AGENTS.md` | Coordenação, acionamento e critérios de conclusão |
| `roles/` | Análise do projeto, design, conteúdo, construção, validação e manutenção |
| `references/` | Problemas conhecidos e fontes oficiais |
| `scripts/sync_project.py` | Inventário seguro de código e marca; detecta troca de projeto e mudanças |
| `scripts/validate_theme.py` | Confere estrutura e documentos; pode inspecionar uma página pública |
| `templates/project.example.json` | Formato do perfil, sem marca ou contato de outro projeto |
| `state/` | Conhecimento local, evidências e inventário deste projeto |

## Levar para outro projeto

1. Copie `agents/blogger` para a raiz do projeto de destino.
2. Na raiz do destino, execute:

```text
python agents/blogger/scripts/sync_project.py --install-router
```

O comando cria ou acrescenta somente uma seção identificada no `AGENTS.md` da raiz, sem substituir instruções existentes. Ele também gera o inventário do destino e identifica o perfil copiado como incompatível. O assistente deverá então montar o perfil local usando os arquivos, a logo, o layout e o comportamento do novo projeto. Informações que dependem de sua decisão, como nome público ou contato ausentes, ainda podem precisar de confirmação.

Você pode deixar de copiar `state/`; ele será criado novamente. Não copie junto o produto final do projeto de origem como se fosse o modelo do outro aplicativo. Ele contém marca e documentos próprios.

## O que se atualiza

A cada tarefa de Blogger, o assistente sincroniza o inventário, examina mudanças relevantes e atualiza o perfil com as evidências encontradas. Um aprendizado técnico só vai para as referências reutilizáveis depois de ser distinguido das particularidades do projeto. Correções não geram um loop de publicação automática.

As instruções automáticas dependem de o assistente usado no destino reconhecer `AGENTS.md`. Em outro ambiente, indique explicitamente `agents/blogger/AGENTS.md` como ponto de entrada.

## Comandos de verificação

```text
python agents/blogger/scripts/sync_project.py
python agents/blogger/scripts/validate_theme.py --theme CAMINHO_DO_XML --profile agents/blogger/state/project.json
```

Os scripts usam somente a biblioteca padrão do Python 3.10 ou superior e não instalam dependências. A análise estática não interpreta todo o código do produto nem simula o processador do Blogger. Uma confirmação de funcionamento no site real deve ser registrada separadamente.
