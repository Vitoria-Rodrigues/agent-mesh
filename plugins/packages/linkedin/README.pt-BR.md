# Guia Passo a Passo do Plugin do LinkedIn (`@vitoria-rodrigues/plugin-linkedin`)

> [!NOTE]
> Versão em inglês disponível em [README.md](./README.md).

Plugin de domínio leve e orientado a HTTP para o Antigravity e Claude Code que conecta seu perfil real do LinkedIn e seus currículos locais ao agente de IA. Ele oferece auditoria de ATS, comparação de senioridade, descoberta de vagas em duas fontes (vagas oficiais do LinkedIn + publicações de recrutadores no feed), geração de relatórios em Markdown com links diretos para candidatura manual e rascunhos de abordagem a recrutadores com confirmação humana obrigatória.

---

## 1. O que o Plugin Faz por Você

O plugin funciona com baixo consumo de recursos (~25 MB de RAM em repouso, sem manter navegador aberto em segundo plano) e oferece quatro capacidades principais:

1. **Análise do Perfil e Currículos para ATS (`linkedin-profile-architect`)**: Lê seu perfil autenticado no LinkedIn e seus currículos locais para avaliar compatibilidade com sistemas de triagem automática (ATS), reescrever título (headline), resumo e experiências no padrão STAR, e mapear lacunas entre seu perfil atual e o nível desejado (Júnior, Pleno ou Sênior).
2. **Pesquisa de Vagas com Geração de Artefato (`linkedin-job-researcher`)**: Busca simultaneamente vagas oficiais do LinkedIn e publicações de pessoas contratando no feed, respeitando a quantidade exata que você pedir (de `1` a `50`), e gera um artefato Markdown organizado com resumo da vaga, requisitos e link direto para você se candidatar manualmente.
3. **Pontuação de Aderência e Triagem (`linkedin-job-operator`)**: Compara seu perfil e currículos contra vagas abertas, calcula um **Fit Score de 0 a 100** com justificativa transparente e classifica as oportunidades em níveis de prioridade (Tier 1, Tier 2, Tier 3 ou Descartadas).
4. **Abordagem a Recrutadores com Segurança (`linkedin-outreach-operator`)**: Analisa o perfil de recrutadores ou gestores de contratação e redige notas de conexão (até 300 caracteres) ou mensagens diretas personalizadas, exigindo sua confirmação explícita antes de qualquer envio.

> [!IMPORTANT]
> **Candidatura 100% Manual**: O plugin nunca envia currículos nem aciona o "Candidatura Simplificada" (Easy Apply) automaticamente. Você sempre recebe os links diretos para revisar e se candidatar com total controle.

---

## 2. Pré-requisitos

Antes de instalar, verifique se você possui os seguintes itens no seu computador:

| Requisito | Versão / Detalhes | Obrigatório | Finalidade |
| :--- | :--- | :---: | :--- |
| **Node.js** | `>= 20.0.0` (`22 LTS` ou `24 LTS` recomendado) | Sim | Executa o servidor MCP nativo, o launcher e o script de login. |
| **pnpm** | `>= 10.0.0` | Sim | Gerencia as dependências do monorepo e os comandos de build. |
| **Google Chrome** ou **Microsoft Edge** | Instalação padrão de desktop | Sim (para ler seu perfil) | Utilizado uma única vez no `pnpm linkedin:login` e para atualizar o cache do seu perfil em modo invisível (~2 a 5 segundos). |
| **Playwright** | Instalado automaticamente via `pnpm install` | Sim (para ler seu perfil) | Carregado sob demanda apenas durante o login inicial e renovação do cache do perfil. |
| **Firecrawl API Key** | Chave `FIRECRAWL_API_KEY` em `firecrawl.dev` | Opcional | Acelera e amplia a busca de publicações de recrutadores no feed (sem a chave, o plugin usa DuckDuckGo Lite automaticamente). |

---

## 3. Passo a Passo de Instalação e Configuração

### Passo 1: Clonar o Repositório e Instalar as Dependências

Abra o terminal e execute:

```bash
git clone https://github.com/Vitoria-Rodrigues/agent-mesh.git
cd agent-mesh
pnpm install
```

