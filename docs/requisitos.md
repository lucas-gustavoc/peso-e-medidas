# Documento de Requisitos — App de Acompanhamento de Peso e Medidas

## 1. Visão Geral

Aplicativo web **mobile-first** (PWA), com arquitetura preparada para empacotamento futuro em **Android (via Capacitor)**, voltado para o acompanhamento pessoal da evolução de peso, medidas corporais e composição corporal ao longo do tempo.

O aplicativo adota uma abordagem **100% neutra** — sem metas obrigatórias nem classificações visuais de "bom" ou "ruim" — atendendo igualmente pessoas focadas em perda de peso, ganho de massa muscular ou manutenção/recomposição corporal.

Na primeira versão (MVP), todos os dados são armazenados **localmente no dispositivo** (offline-first), mas o modelo de dados e a arquitetura são projetados desde o início para suportar **sincronização em nuvem agnóstica de provedor** no futuro, inclusive com uso simultâneo entre Web e Android.

---

## 2. Escopo

### 2.1 Escopo do MVP (v1)
- Perfil único local por instalação, com acesso imediato (sem login ou PIN).
- Catálogo padrão configurável de métricas (peso, circunferências e composição corporal) + criação de métricas customizadas.
- Lançamento manual rápido, flexível e parcial (com data/hora livre, datas retroativas, múltiplos lançamentos no mesmo dia e notas opcionais).
- Histórico completo com edição e exclusão de registros.
- Gráficos de linha individuais por métrica com filtros de período e linha de tendência/média móvel opcional.
- Cards de resumo numérico neutro no período selecionado.
- Comparativo lado a lado de todas as medidas entre duas datas.
- Backup/restauração local em JSON e exportação em CSV.
- Interface minimalista, responsiva, PT-BR, sistema métrico (`kg`, `cm`, `%`), tema claro/escuro/automático e funcionamento 100% offline (PWA).

### 2.2 Fora de Escopo no MVP (Previsto para Evoluções Futuras)
- Sincronização em nuvem (Supabase, Firebase, API própria ou Google Drive) e autenticação de conta.
- Empacotamento e publicação na Google Play Store via Capacitor.
- Alternância de unidades (`lb`, `in`) e múltiplos idiomas na interface.
- Fotos de progresso.
- Metas numéricas e indicadores de objetivo.
- Gráficos combinados (múltiplas métricas sobrepostas) e cálculo de IMC.
- Múltiplos perfis locais ou modo profissional.

---

## 3. Requisitos Funcionais (RF)

### RF01 — Acesso e Perfil Local
- **RF01.1:** O aplicativo deve abrir diretamente na tela principal, sem exigir cadastro, login ou PIN.
- **RF01.2:** Na primeira inicialização, o sistema deve gerar automaticamente um identificador local de usuário (`userId` em UUID v4) para associar todos os registros e facilitar futura vinculação a uma conta sincronizada.

### RF02 — Catálogo de Métricas e Personalização
- **RF02.1:** O sistema deve disponibilizar um catálogo padrão pré-configurado dividido em categorias:
  - **Peso:** Peso corporal (`kg`).
  - **Circunferências (`cm`):** Pescoço, Ombros, Peito/Tórax, Cintura, Abdômen, Quadril, Braço Esquerdo, Braço Direito, Antebraço Esquerdo, Antebraço Direito, Coxa Esquerda, Coxa Direita, Panturrilha Esquerda, Panturrilha Direita.
  - **Composição Corporal (opcional):** Percentual de Gordura Corporal (`%`), Massa Magra (`kg`).
- **RF02.2:** O usuário deve poder ativar ou desativar quais métricas aparecem no formulário de registro rápido, sem perder o histórico de métricas desativadas.
- **RF02.3:** O usuário deve poder criar métricas customizadas informando nome, categoria e unidade (`kg`, `cm` ou `%`), bem como editar nome/ordem ou arquivar métricas customizadas.
- **RF02.4:** Deve ser possível reordenar as métricas ativas para priorizar o que o usuário registra com mais frequência.

