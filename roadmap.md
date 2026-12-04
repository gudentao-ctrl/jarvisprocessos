# Roadmap

- [x] Relatório NPS no celular: abas e campos sem cortes; 12 questões reais acessíveis em 320/390/522 px, computador e orientação horizontal; 48 respostas preservadas, sem operações de alteração; nove testes passaram.

- [ ] Corrigir envio da pesquisa que acusa perguntas obrigatórias após preenchimento; reproduzir transições rápidas e validar envio no computador/celular.

- [x] Arquivo enviado aplicado: múltiplas escolhas nas pesquisas com validação e preservação de perguntas respondidas; nove testes passaram, envio real conferido no computador/celular e dados temporários excluídos; erros existentes de publicação corrigidos.

- [x] Google Agenda: erro de redirect corrigido com modo manual e bloqueio explícito de redirecionamentos; seis testes passaram e vínculo/conflito real conferidos no preview em computador e celular; publicação solicitada, validação ao vivo pendente.

- [x] Google Agenda g_zamboni: leitura de ocorrências sem evento mestre corrigida; vínculo manual do link real salvo e conflito confirmado no computador/celular (9 compromissos futuros).

- [x] Acesso Cliente: incluir HUB 5S e NPS/eNPS no preset com leitura; QR Code local para compartilhar e baixar o link de cada pesquisa (permissões personalizadas já salvas preservadas)

- [x] Mapa: origem e responsável com seleção múltipla (escolher ou adicionar), filtros por origem e responsável, indicador visual % de ações por frente por origem/responsável na página e no PDF

- [ ] Google Agenda sem configuração: cada pessoa cola o link privado da agenda no Meu Perfil; JARVIS mostra disponibilidade dos participantes ao marcar reunião; botão "Adicionar ao Google" em cada compromisso; remover a conexão antiga que não funcionava

- [x] Avisos no celular e computador: novas solicitações/chamados para SuperAdmin e reuniões de equipe
- [x] Login: botão para mostrar a senha por alguns segundos
- [x] Sessão expira 24h após o login e pede a senha de novo

- [x] Roadmap no celular e DRE personalizado por cliente salvo na nuvem (sem dados fictícios)
- [ ] Desempenho e tempo real: nova verificação computador/celular

- [x] Segurança: testes controlados, corrigir acesso a arquivos, logos e links de ações; validar regressões sem testes de carga
- [x] Pessoas: link de NPS/eNPS da Augusto Bogo não abre no celular para responder
- [x] Desempenho: medir navegação autenticada no computador e celular, corrigir gargalos e repetir verificações; limites em PERFORMANCE_REVIEW.md
- [x] Revisão: isolar credenciais Google, autorizações e estados de retorno em armazenamento privado
- [x] Revisão: substituir persistência insegura de Pessoas e verificar criação, resposta, relatório, edição e exclusão de pesquisa
- [x] Revisão: corrigir permissões de alterações financeiras/modelos, verificar dependências e registrar limites em SECURITY_REVIEW.md
- [ ] Segurança: remover serviço legado chunk-audio ao vivo — bloqueado até publicação e verificação do app migrado
- [ ] Segurança: validar conta restrita multiempresa — depende de sessão autorizada de usuário não SuperAdmin
- [ ] Google: rotacionar credencial anteriormente exposta e validar conexão real — depende da configuração e autorização Google do responsável

- [x] Segurança: revisão inicial de permissões, links públicos e dependências; correções e limites registrados em SECURITY_REVIEW.md

- [x] RBAC granular: matriz por usuário/empresa, migração dos acessos existentes, presets e tela /admin/permissoes
- [x] RBAC granular: proteger consultas, alterações, rotas e menus; leitura restrita para Cliente
- [x] RBAC granular: revisar CRUD do SuperAdmin, auditoria e testes multiempresa de acesso negado