Esse comando instala todas as dependências do workspace, incluindo os componentes necessários para o login único do LinkedIn.

### Passo 2: Configurar as Variáveis de Ambiente (`.env`)

Na raiz do repositório, copie o arquivo de exemplo para criar o seu `.env` local:

```bash
# Linux / macOS
cp .env.example .env

# Windows (PowerShell)
Copy-Item .env.example .env
```

O plugin já vem configurado com padrões seguros e leves (`LINKEDIN_ENGINE=native`, cache de perfil de 1 hora e importação automática de sessão). Caso tenha uma chave do Firecrawl, você pode preencher `FIRECRAWL_API_KEY` no arquivo `.env` para melhorar a descoberta de posts de recrutadores.

> [!WARNING]
> Nunca faça commit do arquivo `.env`, de cookies de sessão ou de currículos pessoais no Git. Todos os seus dados privados ficam isolados fora do repositório, na pasta `~/.antigravity/data/linkedin` (Windows: `C:\Users\<seu-usuario>\.antigravity\data\linkedin`).

### Passo 3: Compilar o Servidor MCP do LinkedIn

Compile o servidor MCP nativo do LinkedIn executando:

```bash
pnpm mcp:linkedin:build
```

Se preferir compilar todos os servidores MCP do repositório de uma só vez:

```bash
pnpm mcp:build
```

### Passo 4: Fazer Login Único no LinkedIn (Para Ler Seu Perfil Real)

Para que o agente consiga ler seu perfil real do LinkedIn (headline, sobre, experiências, competências e formação), execute o comando de login uma única vez:

```bash
pnpm linkedin:login
```

O que acontece ao rodar esse comando:

1. Uma janela isolada do Google Chrome (ou Microsoft Edge) abre automaticamente na página de login do LinkedIn.
2. Você faz login normalmente na sua conta, inclusive passando por verificação em duas etapas (2FA) se houver.
3. Assim que o login termina, o script salva sua sessão localmente em `$PLUGIN_DATA/session.json`, valida seu perfil e fecha a janela do navegador automaticamente.

Saída esperada no terminal:

```text
[linkedin:login] Opened chrome at https://www.linkedin.com/login
[linkedin:login] Sign in to your LinkedIn account in the browser window. The window will close automatically once login succeeds...
[linkedin:login] Session saved locally to ~/.antigravity/data/linkedin/session.json
[linkedin:login] Verified profile: Seu Nome (https://www.linkedin.com/in/seu-perfil)
```

> [!TIP]
> Você só precisa rodar `pnpm linkedin:login` uma vez. O cookie de sessão (`li_at`) costuma durar meses. Depois do primeiro acesso, as consultas ao seu perfil são lidas do cache local em ~5 ms, sem abrir navegador.

**Alternativa sem abrir navegador**: Se preferir, copie o valor do cookie `li_at` diretamente do seu navegador (`DevTools -> Application -> Cookies -> https://www.linkedin.com`) e defina `LINKEDIN_SESSION_COOKIE=<valor>` no arquivo `.env`.

### Passo 5: Adicionar Seus Currículos no Cofre Local (Recomendado)

Para que o plugin analise seu currículo junto com o seu LinkedIn, salve seus arquivos de currículo (nos formatos `.md`, `.txt` ou `.pdf`) na pasta abaixo:

