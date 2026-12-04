# Pesca — Meu equipamento · 1.3 · uso pessoal

Aplicação web estática, independente, sem dependências de build, conta, API ou servidor de dados. O catálogo começa vazio.

## Abrir no Windows
1. Extraia o ZIP para uma pasta exclusiva (por exemplo `D:\Projetos\Pesca-Web`).
2. Abra PowerShell nessa pasta. Se Python estiver instalado, execute `py -m http.server 8765 --bind 127.0.0.1` e abra `http://localhost:8765` no navegador. Caso o comando `py` não exista, tente `python -m http.server 8765 --bind 127.0.0.1`.
3. Para uso imediato sem servidor, abra o arquivo independente Pesca-Web.html fornecido separadamente. O armazenamento de páginas `file:` varia entre navegadores; exporte backup. PWA exige localhost ou HTTPS.

## Cadastro e uso
- Visão geral > + Equipamento. Escolha categoria, informe nome e quantidade; acrescente especificações, foto e localização conforme disponível.
- Equipamentos > Entrada / Retirada para registrar compras, perdas, consumo, etc. Quantidade zero preserva o cadastro. Excluir é definitivo e bloqueado se o produto estiver ligado a um conjunto.
- Conjuntos > + Conjunto. Adicione os produtos e quantidades, configure modalidade e espécie, e opcionalmente reserve. Reservas não são consumo. Se o saldo diminuir abaixo da reserva, solicitação de confirmação libera reservas afetadas e preserva as montagens.
- Dados e backup > Exportar JSON, incluindo fotografias enviadas pelo usuário. Importar substitui todo o inventário após confirmação; exporte o atual primeiro. Backups JSON da v2 anterior são aceitos pelo importador, sujeito à validação dos dados.
- Dados e backup > Categorias personalizadas. Categorias técnicas padrão não podem ser apagadas.

## Hospedagem
O pacote inclui `.github/workflows/pages.yml` para testar e publicar no GitHub Pages a partir da branch `main`. Após o primeiro push, abra Settings > Pages e selecione GitHub Actions como fonte. Se o primeiro deploy falhar por Pages ainda não configurado, execute novamente o workflow em Actions. O deploy publica somente os oito arquivos estáticos listados no workflow. A publicação é realizada a partir da branch main, após aprovação dos testes. HTTPS permite service worker, cache offline e instalação PWA em navegadores compatíveis. Não envie backups ou fotos pessoais ao repositório público; mantenha-os em pasta externa.

## Dados e limitações
- IndexedDB por origem/perfil do navegador; fallback localStorage. O inventário não sincroniza entre dispositivos e não migra automaticamente de um arquivo local para um site hospedado. Use backup JSON. Limpar dados do navegador pode apagar o catálogo. Evite editar em múltiplas abas ao mesmo tempo.
- Fotos locais são redimensionadas até 1000 px e incorporadas ao backup; fotos remotas importadas dependem de conexão.
- Quantidades representam unidades inteiras; linha é contabilizada por unidade de estoque, não por metragem consumida. Campos antigos de preço e mínimo permanecem preservados nos dados, mas não são exibidos ou utilizados nos alertas da versão pessoal.
- Compatibilidade preliminar: tipo de vara, faixa de resistência nominal da linha, peso conhecido versus casting, estoque disponível. Não valida ajuste físico completo, capacidade real de linha, drag, nós, sustentação ou eficácia por espécie. Dados ausentes limitam a análise.
- Sem sincronização, recomendações automáticas por espécie, diário, manutenção ou histórico de capturas nesta versão.

## Validação
`node --check app.js`, `node --check sw.js`, `node test-rules.cjs`. Regras testadas em VM Node sem navegador. O ambiente de execução bloqueou navegação Chromium por política administrativa; QA visual, upload real de fotos, persistência IndexedDB, instalação PWA e importação/exportação ponta a ponta precisam de teste no navegador real. Não há dados fictícios incluídos. Os testes v1.1 cobrem também migração das listas, normalização e quebra de texto do PNG; não verificam a geração real da imagem.