- [x] Horas: empresa no lugar de projeto, consultor automático, só horas próprias, filtros empresa/período/tipo
- [x] Financeiro: sem projeto, seleção de empresa (todas ativas) local à tela
- [x] SuperAdmin: ferramenta Portal e solicitações de novos usuários pendentes
- [x] Empresas: inativar/reativar com filtro de inativas (histórico preservado)
- [x] Ocultar seletor de empresa em SuperAdmin, agenda, CRM, horas e financeiro
- [x] Trava de 48h para consultores (gestor/SuperAdmin lançam em qualquer data)
- [x] Relatório PDF de faturamento por cliente (detalhado por consultor / compilado resumido)
- [x] Chamados internos para melhorias e erros, com gestão pelo SuperAdmin
- [x] SuperAdmin com acesso total para corrigir e remover dados
- [x] CRM com data de pagamento contratada e alerta financeiro por atraso
- [x] Menu lateral móvel com ferramentas filtradas pelas permissões do usuário
- [x] Bloquear páginas e dados sem permissão, inclusive por acesso direto
- [x] SuperAdmin: criar, editar, excluir usuários e enviar recuperação de senha
- [x] Cadastro: nome, CPF, nascimento, WhatsApp, e-mail e senha
- [x] Exigir login e permissão Indicadores para coleta por link
- [x] Exigir login e permissão Portal para o portal de cada cliente
- [x] SuperAdmin: editar e excluir dados nas telas existentes, inclusive desfazer faturamentos com segurança
- [x] CRM: confirmar conversão de lead fechado em empresa ativa e exibir empresas ativas
- [x] Restringir dados financeiros às áreas e usuários autorizados
- [x] Agenda: destacar reunião de alinhamento criada por gestor
- [x] Agenda pessoal: convites individuais e convite de todos os consultores
- [x] Bloco 8: Conexão de Impacto e Profundidade no lugar de Relatório Operacional
- [x] Bloco 9: Relatório Executivo Mensal em PDF no lugar de Relatório Por Empresa
- [x] Relatório Executivo Mensal: corrigir geração e permitir selecionar/editar o conteúdo do PDF
- [x] Relatório Executivo: cruzar diagnósticos das entrevistas por empresa, estruturar pelos 6 pilares informados e permitir edição do PDF
- [x] Relatório Executivo: incluir logos do cliente e da consultoria, pontos positivos, problemas e propostas de intervenção por pilar
- [x] Mapa Estratégico: ajustar o relatório ao PDF de referência sem agrupar diretrizes ou ações e preservar todas as descrições
- [x] Bloco 14: automatizar Dores, Decisões e Informações, aplicar empresa global e refinar a Matriz
- [x] Pessoas: cadastro pré-teste, aceite, tentativa única, controles de consistência e relatório combinado
- [x] Pessoas: validar identidade cadastral, eliminar resultados fictícios e individualizar integralmente os laudos
- [x] Pessoas: corrigir idade pelo nascimento cadastrado e auditar conteúdo e apresentação do PDF real
- [x] SuperAdmin: otimizar liberação de acessos com busca, catálogo de ferramentas por grupo e seleção em lote
- [x] Recuperar HUB 5S e ajustes de NPS apagados por atualização anterior; dados do 5S no banco para aparecer no celular
- [x] HUB 5S: dados do computador não apareciam no celular (LD Iluminação) — liberar 5S nos acessos antigos, recuperar dados guardados no navegador e abrir empresa padrão no celular
- [x] HUB 5S celular: botões para cadastrar foto do Padrão Ouro e tabela de rotina de limpeza direto no Portal 5S
- [x] Desempenho PC/celular: telas carregam sob demanda; PDFs e planilhas carregam só ao exportar
- [x] HUB 5S celular: visual do Portal 5S mais bonito (capa com nome, resumo em grade, atalhos de seção, ranking, mural em carrossel, cronograma em linha do tempo)
- [x] Desempenho PC/celular (2ª rodada): 25 telas sem erros no celular e no computador; atualização instantânea entre computador e celular
- [x] Execução: Registro de Reunião pessoal com transcrição no aparelho e relatório (pontos, ações, prazos, pendências, validações)
