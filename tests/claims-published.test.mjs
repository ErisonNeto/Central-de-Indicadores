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
const result=await claimsResults('avaria',now,query);
assert.equal(result.indicator.day.value,123.45);
assert.equal(result.indicator.month.count,1);
assert.equal(result.indicator.day.reviewValue,900);
assert.equal(result.indicator.comparison.previousDay.value,1);
assert.equal(result.indicator.comparison.previousWeek.value,1);
assert.deepEqual(result.sc.rows.map(r=>r.name),['Ana','Beto']);
assert.equal((await claimsResults('extravio',now,query)).indicator.day.value,200);
assert.equal((await claimsResults('pnr',now,query)).indicator.day.value,300);
const monthly=await claimsResults('avaria',now,query,{start:'2026-12-01',end:'2026-12-03'});
assert.equal(monthly.rows.find(r=>r.name==='Ana').current.value,123.45);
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