## Novidades 1.1
- Interface compacta, cabeçalho com altura estável, filtros de categoria, visualização galeria/lista e ficha individual.
- Cadastro manual simplificado; fotos são opcionais e não são escaneadas.
- Próxima pescaria: listas independentes, data/local opcionais, tarefas organizadas por categoria, marcação de conclusão e anotações livres. Baixar imagem gera PNG localmente, incluindo as tarefas e o texto, com quebra de linhas. Listas excessivamente longas precisam ser divididas.
- Mantém o mesmo banco IndexedDB e chaves locais da versão 1.0. Backups antigos recebem uma lista de pescarias vazia; o backup v4 inclui as listas. Exporte um backup antes de atualizar.
- Sincronização entre dispositivos não implementada. O teste real do navegador foi novamente bloqueado por política administrativa.

## V1.2 — Espaço pessoal e bancada guiada

- Navegação com cinco áreas: barra lateral ampla/compacta e navegação inferior em telas estreitas. Disponibilidade e histórico em Ajustes.
- Preparação da pescaria: campos de tarefas por categoria no cadastro (uma tarefa por linha), edição direta das notas com gravação local, listas com posicionamento sticky, duplicação e vínculo com conjuntos. Vínculos não reservam unidades automaticamente.
- Exportação PNG com prévia, filtro de tarefas pendentes, anotações e conjuntos selecionados. Sem tarefas, omite o indicador 0/0.
- Bancada visual esquemática com slots por modalidade, seleção de equipamentos e componentes adicionais. A análise é preliminar; não substitui o conhecimento técnico do pescador. As quantidades ainda representam unidades, não metros de linha.
- Controles nativos preservados para teclado e dispositivos móveis, com aparência fechada estilizada. O menu aberto pode seguir o sistema operacional.
- Mesmo banco IndexedDB (`pesca-web`), chave e estrutura de dados anteriores. Novo campo opcional `kitIds` nas listas. Backups antigos continuam compatíveis. Sem conta ou sincronização entre aparelhos.

### Validação V1.2

`node --check app.js`, `node --check sw.js`, `node test-rules.cjs`: 34 assertions aprovadas (22 existentes + 12 novas). Teste funcional em Chromium com HTML/CSS/JS locais injetados e armazenamento simulado: criação de pescaria, tarefas, anotações, checklist, prévia/download PNG, montagem guiada, vínculo com conjunto, sem overflow horizontal nas larguras 960/768/390/320 px e lista sticky. O bloqueio de navegação por política do ambiente impediu teste real no endereço hospedado: confirmar IndexedDB, service worker/PWA e atualização de cache no Chrome real. Dados de teste não integram o pacote.

### V1.2.1
Seletores personalizados com teclado e fallback nativo em navegadores sem Popover API; confirmações internas; checklist unificado com categorias preservadas e exportação correspondente. Sem alteração de esquema de dados.


