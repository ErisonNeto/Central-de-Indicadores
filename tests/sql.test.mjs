import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import {readDirect} from '../lib/direct.js';
const db=new PGlite();
await db.exec(`
CREATE TABLE jt_gestao_bases(base_codigo text PRIMARY KEY,base_nome text,rm text,sc text,uf text,regional text,coordenador text,supervisor text);
INSERT INTO jt_gestao_bases VALUES ('1','A-PA','Orlean','Ana','PA','GP','Ana',null),('2','B-PA','Orlean','Bia','PA','GP','Bia',null),('3','X-PA','Outro','Fora','PA','GP','Fora',null),('4','P-PA','Orlean','Pricila','PA','GP','Pricila',null);
CREATE TABLE sla_resumo_diario(data_sla date,codigo_base int,rm text,sc text,qtd_a_entregar integer,qtd_no_prazo integer);
INSERT INTO sla_resumo_diario VALUES ('2026-10-27',1,'Orlean','Ana',2,1),('2026-10-26',2,'Orlean','Ana',1,1),('2026-10-27',3,'Outro','Fora',1,1);
CREATE TABLE t0_diario(data date,codigo_base text,rm text,sc text,total_pedidos int,t0_ok int);
INSERT INTO t0_diario VALUES ('2026-10-27','1','Orlean','Antigo',10,7),('2026-10-27','3','Outro','Fora',100,0);
CREATE TABLE capotamento_diario(data date,codigo_base text,rm text,coordenador text,supervisor text,status_risco text);
INSERT INTO capotamento_diario VALUES ('2026-10-27','4','Orlean','Antigo',null,'ALERTA'),('2026-10-27','1','Orlean','Velho',null,'NORMAL'),('2026-10-27','3','Outro','Fora',null,'CAPOTADA');
CREATE TABLE shipping_time_diario(data date,codigo_base int,sc text,pacotes int,etapa_6_h numeric,etapa_7_h numeric,etapa_8_h numeric);
INSERT INTO shipping_time_diario VALUES ('2026-10-27',1,'Ana',10,10,5,5),('2026-10-27',3,'Fora',100,100,100,100),('2026-10-26',2,'Bia',90,20,10,10);
`);
const query=async(_,sql,params)=>(await db.query(sql,params)).rows;
const now=new Date('2026-10-28T12:00:00Z');
for(const [kind,day,month] of [['sla',50,200/3],['t0',70,70],['capotamento',50,50],['shipping',20,38]]){
 const r=await readDirect(kind,now,query);
 assert.ok(Math.abs(r.indicator.day.value-day)<1e-8);
 assert.ok(Math.abs(r.indicator.month.value-month)<1e-8);
 assert.ok(!r.sc.rows.some(x=>x.name==='Fora'||x.name==='Antigo'||x.name==='Velho'));
 console.log(kind+': actual SQL executed, weighted values and Orlean scope passed');
}
// Regression: F TCM-PA deve pertencer a Fernando, apesar do nome antigo no fato.
await db.exec(`INSERT INTO jt_gestao_bases VALUES
('961621','F TCM-PA','Orlean','FERNANDO SILVA OLIVEIRA','PA','GP','MARCELO HENRIQUE COSTA NOVAES','FERNANDO SILVA OLIVEIRA');
INSERT INTO t0_diario VALUES ('2026-10-27','961621','Orlean','MARCELO HENRIQUE COSTA NOVAES',5,4);`);
const corrigido=await readDirect('t0',now,query);
assert.ok(corrigido.sc.rows.some(r=>r.name==='FERNANDO SILVA OLIVEIRA'));
assert.ok(!corrigido.sc.rows.some(r=>r.name==='MARCELO HENRIQUE COSTA NOVAES'));
assert.equal(corrigido.indicator.day.count,15);
await db.exec(`
CREATE TABLE sem_mov_retidos_detalhe(indicador text,data date,base_codigo text,rm text,sc text,aging_valor int,pedidos int);
INSERT INTO sem_mov_retidos_detalhe VALUES
('sem_mov','2026-10-27','1','Orlean','Antigo',3,100),('sem_mov','2026-10-27','1','Orlean','Antigo',10,5),
('sem_mov','2026-10-27','2','Orlean','Antigo',11,9),('sem_mov','2026-10-27','3','Outro','Fora',15,100),
('retidos','2026-10-27','2','Orlean','Antigo',4,2),('retidos','2026-10-26','2','Orlean','Antigo',12,7);`);
for(const [kind,day,overTen,month] of [['sem_mov',14,9,14],['retidos',2,0,9]]){
 const result=await readDirect(kind,now,query);
 assert.equal(result.indicator.day.value,day);
 assert.equal(result.indicator.day.q10,overTen);
 assert.equal(result.indicator.month.value,month);
 assert.equal(result.sc.rows[0].name,'Bia');
 assert.equal(result.indicator.comparison.previousDay.value,null);
}
await db.close();
