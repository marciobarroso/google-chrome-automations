# Documento de Requisitos

## Introdução

Este documento define os requisitos para o polimento visual da extensão Chrome Task Automator. O objetivo é substituir os emojis atuais por ícones profissionais da biblioteca Lucide para elementos de UI, utilizar favicons reais dos sites-alvo como referência visual nas macros, e refinar o design geral do popup para uma interface simples, limpa e moderna.

## Glossário

- **Popup**: A interface principal da extensão Chrome, exibida ao clicar no ícone da extensão na barra de ferramentas do navegador. Possui largura fixa de 350px.
- **Macro_Card**: Componente visual no Painel de Controle que representa uma macro salva, exibindo ícone do site, nome, URL e botões de ação.
- **Favicon_Service**: Módulo responsável por obter e gerenciar os favicons dos sites-alvo das macros.
- **Lucide_Icon_Renderer**: Módulo responsável por renderizar ícones SVG da biblioteca Lucide na interface do Popup.
- **Action_Palette**: Grade de botões no Editor de Macros que permite ao usuário adicionar ações à cadeia de ações.
- **Action_Chain_Item**: Componente visual que representa uma ação individual na lista de ações do Editor de Macros.
- **Icon_Picker**: Componente no Editor de Macros que permite selecionar o ícone representativo do site da macro (substituído pelo favicon automático).
- **Control_Panel**: Vista principal do Popup que lista as macros e oferece ações globais.
- **Macro_Editor**: Vista secundária do Popup para criar e editar macros.
- **Google_Favicon_API**: Serviço externo do Google que retorna o favicon de um domínio via URL `https://www.google.com/s2/favicons?domain={domain}&sz=32`.

## Requisitos

### Requisito 1: Captura Automática de Favicon ao Criar Macro

**User Story:** Como usuário, eu quero que o favicon do site atual seja capturado automaticamente ao criar uma macro, para que eu identifique visualmente a qual site cada macro pertence.

#### Critérios de Aceitação

1. WHEN o usuário cria uma nova macro, THE Favicon_Service SHALL obter a URL do favicon da aba ativa via `chrome.tabs.query` e armazená-la no campo `siteIcon` da macro.
2. IF a aba ativa não possuir um `favIconUrl` disponível, THEN THE Favicon_Service SHALL utilizar a Google_Favicon_API como fallback, construindo a URL `https://www.google.com/s2/favicons?domain={domain}&sz=32`.
3. IF tanto o `favIconUrl` da aba quanto a Google_Favicon_API falharem em fornecer um ícone, THEN THE Favicon_Service SHALL atribuir um ícone padrão Lucide "globe" ao campo `siteIcon` da macro.
4. WHEN o usuário edita o campo Target URL de uma macro existente, THE Favicon_Service SHALL atualizar o favicon automaticamente com base no novo domínio.

### Requisito 2: Exibição de Favicon nas Macro Cards

**User Story:** Como usuário, eu quero ver o favicon real do site-alvo em cada macro card, para que eu identifique rapidamente a qual site cada macro se refere.

#### Critérios de Aceitação

1. WHEN uma macro possui uma URL de favicon válida no campo `siteIcon`, THE Macro_Card SHALL exibir o favicon como uma imagem de 24x24 pixels na área de ícone do card.
2. IF o carregamento da imagem do favicon falhar, THEN THE Macro_Card SHALL exibir o ícone Lucide "globe" como fallback.
3. THE Macro_Card SHALL exibir o favicon com bordas arredondadas de 4px e fundo neutro para manter consistência visual.

### Requisito 3: Integração da Biblioteca Lucide para Ícones de UI

**User Story:** Como usuário, eu quero uma interface com ícones vetoriais consistentes e profissionais, para que a extensão tenha uma aparência moderna e coesa.

#### Critérios de Aceitação

