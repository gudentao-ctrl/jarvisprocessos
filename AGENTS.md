<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Fluxo de Sincronização Automática com o Lovable
- **Sempre validar o build** (`npm run build`) antes de finalizar tarefas de código para garantir que o preview do Lovable não quebre.
- **Sempre realizar commit e push automático** (`git push origin main`) ao concluir qualquer alteração de código ou configuração.
- O usuário deve apenas abrir a interface do Lovable e clicar em "Publicar", sem necessidade de comandos git manuais.

## Matriz de Oportunidades
- Itens derivados dos fluxos guardam origem única; ao reverter uma aprovação, a ação é preservada e apenas desvinculada para evitar perda de trabalho.

## Avaliação de Pessoas
- Dados pessoais, respostas e resultados de candidatos ficam somente no banco protegido; links públicos usam token e funções validadas para impedir exposição e repetição da tentativa.
- Relatórios de Pessoas só podem ser exibidos após conclusão real; nunca gerar escores de demonstração ou preencher resultados ausentes.
- Assessment demographics must come from the candidate record, with calendar age calculated by the shared assessment-age helper; this prevents fixed dates and divergent report ages.
- Assessment PDFs must use embedded Unicode fonts, paginated text, explicit protocol alerts and descriptive-scale labels; this preserves legibility and prevents unsupported normative claims.

## Access management
- Treat the versioned per-user, per-company permission matrix as the authorization source; enforce its tool and CRUD actions in both server functions and database policies so navigation controls are never the security boundary.

- Keep access editing exclusively on `/admin/permissoes`; the SuperAdmin overview links there instead of duplicating permission forms. This prevents legacy controls from conflicting with the granular matrix.
- Public assessment writes must revalidate invitation and candidate identity, use server-measured elapsed time and update only unfinished records; this prevents invitation-only tampering and duplicate completion.
- Pin audited transitive dependency versions with package overrides and use the official patched SheetJS distribution; registry-only scans cannot verify that distribution.
- Validate password-recovery redirects against explicit application origins in the shared URL helper; never trust all tenants of a shared hosting domain.
- Keep Google credentials and user tokens in service-role-only tables accessed through authenticated server-only helpers; shared document stores must never contain OAuth secrets.
- People modules persist through company-and-action-scoped database policies, never local data fallbacks; public surveys expose token-scoped definitions and validated transactional submissions only.
- Preserve answered survey question identities and semantics; delete surveys transactionally after authorization to avoid partial removal and foreign-key failures.
- Store survey multiple-choice flags on questions with legacy visual-config compatibility, and validate selections in both public submissions and integrity triggers; this keeps editing and public answers consistent.
- Survey auto-advance must be cancellable and tied to the answered index; validate all required answers before submission so repeated taps cannot skip questions.
- Financial shared-store reads and writes must fail explicitly on database errors and never mutate a process-global fallback; worker memory is neither persistence nor tenant isolation.
- Never export components or helpers from route files (they bypass code splitting and land in the first download), and import PDF/spreadsheet/canvas libraries only inside the export handler; load map export libraries only when exporting, run independent People summary reads concurrently, and use the active-company context as the map's single company source; this reduces initial work and prevents stale-company races.
- Authorize storage objects by company prefix or recorded legacy company binding plus the granular tool action, and embed report logos only by downloading private logo-bucket paths; never fetch stored URLs server-side.
- Keep anonymous survey links on their own route; authenticated token pages must use distinct paths so the router never resolves a public link to a login-only page.
- HUB 5S data lives only in company-scoped tables guarded by the `hub_5s` tool actions; the public 5S portal reads through a random-code RPC, never company ids or browser storage, so desktop, phone and QR links show the same data.
- Legacy `jarvis_5s_*` browser keys are only read by the one-time importer, which uploads them with stable ids and then deletes them; this recovers pre-database data without reintroducing browser persistence.
- When a tool is added to the permission catalog, backfill existing permission rows per role preset; rows saved before the tool existed lack its key and the database denies it.
- Before overwriting files during sync, diff against the latest externally pushed commits; external pushes (e.g. HUB 5S, NPS reset) must be preserved, not reverted.
- Cross-device live updates use data-free database doorbells (`company-bell:<company id>` and `app-bell`) received only by authorized members, which refresh open screens through React Query or the shared live-sync window event; new company-scoped tables need the `jarvis_live_bell` trigger, and row data must never be broadcast.
- Torre de Controle DRE models/records, maturity and Roadmap cockpits live only in company-scoped database tables; new cockpits start blank and KPIs/ROI derive from saved DRE and maturity, so devices agree and no client sees invented numbers.
- Personal notifications are rows in `user_notifications` created only by database triggers through `private.push_notify`, which rings a data-free `user-bell:<user id>` doorbell and asks the public push-dispatch route to deliver each row once to allow-listed browser push services; signing keys stay in a service-role-only table, so no client can send or read others' notices.
- The sign-in age limit is enforced from the token's original `amr` sign-in time in the browser (route guards plus a periodic check) and in a global server-function middleware; token refreshes must never extend it.
- Generate survey QR codes locally from the existing token-only public survey link, and load the QR encoder on demand; this keeps invitation links away from third-party image services.
- Passwords are never stored or displayed in plain text (profiles, user metadata, admin UI); admins reset passwords instead. Plaintext copies leak through tokens and profile reads.
- Meeting records are owner-only rows (RLS `user_id = auth.uid()`, no SuperAdmin bypass); audio is transcribed on the device with a locally loaded Whisper model and the report is extracted by rules from the spoken sentences, so it costs no credits and never invents content.
- Query cache defaults (30 s staleTime, no focus refetch) plus intent preloading live in src/router.tsx; freshness relies on live-sync doorbell invalidation, so new data sources must be wired to it.
- Google iCal parsing must include detached recurrence instances when no master UID exists and relate exceptions only to an existing master; public feeds can omit masters without omitting busy events.