## V1.3 — Motor de análise técnica e sugestões
- Em Conjuntos, escolha modalidade e espécie-alvo. Use **Sugerir combinações** para comparar até quatro alternativas do catálogo, com critérios e pendências explicados. A busca mantém até 40 estados intermediários por etapa; não é exaustiva. Não inventa produtos nem reserva automaticamente. A espécie orienta recomendações qualitativas, não determina uma libragem universal. Boia cevadeira, torpedo e superfície com anzol ou artificial são reconhecidos.
- Análise em tempo real: disponibilidade, componentes pendentes, tipo de vara/recolhimento, faixa nominal da linha, casting, sustentação útil da boia, capacidade de linha de referência, drag medido e conservação. Valores em branco são desconhecidos. O peso parcial é apenas limite inferior; pese todo o conjunto com isca e ceva. As medidas opcionais `castWeight`, `floatLoad`, `dragSet` e `lineNeeded` são campos aditivos dos conjuntos, preservados no JSON; o banco e a chave não mudam. Refaça medições ao alterar componentes. Aplicar uma sugestão substitui componentes após confirmação e limpa as medidas da montagem anterior.
- **Enviar pendências** no conjunto salvo adiciona os componentes escolhidos como tarefas de preparação/conferência à pescaria selecionada, sem duplicar tarefas pendentes iguais. Não altera quantidades nem efetua compras.
- Critérios atendidos não significam segurança garantida. Uma incompatibilidade de tipo, excesso nominal ou indisponibilidade são separados de avisos e dados ausentes. Capacidade só é comparada para o diâmetro de referência; material, nós, geometria e condições reais exigem verificação. Drag máximo de catálogo não é drag regulado. A margem de 30% é heurística e não uma prescrição universal. A carga suspensa deve ser informada separadamente do peso arremessado. Não calcula metragem instalada/consumida ainda.
- Referências técnicas consultadas: Lamiglas, Rod Education (https://www.lamiglas.com/pages/rod-education); Fishing World, Fishing rod ratings (https://fishingworld.com.au/how-to/fishing-rod-ratings/); Shimano, Reel Sedona (https://fish.shimano.com/en-GB/product/reels/spinning/frontdrag/a075f00003s9eq8qai.html); Guia Pesca Esportiva, Como pescar em pesqueiro (https://guiapescaesportiva.com.br/blog/pesca-em-pesqueiro-guia-completo/). As dicas por espécie são orientações gerais, não regras normativas ou garantia de eficácia.
- Validação: 66 verificações automatizadas (38 anteriores + 28 novas); Chromium isolado com armazenamento simulado: seleção, sugestões, carga e boia, salvar, enviar pendências e não duplicar, confirmação/cancelamento, preservação da montagem e overflow em 320/390 px. IndexedDB e PWA reais ainda não foram testados nesta atualização. Sem mudanças de arquitetura, dependências ou workflow.

## V1.4 — Meus pesqueiros

- Abra **Pesqueiros / Locais → Importar lista** e selecione o CSV original do Takeout (Título, Nota, URL, Tags, Comentar) ou um JSON `pesca-manager-fishery-staging`. Não use a restauração de backup para esse JSON. O arquivo pessoal não integra o repositório.
- Importação incremental: locais com o mesmo ID ou referência/link do Maps são ignorados; os registros existentes, edições e visitas são preservados. A importação não faz pesquisa externa automática. Locais excluídos podem ser importados de novo.
- Fichas permitem editar informações gerais, preços com data e fonte, espécies, estratégias, lagos independentes e visitas datadas. As coordenadas são opcionais; cadastre o par latitude/longitude e a fonte quando verificados. Nenhuma localização ou informação comercial é inferida.
- O mapa geral utiliza Leaflet 1.9.4 via CDN com SRI e tiles OpenStreetMap sob demanda, com atribuição. Exige conexão; não baixa tiles em lote nem os inclui no cache da PWA. A lista e links funcionam independentemente do mapa. Consulte https://operations.osmfoundation.org/policies/tiles/ e https://leafletjs.com/examples-v1/quick-start/.
- Backup JSON v5 inclui o novo módulo. A restauração substitui todos os dados; exporte antes de restaurar backups antigos. Banco IndexedDB e chave anteriores preservados.
- Georreferenciamento dos 68 locais, pesquisa comercial, imagens aéreas licenciadas, mapas vetoriais detalhados, editor de marcações e módulo de manutenção são etapas futuras. A estrutura dos mapas já existe no JSON, mas não é apresentada como cartografia verificada. Não vetorize conteúdo do Google Maps sem autorização aplicável.
- Testes: 66 verificações anteriores + 24 novas; verificações extras com o CSV/JSON pessoal feitas separadamente. Interface testada em Chromium isolado com armazenamento simulado. Tiles externos, IndexedDB real e atualização da PWA precisam de validação em produção.

## V1.4.1 — Correção preventiva de atualização PWA (candidata)

- Nenhuma mudança no aplicativo funcional, CSS, navegação, dados ou mapa: `app.js`, `styles.css`, ícones e manifesto permanecem byte a byte iguais à V1.4. O HTML apenas referencia recursos versionados com integridade SHA-256.
- Service worker: cada release utiliza cache próprio; verifica os sete recursos do shell antes de instalar; não força `skipWaiting`/`clients.claim`; a nova versão assume após encerrar as abas antigas. Navegação com parâmetros de rastreamento usa o mesmo HTML do cache ativo. Não modifica IndexedDB ou localStorage. A base cartográfica continua independente e online.
- Para **toda** nova versão, execute `node prepare-pwa.cjs X.Y.Z` com número novo após finalizar os recursos. O teste de integridade detecta hashes não atualizados. Nunca reutilize número de release para bytes diferentes. `.gitattributes` fixa os finais de linha dos arquivos publicados.
- Validação: 90 verificações anteriores e testes simulados de protocolo/cache aprovados. A comparação de bytes e do HTML sem os atributos de recursos confirma que o conteúdo visual permanece idêntico. Teste real no Chromium bloqueado pela política de navegação do ambiente. **Não publicar antes de passar** `node test-browser.cjs CAMINHO_DA_V14` em Chrome real, que usa perfil temporário e dados fictícios, compara seis módulos em quatro larguras, verifica atualização com aba antiga, IndexedDB e uso offline. Nenhuma conta ou dado real do Chrome é usado. A validação final no site publicado continua necessária.

### V1.5.0 — pesquisa revisável (V1.5B)
- Em Pesqueiros, use **Importar pesquisa** (não Importar lista nem Importar backup).
- Pacote externo `pesca-manager-research-review`, schema 1: vinculação exclusivamente pelo identificador Maps original; fichas ausentes/ambíguas não são criadas nem modificadas. Não inclua o lote pessoal no Git.
- Propostas inicialmente desmarcadas. Aceite e revise individualmente; o texto original, fontes, datas e ressalvas ficam preservados na aba Pesquisa. Opcionalmente preencha um campo vazio, ou adicione um preço de referência sem substituir uma categoria existente. Coordenadas são referências pendentes de conferência visual; não representam levantamento topográfico.
- Lagos candidatos, estratégias, pendências e relatos pessoais ficam como pesquisa; não são visitas realizadas nem geometrias validadas. Campos existentes nunca são substituídos pelo importador. É possível editá-los manualmente nos editores já existentes.
- Backup v6 inclui as pesquisas. Backups anteriores continuam aceitos. Não restaure backup v6 na versão antiga: ela não reconhece o novo campo de pesquisa.
- Sem mudança de CSS, ícones, manifesto, barra lateral ou demais módulos. HTML atualizado apenas para as referências da release. Sem alteração da lógica do Service Worker, apenas versão e hashes.
- `node test-rules.cjs` e `node test-browser.cjs <diretório da V1.4.1>` são obrigatórios antes de publicar. Opcionalmente configure PESCA_RESEARCH_QA com o caminho absoluto do lote privado 01 para testes adicionais; não versionar esse arquivo.

## V1.5.1 — aplicação de pesquisas salvas

Na lista de pesqueiros, **Aplicar pesquisas salvas** apresenta uma prévia e preenche somente campos vazios, além de incluir preços de referência com rótulos ainda não cadastrados. Também disponível na aba Pesquisa para um único local. Utiliza o texto revisado armazenado, mantém as fontes originais, nunca substitui dados preenchidos, não reaplica propostas já incorporadas e não cria visitas ou lagos. Propostas inválidas ficam guardadas para revisão. As abas Estratégias e Lagos e mapas exibem os registros temáticos aceitos como documentação, sem alterar campos pessoais nem inventar geometrias. Na importação nova, **Aceitar tudo e preencher fichas vazias** seleciona todas as propostas novas e seus destinos disponíveis; o salvamento continua exigindo confirmação. O resumo de contagens das pesquisas guardadas e incorporadas permanece visível; a prévia e o resultado detalhado são apresentados na operação. Backup mantém a versão 6.

QA: `node test-rules.cjs` (com `PESCA_RESEARCH_QA` apontando para o lote privado original, inclui 35 verificações de recuperação). `node test-browser.cjs CAMINHO_BASE_V150` usa perfil temporário, servidor local e testa a migração de pesquisas salvas na V1.5.0 antes de aplicar os campos na V1.5.1. Não incluir o JSON privado no repositório.