1. THE Lucide_Icon_Renderer SHALL renderizar ícones SVG inline da biblioteca Lucide para todos os elementos de UI do Popup.
2. THE Popup SHALL substituir todos os emojis de botões de ação do Macro_Card (executar, editar, exportar, deletar) por ícones Lucide correspondentes (play, pencil, download, trash-2).
3. THE Popup SHALL substituir todos os emojis da Action_Palette por ícones Lucide correspondentes (mouse-pointer, pointer, mouse-pointer-click, arrow-up, arrow-down, clock, keyboard, type).
4. THE Popup SHALL substituir todos os emojis dos Action_Chain_Items por ícones Lucide correspondentes, mantendo os mesmos mapeamentos da Action_Palette.
5. THE Popup SHALL substituir o emoji do cabeçalho "⚡" por um ícone Lucide "zap".
6. THE Popup SHALL substituir os emojis dos botões de navegação e ações globais (+ New Macro, Import, Back, Save) por ícones Lucide correspondentes (plus, upload, arrow-left, save).

### Requisito 4: Remoção do Icon Picker Estático

**User Story:** Como usuário, eu quero que o favicon seja gerenciado automaticamente, para que eu não precise escolher manualmente um ícone genérico para cada macro.

#### Critérios de Aceitação

1. THE Macro_Editor SHALL remover a seção Icon Picker com emojis estáticos (globe, shopping, social, work, code) da interface de edição.
2. THE Macro_Editor SHALL exibir uma pré-visualização do favicon atual da macro (obtido automaticamente) na seção de metadados, como elemento somente leitura.
3. WHEN o campo `siteIcon` da macro contém uma URL de favicon, THE Macro_Editor SHALL exibir a imagem do favicon na pré-visualização.
4. IF o campo `siteIcon` não contém uma URL válida, THEN THE Macro_Editor SHALL exibir o ícone Lucide "globe" na pré-visualização.

### Requisito 5: Refinamento Visual do Popup

**User Story:** Como usuário, eu quero uma interface limpa e moderna, para que a experiência de uso da extensão seja agradável e intuitiva.

#### Critérios de Aceitação

1. THE Popup SHALL utilizar ícones Lucide com tamanho padrão de 16px para botões de ação e 18px para ícones de navegação, mantendo consistência visual.
2. THE Popup SHALL aplicar a cor `var(--color-text-secondary)` como cor padrão dos ícones Lucide, com transição para `var(--color-text)` no estado hover.
3. THE Popup SHALL manter o esquema de cores existente (variáveis CSS custom properties) sem alterações nas cores base.
4. THE Action_Palette SHALL exibir os ícones Lucide centralizados acima do label de texto em cada botão, com gap de 4px entre ícone e texto.
5. THE Action_Chain_Item SHALL exibir o ícone Lucide com cor `var(--color-primary)` para diferenciar visualmente o tipo de ação.
6. THE Popup SHALL manter todos os estilos de interação existentes (hover, focus, transições) aplicando-os aos novos ícones Lucide.

### Requisito 6: Compatibilidade do Campo siteIcon

**User Story:** Como desenvolvedor, eu quero que o campo `siteIcon` suporte tanto URLs de favicon quanto valores legados de emoji, para que macros existentes continuem funcionando após a atualização.

#### Critérios de Aceitação

1. WHEN o campo `siteIcon` de uma macro contém um valor legado (globe, shopping, social, work, code), THE Macro_Card SHALL exibir o ícone Lucide "globe" como fallback em vez do emoji antigo.
2. WHEN o campo `siteIcon` de uma macro contém uma URL começando com "http", THE Macro_Card SHALL tratar o valor como URL de favicon e exibir a imagem correspondente.
3. THE Favicon_Service SHALL distinguir entre valores legados e URLs de favicon verificando se o valor começa com "http".
4. FOR ALL macros serializadas e deserializadas, a serialização seguida de deserialização SHALL preservar o valor do campo `siteIcon` sem alteração (propriedade round-trip).