### RF03 — Registro Manual Flexível
- **RF03.1:** Deve existir um botão de ação rápida (`+`) sempre acessível para iniciar um novo lançamento em poucos toques.
- **RF03.2:** O lançamento deve ser **parcial e independente**: o usuário pode registrar apenas o peso, apenas uma ou algumas circunferências, apenas composição corporal, ou vários valores simultaneamente em uma única ação.
- **RF03.3:** O usuário deve poder definir livremente a **data e hora** do registro (padrão: data e hora atuais), permitindo lançamentos retroativos.
- **RF03.4:** O sistema deve permitir **múltiplos registros da mesma métrica no mesmo dia**.
- **RF03.5:** O lançamento deve aceitar uma **nota/observação livre** opcional em texto curto (ex.: *"em jejum"*, *"pós-treino"*, *"semana de viagem"*).
- **RF03.6:** Campos numéricos devem aceitar separador decimal tanto por vírgula (`,`) quanto por ponto (`.`), exibindo formatação em PT-BR e impedindo valores negativos ou inválidos.

### RF04 — Histórico e Manutenção de Dados
- **RF04.1:** O usuário deve poder visualizar todo o histórico de lançamentos em ordem cronológica reversa, com filtros por métrica e por período.
- **RF04.2:** Cada registro deve exibir data, hora, métrica(s), valor(es) e nota (quando houver).
- **RF04.3:** O usuário deve poder **editar** valor, data/hora e nota de qualquer registro existente.
- **RF04.4:** O usuário deve poder **excluir** qualquer registro, com confirmação explícita (ou opção imediata de desfazer). Internamente, a exclusão deve ser lógica (*soft delete*) para suportar sincronização futura.

### RF05 — Gráficos e Resumos Numéricos Neutros
- **RF05.1:** O sistema deve apresentar um **gráfico de linha individual** para a métrica selecionada, com eixo horizontal proporcional ao tempo real (dias sem medição não criam pontos zerados nem distorcem o espaçamento temporal).
- **RF05.2:** Devem existir filtros rápidos de período: **7 dias**, **30 dias**, **90 dias**, **1 ano** e **Tudo**.
- **RF05.3:** O gráfico deve oferecer um alternador simples para exibir/ocultar uma **linha de tendência / média móvel** (ex.: média móvel de 7 dias ou suavização exponencial) para facilitar a leitura em meio a oscilações diárias.
- **RF05.4:** Ao tocar/passar o cursor sobre um ponto do gráfico, deve exibir tooltip com data/hora, valor exato e nota associada (se existir).
- **RF05.5:** Caso existam múltiplos registros da mesma métrica no mesmo dia, todos devem permanecer preservados no histórico; no gráfico, os pontos devem respeitar seu timestamp (ou permitir agregação diária transparente sem perda de dados).
- **RF05.6:** Junto ao gráfico, o sistema deve exibir **cards de resumo numérico 100% neutros** para o período selecionado:
  - Último valor registrado (com data);
  - Variação no período (absoluta e percentual, ex.: `-1,4 kg (-1,8%)` ou `+0,8 cm (+2,1%)`, sem usar cores de juízo de valor como verde/vermelho);
  - Valor mínimo no período;
  - Valor máximo no período;
  - Média no período.

### RF06 — Comparativo Entre Duas Datas
- **RF06.1:** Deve existir uma tela ou seção dedicada para comparar todas as métricas registradas entre **duas datas** (Data A vs. Data B).
- **RF06.2:** Por padrão, o comparativo deve pré-selecionar o **primeiro registro disponível** vs. o **registro mais recente** de cada métrica.
- **RF06.3:** O usuário deve poder escolher livremente duas datas de referência; para cada métrica, o sistema exibe o valor registrado naquela data (ou o mais próximo anterior dentro de uma janela/último conhecido até aquela data, indicando claramente a data real da medição) e a variação neutra (`+` / `-` e `%`).

### RF07 — Backup Local, Exportação e Importação
- **RF07.1:** O usuário deve poder **exportar um backup completo em JSON**, contendo todas as definições de métricas (padrão e customizadas), registros ativos (e metadados necessários) e versão do schema (`schemaVersion`).
- **RF07.2:** O usuário deve poder **importar um arquivo JSON** de backup, com validação prévia de integridade/versão e escolha entre:
  - **Mesclar (Merge):** incorpora registros novos e atualiza registros existentes mantendo o mais recente (`updatedAt`);
  - **Substituir:** sobrescreve a base local após confirmação explícita.
- **RF07.3:** O usuário deve poder **exportar os dados em CSV** (UTF-8 com BOM, compatível com Excel e Google Sheets), contendo colunas como `data_hora`, `metrica`, `categoria`, `valor`, `unidade`, `nota`.

