ALTER TABLE public.pesquisa_perguntas ADD COLUMN IF NOT EXISTS multipla_escolha boolean NOT NULL DEFAULT false;
UPDATE public.pesquisa_perguntas q SET multipla_escolha = true FROM public.pesquisas p WHERE p.id=q.pesquisa_id AND coalesce((p.config_visual->'multipla_escolha_ids') ? q.id::text,false);

CREATE OR REPLACE FUNCTION public.get_public_survey(_token text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
SELECT jsonb_build_object('id',p.id,'titulo',p.titulo,'descricao',p.descricao,'tipo',p.tipo,'status',p.status,'url_hash',p.url_hash,'config_visual',p.config_visual,'created_at',p.created_at,'perguntas',coalesce((SELECT jsonb_agg(jsonb_build_object('id',q.id,'ordem',q.ordem,'titulo_pergunta',q.titulo_pergunta,'tipo_resposta',q.tipo_resposta,'obrigatorio',q.obrigatorio,'multipla_escolha',q.multipla_escolha,'placeholder',q.placeholder,'opcoes_lista',q.opcoes_lista) ORDER BY q.ordem) FROM public.pesquisa_perguntas q WHERE q.pesquisa_id=p.id),'[]'::jsonb)) FROM public.pesquisas p WHERE p.url_hash=_token AND p.status='ativa' AND length(_token) BETWEEN 20 AND 200;
$$;
REVOKE ALL ON FUNCTION public.get_public_survey(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_survey(text) TO anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.save_survey_definition(_survey jsonb) RETURNS uuid LANGUAGE plpgsql SET search_path=public AS $$
DECLARE sid uuid; cid uuid; q jsonb; qid uuid;
BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Não autorizado'; END IF;
cid:=(_survey->>'empresa_id')::uuid;
sid:=coalesce(nullif(_survey->>'id','')::uuid,gen_random_uuid());
IF jsonb_typeof(_survey->'perguntas') IS DISTINCT FROM 'array' OR jsonb_array_length(_survey->'perguntas')>100 THEN RAISE EXCEPTION 'Limite de perguntas ou perguntas inválidas'; END IF;
IF EXISTS(SELECT 1 FROM public.pesquisas WHERE id=sid) THEN
 IF NOT public.has_company_permission(cid,'nps_enps','update') THEN RAISE EXCEPTION 'Sem permissão'; END IF;
 IF EXISTS(SELECT 1 FROM public.pesquisa_perguntas pq JOIN public.pesquisa_respostas_itens ri ON ri.pergunta_id=pq.id WHERE pq.pesquisa_id=sid AND coalesce(((_survey->'config_visual')->'multipla_escolha_ids') ? pq.id::text,false) IS DISTINCT FROM coalesce((SELECT (p.config_visual->'multipla_escolha_ids') ? pq.id::text FROM public.pesquisas p WHERE p.id=sid),false)) THEN RAISE EXCEPTION 'Perguntas respondidas não podem mudar de significado; crie outra pesquisa'; END IF;
 UPDATE public.pesquisas SET titulo=_survey->>'titulo',descricao=_survey->>'descricao',tipo=_survey->>'tipo',status=_survey->>'status',config_visual=_survey->'config_visual',updated_at=now() WHERE id=sid AND empresa_id=cid;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pesquisa sem acesso'; END IF;
ELSE
 IF NOT public.has_company_permission(cid,'nps_enps','create') THEN RAISE EXCEPTION 'Sem permissão'; END IF;
 INSERT INTO public.pesquisas(id,empresa_id,titulo,descricao,tipo,status,config_visual) VALUES(sid,cid,_survey->>'titulo',_survey->>'descricao',_survey->>'tipo',_survey->>'status',_survey->'config_visual');
END IF;
FOR q IN SELECT * FROM jsonb_array_elements(_survey->'perguntas') LOOP
 qid:=(q->>'id')::uuid;
 INSERT INTO public.pesquisa_perguntas(id,pesquisa_id,ordem,titulo_pergunta,tipo_resposta,obrigatorio,multipla_escolha,placeholder,opcoes_lista) VALUES(qid,sid,(q->>'ordem')::integer,q->>'titulo_pergunta',q->>'tipo_resposta',coalesce((q->>'obrigatorio')::boolean,true),coalesce((q->>'multipla_escolha')::boolean,false),q->>'placeholder',ARRAY(SELECT jsonb_array_elements_text(coalesce(q->'opcoes_lista','[]')))) ON CONFLICT(id) DO UPDATE SET ordem=EXCLUDED.ordem,titulo_pergunta=EXCLUDED.titulo_pergunta,tipo_resposta=EXCLUDED.tipo_resposta,obrigatorio=EXCLUDED.obrigatorio,multipla_escolha=EXCLUDED.multipla_escolha,placeholder=EXCLUDED.placeholder,opcoes_lista=EXCLUDED.opcoes_lista WHERE public.pesquisa_perguntas.pesquisa_id=sid;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pergunta pertence a outra pesquisa'; END IF;
END LOOP;
DELETE FROM public.pesquisa_perguntas WHERE pesquisa_id=sid AND id NOT IN(SELECT (x->>'id')::uuid FROM jsonb_array_elements(_survey->'perguntas') x);
RETURN sid;
END $$;
REVOKE ALL ON FUNCTION public.save_survey_definition(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_survey_definition(jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_valid_selecao_lista_value(_val text,_opcoes text[],_multipla boolean) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE arr jsonb; elem text;
BEGIN
IF _val IS NULL OR btrim(_val)='' THEN RETURN false; END IF;
IF _multipla AND left(btrim(_val),1)='[' THEN
 BEGIN arr:=_val::jsonb; EXCEPTION WHEN OTHERS THEN RETURN false; END;
 IF jsonb_typeof(arr)<>'array' OR jsonb_array_length(arr)=0 THEN RETURN false; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(arr) e WHERE jsonb_typeof(e)<>'string') THEN RETURN false; END IF;
 FOR elem IN SELECT jsonb_array_elements_text(arr) LOOP
  IF NOT EXISTS(SELECT 1 FROM unnest(_opcoes) opt WHERE elem=opt OR starts_with(elem,opt||':')) THEN RETURN false; END IF;
 END LOOP;
 RETURN true;
END IF;
RETURN EXISTS(SELECT 1 FROM unnest(_opcoes) opt WHERE _val=opt OR starts_with(_val,opt||':'));
END $$;

CREATE OR REPLACE FUNCTION public.submit_public_survey(_token text,_session_id uuid,_items jsonb) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE survey public.pesquisas; q public.pesquisa_perguntas; item jsonb; rid uuid; n integer;
BEGIN
SELECT * INTO survey FROM public.pesquisas WHERE url_hash=_token AND status='ativa' AND length(_token) BETWEEN 20 AND 200 FOR SHARE;
IF NOT FOUND THEN RAISE EXCEPTION 'Pesquisa indisponível'; END IF;
IF jsonb_typeof(_items) IS DISTINCT FROM 'array' OR jsonb_array_length(_items)>100 THEN RAISE EXCEPTION 'Respostas inválidas'; END IF;
IF EXISTS(SELECT 1 FROM jsonb_array_elements(_items) x GROUP BY x->>'pergunta_id' HAVING count(*)>1) THEN RAISE EXCEPTION 'Pergunta duplicada'; END IF;
FOR item IN SELECT * FROM jsonb_array_elements(_items) LOOP
 SELECT * INTO q FROM public.pesquisa_perguntas WHERE id=(item->>'pergunta_id')::uuid AND pesquisa_id=survey.id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pergunta inválida'; END IF;
 IF length(coalesce(item->>'valor_texto',''))>5000 THEN RAISE EXCEPTION 'Texto excede limite'; END IF;
 IF q.tipo_resposta IN ('rating','nps_score') THEN
  n:=(item->>'valor_nota')::integer;
  IF n IS NULL OR n<(CASE WHEN q.tipo_resposta='rating' THEN 1 ELSE 0 END) OR n>(CASE WHEN q.tipo_resposta='rating' THEN 5 ELSE 10 END) THEN RAISE EXCEPTION 'Nota inválida'; END IF;
 ELSIF q.tipo_resposta='selecao_lista' AND NOT public.is_valid_selecao_lista_value(item->>'valor_texto',q.opcoes_lista,coalesce(q.multipla_escolha,false) OR coalesce((survey.config_visual->'multipla_escolha_ids') ? q.id::text,false)) THEN RAISE EXCEPTION 'Opção inválida';
 END IF;
END LOOP;
FOR q IN SELECT * FROM public.pesquisa_perguntas WHERE pesquisa_id=survey.id AND obrigatorio LOOP
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(_items) x WHERE x->>'pergunta_id'=q.id::text AND (nullif(btrim(x->>'valor_texto'),'') IS NOT NULL OR x->>'valor_nota' IS NOT NULL)) THEN RAISE EXCEPTION 'Responda todas as perguntas obrigatórias'; END IF;
END LOOP;
INSERT INTO public.pesquisa_respostas(pesquisa_id,session_id,created_by) VALUES(survey.id,_session_id::text,NULL) RETURNING id INTO rid;
INSERT INTO public.pesquisa_respostas_itens(resposta_id,pergunta_id,valor_nota,valor_texto,created_by) SELECT rid,(x->>'pergunta_id')::uuid,(x->>'valor_nota')::integer,x->>'valor_texto',NULL FROM jsonb_array_elements(_items) x;
RETURN true;
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'Resposta já registrada nesta sessão';
END $$;
REVOKE ALL ON FUNCTION public.submit_public_survey(text,uuid,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_public_survey(text,uuid,jsonb) TO anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.validate_survey_integrity() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE sid uuid; q public.pesquisa_perguntas; cv jsonb;
BEGIN
IF TG_TABLE_NAME='pesquisa_respostas' THEN
 IF NEW.session_id IS NULL OR btrim(NEW.session_id)='' THEN RAISE EXCEPTION 'Sessão obrigatória'; END IF;
ELSIF TG_TABLE_NAME='pesquisa_respostas_itens' THEN
 SELECT r.pesquisa_id,p.config_visual INTO sid,cv FROM public.pesquisa_respostas r JOIN public.pesquisas p ON p.id=r.pesquisa_id WHERE r.id=NEW.resposta_id;
 SELECT * INTO q FROM public.pesquisa_perguntas WHERE id=NEW.pergunta_id;
 IF sid IS NULL OR q.pesquisa_id IS DISTINCT FROM sid THEN RAISE EXCEPTION 'Pergunta e resposta devem pertencer à mesma pesquisa'; END IF;
 IF q.tipo_resposta IN ('nps_score','rating') AND (NEW.valor_nota IS NULL OR NEW.valor_nota<(CASE WHEN q.tipo_resposta='rating' THEN 1 ELSE 0 END) OR NEW.valor_nota>(CASE WHEN q.tipo_resposta='rating' THEN 5 ELSE 10 END)) THEN RAISE EXCEPTION 'Nota inválida'; END IF;
 IF q.tipo_resposta='selecao_lista' AND NOT public.is_valid_selecao_lista_value(NEW.valor_texto,q.opcoes_lista,coalesce(q.multipla_escolha,false) OR coalesce((cv->'multipla_escolha_ids') ? q.id::text,false)) THEN RAISE EXCEPTION 'Opção inválida'; END IF;
 IF length(coalesce(NEW.valor_texto,''))>5000 THEN RAISE EXCEPTION 'Texto excede limite'; END IF;
ELSIF TG_TABLE_NAME='pesquisa_perguntas' THEN
 IF TG_OP='UPDATE' AND NEW.pesquisa_id IS DISTINCT FROM OLD.pesquisa_id THEN RAISE EXCEPTION 'A pergunta não pode mudar de pesquisa'; END IF;
 IF EXISTS(SELECT 1 FROM public.pesquisa_respostas_itens WHERE pergunta_id=OLD.id) AND EXISTS(SELECT 1 FROM public.pesquisas WHERE id=OLD.pesquisa_id) THEN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Perguntas respondidas não podem ser removidas; crie outra pesquisa'; END IF;
  IF NEW.titulo_pergunta IS DISTINCT FROM OLD.titulo_pergunta OR NEW.tipo_resposta IS DISTINCT FROM OLD.tipo_resposta OR NEW.opcoes_lista IS DISTINCT FROM OLD.opcoes_lista OR NEW.multipla_escolha IS DISTINCT FROM OLD.multipla_escolha THEN RAISE EXCEPTION 'Perguntas respondidas não podem mudar de significado; crie outra pesquisa'; END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
END IF;
RETURN NEW;
END $$;