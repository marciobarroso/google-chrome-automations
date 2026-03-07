# ⚡ Task Automator — Chrome Extension

Uma extensão Chrome para criar, gerenciar e executar macros de automação em páginas web. Construída com TypeScript puro, Manifest V3, e sem frameworks de UI.

## Funcionalidades

- Criação e edição visual de macros com cadeia de ações
- 9 tipos de ação: mover cursor, clique esquerdo/direito/duplo, scroll up/down, esperar, digitar texto, pressionar tecla
- Execução automática de macros com barra de progresso
- Loop configurável: executar uma vez, N vezes, ou indefinidamente
- Filtragem contextual por domínio (mostra macros relevantes para o site atual)
- Sincronização cross-device via Chrome Storage Sync
- Importação/exportação de macros em JSON
- Seletor visual de coordenadas (click-to-pick no site alvo)
- Ícones SVG via Lucide (inline, sem dependência externa)
- Favicons automáticos dos sites via Google Favicon API
- Compatibilidade retroativa com ícones legados
- Editor flutuante de macros em janela separada (floating window)

## Tecnologias

- TypeScript
- Chrome Extension Manifest V3
- Vite (bundling)
- Vitest + fast-check (testes unitários e property-based)
- Lucide Icons (SVG inline)
- Google Favicon API

## Pré-requisitos

- Node.js 18+
- npm
- Google Chrome

## Instalação e Desenvolvimento Local

```bash
# Clonar o repositório
git clone <url-do-repositorio>
cd google-chrome-automations

# Instalar dependências
npm install

# Executar testes
npm test

# Verificar tipos (lint)
npm run lint

# Build da extensão
npm run build
```

## Carregar no Chrome (Modo Desenvolvedor)

1. Abra `chrome://extensions/` no Chrome
2. Ative o **Modo do desenvolvedor** (toggle no canto superior direito)
3. Clique em **Carregar sem compactação**
4. Selecione a pasta `dist/` do projeto
5. A extensão aparecerá na barra de ferramentas do Chrome

> Após cada alteração no código, execute `npm run build` e clique no botão de **recarregar** (🔄) na página de extensões.

## Estrutura do Projeto

```
src/
├── background/       # Service worker (roteamento de mensagens, execução)
├── content/          # Content script (executor de ações, seletor visual)
├── models/           # Tipos e interfaces TypeScript
├── popup/            # UI do popup (painel de controle, editor de macros)
│   ├── faviconService.ts   # Serviço de favicons (Google Favicon API)
│   ├── lucideIcons.ts      # Ícones SVG inline (Lucide)
│   ├── macroEditor.ts      # Editor de macros
│   ├── popup.ts            # Painel de controle principal
│   ├── popup.html          # HTML do popup
│   └── popup.css           # Estilos do popup
├── editor/           # Editor de macros em janela flutuante
├── services/         # Serviços (storage, validação, gerenciamento)
└── utils/            # Utilitários (serialização, domain matching, action chain)
```

## Testes

```bash
# Executar todos os testes (234 testes em 27 arquivos)
npm test

# Executar testes em modo watch
npm run test:watch
```

Os testes incluem:
- Testes unitários para cada módulo
- Testes property-based com fast-check (6 propriedades de corretude)

## Publicar na Chrome Web Store

### 1. Preparar o pacote

```bash
# Build de produção
npm run build

# Criar arquivo ZIP da pasta dist
cd dist && zip -r ../task-automator.zip . && cd ..
```

### 2. Criar conta de desenvolvedor

1. Acesse o [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole)
2. Pague a taxa única de registro (US$ 5)
3. Verifique sua identidade

### 3. Enviar a extensão

1. No Developer Dashboard, clique em **Novo item**
2. Faça upload do arquivo `task-automator.zip`
3. Preencha as informações:
   - **Nome**: Task Automator
   - **Descrição**: Crie e execute macros de automação em páginas web
   - **Categoria**: Produtividade
   - **Idioma**: Português (Brasil)
4. Adicione screenshots da extensão (mínimo 1, tamanho 1280x800 ou 640x400)
5. Adicione um ícone promocional (128x128)

### 4. Revisão e publicação

1. Clique em **Enviar para revisão**
2. A revisão do Google leva de 1 a 3 dias úteis
3. Após aprovação, a extensão estará disponível na Chrome Web Store

> **Dica**: Para atualizações, incremente a `version` no `manifest.json` e repita o processo de upload.

## Scripts Disponíveis

| Comando | Descrição |
|---------|-----------|
| `npm test` | Executa todos os testes (vitest run) |
| `npm run test:watch` | Executa testes em modo watch |
| `npm run lint` | Verifica tipos TypeScript (tsc --noEmit) |
| `npm run build` | Build da extensão para dist/ |

## Licença

MIT