### RF08 — Aparência e Preferências
- **RF08.1:** O usuário deve poder alternar o tema visual entre **Sistema (Automático)**, **Claro** e **Escuro**.
- **RF08.2:** As preferências devem ser persistidas localmente.

---

## 4. Requisitos Não Funcionais (RNF)

### RNF01 — Offline-First e PWA
- O aplicativo deve funcionar 100% offline após o primeiro carregamento, utilizando Service Worker e Manifesto Web (instalável na tela inicial do Android/desktop como PWA).
- Operações de leitura, escrita e renderização de gráficos devem ocorrer localmente com resposta imediata (< 100 ms em uso típico).

### RNF02 — UX Mobile-First e Simplicidade
- Design limpo, minimalista e responsivo:
  - **Mobile:** navegação por barra inferior (*bottom navigation*) + botão `+` de fácil alcance com o polegar.
  - **Desktop:** navegação lateral ou superior adaptada, aproveitando o espaço sem poluir a interface.
- Fluxo de registro otimizado para exigir o mínimo de toques possíveis (ex.: abrir `+`, digitar o peso, salvar).

### RNF03 — Portabilidade para Android (Capacitor)
- A lógica de negócio e a interface devem ser independentes do ambiente de execução.
- Recursos que diferem entre Web e Android nativo (ex.: download/compartilhamento de arquivos JSON/CSV, armazenamento persistente) devem ser isolados em **adapters de plataforma**, permitindo substituí-los futuramente por plugins do Capacitor (`@capacitor/filesystem`, `@capacitor/share`, etc.) sem reescrever telas ou regras de negócio.
- Layout deve respeitar áreas seguras (*safe areas* / `env(safe-area-inset-*)`) para telas com notch e barra de gestos do Android.

### RNF04 — Preparação para Internacionalização (i18n) e Unidades
- Embora o MVP seja exibido apenas em **PT-BR** e no **sistema métrico (`kg`, `cm`, `%`)**:
  - Os valores devem ser persistidos sempre em **unidades canônicas** (`kg`, `cm`, `%`), convertendo apenas na camada de apresentação quando novas unidades (`lb`, `in`) forem suportadas.
  - Textos da interface e formatação de números/datas (`Intl.NumberFormat`, `Intl.DateTimeFormat`) devem ser centralizados para facilitar tradução futura.

### RNF05 — Preparação para Sincronização Futura (Sync-Ready)
- Toda entidade persistida deve seguir o padrão **offline-first agnóstico de provedor**:
  - Chaves primárias geradas no cliente com **UUID v4** (evitando colisões entre dispositivos).
  - Timestamps em **UTC ISO-8601** (`createdAt`, `updatedAt`).
  - **Soft delete** via campo `deletedAt` (tombstone) para propagar exclusões entre dispositivos.
  - Controle de estado de sincronização (`syncStatus`: `'local' | 'pending' | 'synced'`) e versionamento de estrutura (`schemaVersion`).
- A camada de persistência deve ser acessada exclusivamente via interfaces de repositório, desacoplando a UI do IndexedDB e permitindo acoplar um motor de sincronização (*Sync Engine*) no futuro.

### RNF06 — Privacidade e Confiabilidade
- Nenhum dado pessoal de saúde é enviado a servidores externos no MVP.
- O app deve exibir lembrete discreto ou acesso fácil na tela de Configurações incentivando backups periódicos em JSON enquanto a sincronização em nuvem não existir.

---

## 5. Modelo de Dados Conceitual (Pronto para Sync)

### Campos Base Comuns (Metadata de Sync)
Todas as entidades sincronizáveis compartilham:
- `id`: `string` (UUID v4)
- `userId`: `string` (UUID v4 do perfil local)
- `createdAt`: `string` (UTC ISO-8601)
- `updatedAt`: `string` (UTC ISO-8601)
- `deletedAt`: `string | null` (UTC ISO-8601 quando excluído logicamente)
- `syncStatus`: `'local' | 'pending' | 'synced'`

### Entidades Principais

