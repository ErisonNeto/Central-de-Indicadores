import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {claimsResults,invalidateClaimsCache} from '../lib/claims.js';
const db=new PGlite();
const query=async(_,sql,args)=>(await db.query(sql,args)).rows;
const now=new Date('2026-12-03T15:00:00Z');
await db.exec(`CREATE TABLE jt_arbitragem_ocorrencias(tipo text,rm text,fechada_em text,coordenador text,supervisor text,status text,valor_centavos bigint);
INSERT INTO jt_arbitragem_ocorrencias VALUES
('Avaria','ORLEAN','2026-11-25','Ana','Beto','Processo encerrado',100),
('Avaria','ORLEAN','2026-12-02','Legado',null,'Processo encerrado',999999),
('Avaria','ORLEAN',null,'Sem fechamento',null,'Processo encerrado',500);
CREATE TABLE jt_arbitragem_mensal_ativo(mes text PRIMARY KEY,carga_id text,total integer);
CREATE TABLE jt_arbitragem_mensal_detalhe(LIKE jt_arbitragem_ocorrencias);
ALTER TABLE jt_arbitragem_mensal_detalhe ADD mes text, ADD carga_id text;
INSERT INTO jt_arbitragem_mensal_ativo VALUES ('2026-12','v2',5);
INSERT INTO jt_arbitragem_mensal_detalhe VALUES
('Avaria','ORLEAN','2026-12-02','Ana','Beto','Processo encerrado',12345,'2026-12','v2'),
('Extravio','ORLEAN','2026-12-02','Ana',null,'Processo encerrado',20000,'2026-12','v2'),
('PNR','ORLEAN','2026-12-02','Ana',null,'Arbitragem finalizada',30000,'2026-12','v2'),
('Avaria','ORLEAN','2026-12-02','Ana',null,'Revogado',90000,'2026-12','v2'),
('Avaria','ORLEAN','2026-12-02','DARLEY WALLACE CUNHA QUARESMA',null,'Processo encerrado',40000,'2026-12','v2'),
('Avaria','ORLEAN','2026-12-02','Antigo',null,'Processo encerrado',999999,'2026-12','v1'),
('Avaria','OUTRO','2026-12-02','Fora',null,'Processo encerrado',999999,'2026-12','v2');`);
await db.exec(`ALTER TABLE jt_arbitragem_ocorrencias ADD COLUMN codigo_base text;
ALTER TABLE jt_arbitragem_mensal_detalhe ADD COLUMN codigo_base text;
UPDATE jt_arbitragem_ocorrencias SET codigo_base=CASE
 WHEN coordenador='Ana' AND supervisor='Beto' THEN 'AB'
 WHEN coordenador='Legado' THEN 'LEG'
 WHEN coordenador='Sem fechamento' THEN 'SEM' END;
UPDATE jt_arbitragem_mensal_detalhe SET codigo_base=CASE
 WHEN coordenador='Ana' AND supervisor='Beto' THEN 'AB'
 WHEN coordenador='Ana' THEN 'A'
 WHEN coordenador='DARLEY WALLACE CUNHA QUARESMA' THEN 'D'
 WHEN coordenador='Antigo' THEN 'AN'
 WHEN coordenador='Fora' THEN 'X' END;
CREATE TABLE jt_gestao_bases(base_codigo text PRIMARY KEY,rm text,sc text,coordenador text,supervisor text);
INSERT INTO jt_gestao_bases VALUES
('AB','ORLEAN DA SILVA DO NASCIMENTO','Beto','Ana','Beto'),
('A','ORLEAN DA SILVA DO NASCIMENTO','Ana','Ana',null),
('D','ORLEAN DA SILVA DO NASCIMENTO','Darley Wallace Cunha Quaresma','Darley Wallace Cunha Quaresma',null),
('AN','ORLEAN DA SILVA DO NASCIMENTO','Antigo','Antigo',null),
('LEG','ORLEAN DA SILVA DO NASCIMENTO','Legado','Legado',null),
('SEM','ORLEAN DA SILVA DO NASCIMENTO','Sem fechamento','Sem fechamento',null),
('X','OUTRO','Fora','Fora',null);`);
const result=await claimsResults('avaria',now,query);
assert.equal(result.indicator.day.value,123.45);
assert.equal(result.indicator.month.count,1);
assert.equal(result.indicator.day.reviewValue,900);
assert.equal(result.indicator.comparison.previousDay.value,1);
assert.equal(result.indicator.comparison.previousWeek.value,1);
assert.deepEqual(result.sc.rows.map(r=>r.name),['Beto','Ana']);
assert.equal((await claimsResults('extravio',now,query)).indicator.day.value,200);
assert.equal((await claimsResults('pnr',now,query)).indicator.day.value,300);
const monthly=await claimsResults('avaria',now,query,{start:'2026-12-01',end:'2026-12-03'});
assert.equal(monthly.rows.find(r=>r.name==='Beto').current.value,123.45);
await db.exec("UPDATE jt_arbitragem_mensal_ativo SET total=6");
invalidateClaimsCache();
await assert.rejects(claimsResults('avaria',now,query),/incompleta/);
// A published empty month must suppress the old data, not fall back to it.
await db.exec("UPDATE jt_arbitragem_mensal_ativo SET total=0,carga_id='empty'");
invalidateClaimsCache();
assert.equal((await claimsResults('avaria',now,query)).indicator.month.value,null);
await db.exec('DROP TABLE jt_arbitragem_mensal_detalhe');
invalidateClaimsCache();
await assert.rejects(claimsResults('avaria',now,query),/detalhes/);
await db.exec('DROP TABLE jt_arbitragem_mensal_ativo');
invalidateClaimsCache();
const legacy=await claimsResults('avaria',now,query);
assert.equal(legacy.indicator.day.value,9999.99);
assert(!legacy.sc.rows.some(r=>r.name==='Sem fechamento'));
await db.close();
console.log('Published claims: active versions, legacy months, all categories, scope, S/C, history, empty and incomplete snapshots passed.');