- **Windows**: `C:\Users\<seu-usuario>\.antigravity\data\linkedin\resumes\`
- **Linux / macOS**: `~/.antigravity/data/linkedin/resumes/`

Sugestão de nomes para manter múltiplos currículos organizados por foco:

- `curriculo-geral.pdf` (ou `resume-general.md`)
- `curriculo-frontend.md`
- `curriculo-backend.md`
- `curriculo-fullstack.md`

### Passo 6: Validar a Instalação

Confirme que o servidor MCP e o manifesto do plugin estão válidos:

```bash
pnpm --filter @vitoria-rodrigues/mcp-linkedin run typecheck
pnpm plugins:validate
```

### Passo 7: Como Começar a Usar

Com o plugin ativo no Antigravity ou Claude Code, você não precisa memorizar nomes de ferramentas nem comandos técnicos. Basta escrever em linguagem natural (em português ou inglês) o que deseja fazer. O agente reconhece automaticamente o contexto do LinkedIn e aciona a skill e as ferramentas certas.

---

## 4. Guia de Prompts Prontos para Usar

Abaixo estão exemplos práticos de prompts que você pode copiar, adaptar para a sua realidade e enviar diretamente ao agente. Em cada caso, explicamos o que o plugin executa e o que você ganha com o resultado.

---

### Exemplo 1: Verificar se o Currículo e o LinkedIn Passam no ATS

Use este prompt quando quiser auditar se o seu currículo local e o seu perfil do LinkedIn estão bem estruturados para sistemas de triagem automática (ATS) como Gupy, Workday, Greenhouse, Lever e LinkedIn Recruiter.

**Prompt de exemplo:**

```text
Analise meu perfil atual do LinkedIn e o currículo salvo no meu cofre local.
Verifique se ambos estão aprovaveis para sistemas de triagem ATS considerando vagas de Desenvolvedor Full Stack (TypeScript, React e Node.js).
Avalie:
1. Estrutura de seções, datas e legibilidade para robôs de ATS.
2. Presença e densidade das principais palavras-chave técnicas da área.
3. Inconsistências entre o que está no meu currículo e no meu LinkedIn.
4. Sugira uma nova headline, melhorias no resumo e reescreva os 3 principais pontos das minhas experiências usando o método STAR.
```

**O que o plugin faz:**
- Ativa a skill `linkedin-profile-architect`.
- Executa `get_my_profile` para ler seu perfil real do LinkedIn (headline, resumo, experiências, formação e competências).
- Executa `list_resumes` e `get_resume_content` para ler o currículo armazenado em `$PLUGIN_DATA/resumes/`.
- Cruza os dados com a matriz de palavras-chave e regras de parsing de ATS ([`references/reference/ats-keyword-matrix.md`](./references/reference/ats-keyword-matrix.md)).

**Como isso ajuda você:**
- Identifica erros silenciosos que fazem currículos serem reprovados antes de um humano ler (títulos de seção fora do padrão, datas ambíguas, excesso ou falta de palavras-chave).
- Alinha seu currículo com seu LinkedIn para evitar divergências de cargos, datas ou tecnologias.
- Entrega textos prontos para copiar e colar na headline, no "Sobre" e nas experiências com foco em impacto mensurável (Situação, Tarefa, Ação e Resultado).

---

### Exemplo 2: Comparar Seu Perfil com Perfis de Júnior, Pleno ou Sênior na Área

Use este prompt quando quiser entender em qual nível de senioridade o mercado tende a enquadrar seu perfil hoje e o que falta para alcançar o próximo degrau (ou se posicionar melhor no nível desejado).

**Prompt de exemplo:**

```text
Leia meu perfil do LinkedIn e meu currículo local e faça uma comparação detalhada do meu perfil atual com o que o mercado exige para profissionais de nível Júnior, Pleno e Sênior na área de Engenharia de Software Backend (Node.js / TypeScript / Cloud).
Quero receber:
1. Em qual nível (Júnior, Pleno ou Sênior) meu perfil atual se encaixa melhor hoje e por quê.
2. Uma tabela comparativa entre o que eu já demonstro e o que é esperado em cada nível.
3. As principais lacunas técnicas e de posicionamento (gap analysis) para eu me destacar em vagas de nível Pleno e Sênior.
4. Um plano prático de ajustes no perfil e de projetos/competências para fechar essas lacunas.
```

**O que o plugin faz:**
- Ativa a skill `linkedin-profile-architect` e, se necessário, consulta vagas reais da área (`search_jobs`) para calibrar os requisitos atuais de mercado.
- Extrai seu histórico real via `get_my_profile` e `get_resume_content`.
- Executa uma análise de lacunas (gap analysis) comparando suas entregas, stack, escopo de responsabilidade e palavras-chave com as expectativas de cada nível.

**Como isso ajuda você:**
- Traz clareza objetiva sobre como recrutadores enxergam sua senioridade a partir do que está escrito no seu perfil (muitas vezes o profissional já atua como Pleno ou Sênior, mas descreve o perfil como Júnior).
- Mostra exatamente quais tecnologias, arquiteturas ou evidências de impacto faltam para destravar entrevistas no nível desejado.
- Evita que você perca tempo ajustando pontos irrelevantes, priorizando o que realmente gera retorno nas buscas de recrutadores.

---

### Exemplo 3: Criar um Artefato com Vagas Personalizadas (Quantidade, Localidade, Área, Nível e Modelo de Trabalho)

Use este prompt quando quiser receber um documento Markdown organizado com uma lista sob medida de oportunidades (incluindo vagas oficiais e posts de recrutadores no feed) e links diretos para candidatura manual.

**Prompt de exemplo:**

```text
Pesquise exatamente 15 vagas no LinkedIn (incluindo vagas oficiais e publicações de recrutadores no feed) e gere um artefato Markdown estruturado para eu me candidatar manualmente.
Use os seguintes critérios:
- Quantidade de vagas: 15
- Área de atuação: Desenvolvimento Frontend (React, TypeScript, Next.js)
- Nível de atuação: Pleno
- Localidade: Brasil
- Modelo de trabalho: remoto
- Período de publicação: última semana