1. **`MetricDefinition` (Definição de Métrica)**
   - Campos base de sync
   - `slug`: `string | null` (identificador estável para métricas do catálogo padrão, ex.: `'weight'`, `'waist'`, `'body_fat'`)
   - `name`: `string` (ex.: `"Peso"`, `"Cintura"`)
   - `category`: `'weight' | 'circumference' | 'body_composition' | 'custom'`
   - `canonicalUnit`: `'kg' | 'cm' | '%'`
   - `isSystem`: `boolean` (indica se faz parte do catálogo padrão)
   - `isActive`: `boolean` (exibida no formulário rápido)
   - `sortOrder`: `number`

2. **`MeasurementEntry` (Registro Individual de Medição)**
   - Campos base de sync
   - `metricId`: `string` (referência a `MetricDefinition.id`)
   - `sessionId`: `string | null` (UUID opcional que agrupa medições inseridas juntas no mesmo salvamento, facilitando exibição agrupada no histórico sem engessar lançamentos independentes)
   - `recordedAt`: `string` (UTC ISO-8601 — data e hora da medição)
   - `value`: `number` (armazenado na `canonicalUnit` da métrica)
   - `note`: `string | null` (observação opcional associada ao registro)

3. **`AppSettings` (Preferências Locais)**
   - `userId`: `string` (UUID v4 gerado na 1ª execução)
   - `theme`: `'system' | 'light' | 'dark'`
   - `locale`: `'pt-BR'`
   - `unitSystem`: `'metric'` (preparado para `'imperial'` no futuro)
   - `defaultPeriod`: `'7d' | '30d' | '90d' | '1y' | 'all'`
   - `showTrendLine`: `boolean`
   - `schemaVersion`: `number`

### Estratégia para Sincronização Futura
- **Granularidade por registro individual (`MeasurementEntry`):** evita conflitos quando o usuário registra peso no Android e medidas na Web no mesmo dia.
- **Resolução de conflitos:** *Last-Write-Wins (LWW)* baseado em `updatedAt` (UTC) por entidade, com propagação de exclusões via `deletedAt`.
- **Provedor agnóstico:** compatível com REST/GraphQL próprio, Supabase, Firebase ou sincronização de deltas em nuvem pessoal.

---

## 6. Arquitetura e Stack Recomendada

- **Framework Web:** React + TypeScript + Vite.
- **PWA:** `vite-plugin-pwa` para funcionamento offline e instalação na tela inicial.
- **Persistência Local:** IndexedDB (ex.: Dexie.js) acessado via camada de **Repositórios** desacoplados da UI.
- **Gráficos:** Biblioteca responsiva e leve compatível com React e touch (ex.: Recharts ou ECharts).
- **Empacotamento Android (Futuro):** Capacitor, aproveitando 100% da interface e regras de negócio e adicionando apenas adapters nativos para arquivos/compartilhamento.

### Separação em Camadas
```text
UI (Telas / Componentes)
   ↓
Domínio / Serviços (Cálculos de resumo, tendência, comparativo, import/export)
   ↓
Interfaces de Repositório (MetricRepository, MeasurementRepository, SettingsRepository)
   ↓
Adapters de Plataforma (IndexedDB | Exportação Web/Capacitor | Futuro Sync Engine)
```

---

## 7. Mapa de Navegação (Telas do MVP)

1. **Evolução (Tela Inicial)**
   - Seletor rápido da métrica (padrão: Peso).
   - Filtros de período (`7d`, `30d`, `90d`, `1 ano`, `Tudo`) + toggle de linha de tendência.
   - Gráfico de linha limpo com tooltip interativo.
   - Cards de resumo numérico neutro (Último valor, Variação, Mínimo, Máximo, Média).
2. **Comparar**
   - Seletores de Data A e Data B (padrão: primeiro registro vs. mais recente).
   - Lista/tabela comparativa neutra de todas as medidas com variação absoluta e percentual.
3. **Histórico**
   - Lista cronológica reversa de registros/sessões com notas.
   - Filtros por métrica e período; ações rápidas de editar e excluir.
4. **Configurações**
   - Gerenciamento de métricas (ativar/desativar, reordenar, criar customizadas).
   - Tema (Sistema / Claro / Escuro).
   - Dados e Backup (Exportar JSON, Importar JSON, Exportar CSV).
5. **Ação Global `+` (Modal/Drawer de Registro Rápido)**
   - Seletor de data e hora (padrão: agora).
   - Campos das métricas ativas (preenchimento parcial permitido).
   - Campo opcional de nota/observação.
   - Botão de salvar com feedback imediato.
