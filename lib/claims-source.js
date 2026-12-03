import {teamScope} from './team-scope.js';

// Published monthly versions replace legacy rows for the entire month, including
// an explicitly published empty month. Validate the version before team filtering.
export async function readClaimRows(kind, query, types, start, end) {
 const schema = await query(kind, `SELECT table_name FROM information_schema.tables
  WHERE table_schema='public' AND table_name IN
  ('jt_arbitragem_mensal_ativo','jt_arbitragem_mensal_detalhe')`, []);
 const tables = new Set(schema.map(row => row.table_name));
 const hasActive = tables.has('jt_arbitragem_mensal_ativo');
 const hasDetail = tables.has('jt_arbitragem_mensal_detalhe');
 if (hasActive && !hasDetail) {
  const active = await query(kind, `SELECT mes FROM public.jt_arbitragem_mensal_ativo
   WHERE mes BETWEEN $1 AND $2 LIMIT 1`, [start.slice(0,7), end.slice(0,7)]);
  if (active.length) throw new Error('Carga mensal de arbitragem incompleta: detalhes publicados indisponíveis.');
 }
 const columns = 'tipo,fechada_em,coordenador,supervisor,status,valor_centavos,codigo_base';
 const published = hasActive && hasDetail;
 const ctes = published ? `active AS (
  SELECT mes,carga_id,total FROM public.jt_arbitragem_mensal_ativo
  WHERE mes BETWEEN LEFT($2,7) AND LEFT($3,7)
 ), details AS (
  SELECT d.* FROM public.jt_arbitragem_mensal_detalhe d
  JOIN active a ON d.mes=a.mes AND d.carga_id=a.carga_id
  WHERE POSITION('ORLEAN' IN UPPER(COALESCE(d.rm,'')))>0
 ), invalid AS (
  SELECT a.mes FROM active a LEFT JOIN details d ON d.mes=a.mes AND d.carga_id=a.carga_id
  GROUP BY a.mes,a.carga_id,a.total
  HAVING a.total IS NULL OR a.total<0 OR COUNT(d.mes)<>a.total
 ), source AS (
  SELECT ${columns} FROM details
  UNION ALL
  SELECT ${columns} FROM public.jt_arbitragem_ocorrencias l
  WHERE NOT EXISTS (SELECT 1 FROM active a WHERE a.mes=LEFT(l.fechada_em::text,7))
 )` : `source AS (SELECT ${columns} FROM public.jt_arbitragem_ocorrencias)`;
 const date = "LEFT(NULLIF(TRIM(s.fechada_em::text),''),10)";
 const records = await query(kind, `WITH ${ctes}
 SELECT s.tipo,${date} AS data,g.sc,g.coordenador,g.supervisor,s.status,
 COUNT(*)::float8 AS count,SUM(COALESCE(s.valor_centavos,0))::text AS cents,
 false AS invalid_snapshot
 FROM source s JOIN public.jt_gestao_bases g
 ON TRIM(s.codigo_base::text)=TRIM(g.base_codigo::text)
 WHERE s.tipo=ANY($1::text[]) AND ${teamScope('g.sc')}
 AND UPPER(TRIM(g.rm))='ORLEAN DA SILVA DO NASCIMENTO' AND ${date} BETWEEN $2 AND $3
 GROUP BY s.tipo,${date},g.sc,g.coordenador,g.supervisor,s.status
 ${published ? `UNION ALL SELECT NULL,NULL,NULL,NULL,NULL,NULL,0::float8,'0',true
 FROM invalid` : ''}`, [types,start,end]);
 if (records.some(row => row.invalid_snapshot === true)) {
  throw new Error('Carga mensal de arbitragem incompleta. Confira a publicação antes de exibir os resultados.');
 }
 return records;
}