Para cada oportunidade no artefato, inclua: breve descrição da vaga, lista de requisitos principais, origem (vaga oficial ou post de recrutador) e o link direto de candidatura.
```

**Parâmetros que você pode adaptar livremente no prompt:**

| Critério | Exemplos de valores aceitos |
| :--- | :--- |
| **Quantidade de vagas** | Qualquer número exato de `1` a `50` (ex.: `5`, `10`, `15`, `25`). |
| **Área de atuação** | Frontend, Backend, Full Stack, Dados, QA, DevOps, Design de Produto, Marketing, etc., junto com as tecnologias ou ferramentas desejadas. |
| **Nível de atuação** | Estágio, Júnior, Pleno, Sênior, Especialista, Staff, Tech Lead, Gerente. |
| **Localidade** | Cidade, estado, país ou região (ex.: `São Paulo`, `Brasil`, `Portugal`, `América Latina`, `Global`). |
| **Modelo de trabalho** | `remoto` (`remote`), `híbrido` (`hybrid`), `presencial` (`on-site`) ou `qualquer` (`any`). |
| **Período de publicação** | `últimas 24 horas`, `última semana` ou `último mês`. |

**O que o plugin faz:**
- Ativa a skill `linkedin-job-researcher`.
- Executa `search_opportunities_combined` via motor HTTP nativo (sem abrir navegador), combinando vagas oficiais (`search_jobs`) e posts de pessoas contratando (`search_job_posts`), respeitando exatamente o limite solicitado (`total_limit`).
- Busca os detalhes completos de cada oportunidade (`get_job_details`) para extrair requisitos e URLs reais de candidatura.
- Gera um artefato Markdown pronto para consulta (com tabela resumo no topo + seção detalhada por vaga).

**Como isso ajuda você:**
- Economiza horas de busca manual e filtragem de anúncios repetidos ou fora do seu modelo de trabalho.
- Descobre vagas "ocultas" que recrutadores e tech leads publicam apenas no feed do LinkedIn antes mesmo de virarem anúncio formal.
- Centraliza todas as vagas em um único documento limpo para você revisar requisitos e se candidatar manualmente no seu ritmo.

---

### Exemplo 4: Calcular Fit Score (0 a 100) e Ranquear Vagas Contra Seu Perfil

Use este prompt quando quiser priorizar em quais vagas vale mais a pena investir tempo adaptando o currículo e se candidatando primeiro.

**Prompt de exemplo:**

```text
Busque 10 vagas híbridas ou remotas para Engenharia de Dados Pleno em São Paulo.
Compare cada vaga com o meu perfil do LinkedIn e com o meu currículo local.
Calcule um Fit Score de 0 a 100 para cada oportunidade, explique os motivos da nota (pontos fortes e requisitos que faltam) e classifique as vagas em Tier 1 (prioridade máxima), Tier 2 (boa aderência), Tier 3 (desafio) e Descartadas.
```

**O que o plugin faz:**
- Ativa a skill `linkedin-job-operator`.
- Lê seu perfil (`get_my_profile`) e currículos (`get_resume_content`), busca as oportunidades (`search_jobs`, `search_job_posts`, `get_job_details`) e aplica o algoritmo de pontuação ponderada:
  - Pré-requisitos técnicos obrigatórios: **50%**
  - Aderência ao domínio e tipo de problema: **25%**
  - Diferenciais e tecnologias desejáveis: **15%**
  - Logística (modelo de trabalho, localização e fuso): **10%**

**Como isso ajuda você:**
- Evita candidaturas "no escuro", direcionando sua energia para as vagas com maior chance real de entrevista (Tier 1: Fit Score >= 85%).
- Mostra exatamente qual requisito está puxando sua nota para baixo em cada vaga, ajudando você a destacar experiências relevantes antes de aplicar.

---

### Exemplo 5: Reescrever Experiências no Padrão STAR

Use este prompt quando seu perfil ou currículo tiver descrições genéricas (como "responsável por manter sistemas") e você quiser transformá-las em realizações de alto impacto.

**Prompt de exemplo:**

```text
Leia a seção de experiências do meu perfil do LinkedIn e reescreva os bullets dos meus dois últimos cargos usando o framework STAR (Situação, Tarefa, Ação e Resultado).
Mantenha estritamente os fatos reais do meu histórico, sem inventar métricas, e sinalize onde eu posso preencher números reais (como redução de tempo, ganho de performance ou volume de usuários).
```

**O que o plugin faz:**
- Ativa a skill `linkedin-profile-architect` e lê sua experiência via `get_my_profile`.
- Reestrutura cada item seguindo o modelo STAR sem fabricar cargos, certificações ou resultados fictícios.

**Como isso ajuda você:**
- Transforma listas de tarefas comuns em evidências concretas de impacto técnico e de negócio, que é o principal critério avaliado por recrutadores e gestores técnicos.

---

### Exemplo 6: Abordar Recrutadores com Mensagens Personalizadas (Com Confirmação Humana)

Use este prompt quando quiser enviar um convite de conexão ou mensagem para um recrutador ou gestor de uma vaga específica sem parecer spam genérico.

**Prompt de exemplo:**

```text
Analise o perfil do recrutador com o identificador "nome-do-recrutador" no LinkedIn e compare com meu perfil.
Redija uma nota de conexão personalizada com menos de 300 caracteres destacando minha experiência em TypeScript e arquitetura de APIs, mencionando o interesse na vaga aberta no time dele.
Apenas me mostre o rascunho para revisão e não envie nada sem a minha confirmação.
```

**O que o plugin faz:**
- Ativa a skill `linkedin-outreach-operator`.
- Lê o perfil do destinatário (`get_person_profile`) e o seu perfil (`get_my_profile`).
- Redige a nota respeitando o limite rigoroso de 300 caracteres do LinkedIn (ou até 600 caracteres para InMail) e aguarda sua aprovação explícita antes de acionar `connect_with_person` ou `send_message` com `confirm_send: true`.

**Como isso ajuda você:**
- Aumenta significativamente a taxa de aceite e resposta de recrutadores ao substituir mensagens genéricas por abordagens objetivas e contextualizadas.
- Garante segurança total: nenhuma mensagem ou convite sai da sua conta sem você ler e autorizar antes.

---

## 5. Resumo das Skills e Ferramentas Disponíveis

| Skill | Quando é Acionada Automaticamente | Principais Ferramentas MCP |
| :--- | :--- | :--- |
| [`linkedin-profile-architect`](./skills/linkedin-profile-architect/SKILL.md) | Auditoria de ATS, melhoria de headline/resumo, reescrita STAR, comparação Júnior/Pleno/Sênior e alinhamento de currículo. | `get_my_profile`, `list_resumes`, `get_resume_content` |
| [`linkedin-job-researcher`](./skills/linkedin-job-researcher/SKILL.md) | Pesquisa de quantidade exata de vagas (oficiais + posts no feed) e geração de artefato Markdown com links de candidatura. | `search_opportunities_combined`, `search_jobs`, `search_job_posts`, `get_job_details` |
| [`linkedin-job-operator`](./skills/linkedin-job-operator/SKILL.md) | Cálculo de Fit Score (0 a 100), triagem em Tiers e descarte de vagas irrelevantes. | `search_jobs`, `search_job_posts`, `get_job_details`, `get_my_profile`, `dismiss_job` |
| [`linkedin-outreach-operator`](./skills/linkedin-outreach-operator/SKILL.md) | Rascunho e envio (com confirmação) de convites de conexão, mensagens diretas e respostas a recrutadores. | `get_person_profile`, `connect_with_person`, `send_message`, `reply_to_conversation` |

---

## 6. Segurança, Privacidade e Limites de Proteção

O plugin impõe regras técnicas rígidas para proteger sua conta e seus dados pessoais:

- **Proibição de Candidatura Automática**: Nenhuma ferramenta envia currículos ou aciona Easy Apply em seu nome. A proteção é reforçada no nível de hooks ([`hooks.json`](./hooks.json)).
- **Confirmação Humana Obrigatória em Mensagens**: Convites (`connect_with_person`), mensagens (`send_message`) e respostas (`reply_to_conversation`) só são disparados após sua aprovação explícita.
- **Isolamento de Dados Privados**: Cookies (`session.json`), cache do perfil (`profile-cache.json`) e currículos (`resumes/`) ficam restritos à pasta local `$PLUGIN_DATA` e nunca são gravados em repositórios Git nem exibidos em logs.
- **Proteção Contra Bloqueio (Anti-Bot)**: A busca de vagas usa requisições HTTP leves com cache em memória e concorrência controlada (`1-4` requisições), evitando comportamentos agressivos que possam gerar bloqueios na conta.

---

## 7. Solução de Problemas Comuns

| Sintoma / Código de Erro | Causa Provável | Como Resolver |
| :--- | :--- | :--- |
| `session_missing` | Ainda não existe `session.json` nem `LINKEDIN_SESSION_COOKIE` configurado. | Execute `pnpm linkedin:login` no terminal e faça login na janela do Chrome. |
| `session_expired` | O cookie `li_at` salvo expirou ou foi revogado. | Execute `pnpm linkedin:login` novamente para renovar a sessão local. |
| `session_challenged` | O LinkedIn solicitou uma verificação de segurança adicional. | Execute `pnpm linkedin:login`, conclua a verificação no navegador e tente novamente. |
| `rate_limited` (`429`) | Muitas consultas ao perfil em um intervalo curto. | Aguarde alguns minutos e evite forçar atualização (`refresh: true`) repetidamente. |
| Dados do perfil desatualizados | O perfil está sendo servido do cache local (TTL padrão de 1 hora). | Peça ao agente para atualizar os dados do seu perfil do LinkedIn ignorando o cache (`refresh: true`). |
| Currículo não encontrado | Arquivo não salvo na pasta do cofre ou formato não suportado. | Salve o arquivo em `.md`, `.txt` ou `.pdf` dentro de `~/.antigravity/data/linkedin/resumes/` (ou `C:\Users\<seu-usuario>\.antigravity\data\linkedin\resumes\`). |

---

## 8. Documentação Relacionada

- [English Quick-Start Cheatsheet (`README.md`)](./README.md)
- [LinkedIn MCP Server (`@vitoria-rodrigues/mcp-linkedin`)](../../../mcp/servers/linkedin/README.md)
- [Regras de Domínio do LinkedIn (`rules/AGENTS.md`)](./rules/AGENTS.md)
- [Documentação Diátaxis — Tutorial de Início Rápido](./references/tutorials/getting-started-with-linkedin-plugin.md)
- [Documentação Diátaxis — Matriz de Palavras-Chave ATS](./references/reference/ats-keyword-matrix.md)
- [Documentação Diátaxis — Ferramentas MCP e Variáveis de Ambiente](./references/reference/mcp-tools-and-configuration.md)
- [Documentação Diátaxis — Salvaguardas de Segurança e Anti-Bot](./references/explanation/safety-guardrails-and-anti-bot-design.md)
- [Visão Geral de Plugins](../../README.md)
- [Raiz do Monorepo Agent Mesh](../../../README.md)
