import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { APPLICATION_TABLES, APPLICATION_FUNCTIONS } from './catalog';

type Row = Record<string, any>;
export type Filter = { column: string; op: string; value: unknown; negate?: boolean };
export type QueryRequest = { table?: string; rpc?: string; args?: Row; operation?: 'select'|'insert'|'update'|'upsert'|'delete'; values?: Row|Row[]; select?: string; filters?: Filter[]; or?: string[]; order?: { column: string; ascending?: boolean; nullsFirst?: boolean; foreignTable?: string; referencedTable?: string }[]; limit?: number; offset?: number; single?: 'one'|'maybe'; count?: string; head?: boolean; onConflict?: string; ignoreDuplicates?: boolean; returning?: boolean };
const id = (value: string) => {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(value)) throw new BadRequestException('Invalid database identifier');
  return '"'+value+'"';
};
function split(value: string) {
  const output: string[]=[];let depth=0,start=0,quote=false;
  for(let i=0;i<value.length;i++){if(value[i]==='"')quote=!quote;if(quote)continue;if(value[i]==='(')depth++;if(value[i]===')')depth--;if(value[i]===','&&depth===0){output.push(value.slice(start,i).trim());start=i+1;}}
  output.push(value.slice(start).trim());return output.filter(Boolean);
}
function column(value: string, alias: string) {
  const match=/^([A-Za-z_][A-Za-z0-9_]*)(?:(->>|->)([A-Za-z_][A-Za-z0-9_]*))?$/.exec(value);
  if(!match)throw new BadRequestException('Invalid filter column');
  return `${alias}.${id(match[1])}${match[2]?`${match[2]}'${match[3]}'`:''}`;
}

@Injectable()
export class PlatformDatabaseService {
  constructor(private readonly db: DataSource) {}
  async execute(input: QueryRequest) {
    if (!input || typeof input !== 'object') throw new BadRequestException('Query required');
    try { return await this.db.transaction(async manager => {
      await manager.query("SET LOCAL statement_timeout='30s'");
      await manager.query("SET LOCAL search_path=public,extensions");
      // These SQL functions are retained application transactions, not a REST database service.
      await manager.query("SELECT set_config('request.jwt.claim.role','service_role',true),set_config('request.jwt.claims','{\"role\":\"service_role\"}',true)");
      return input.rpc ? this.rpc(manager,input) : this.query(manager,input);
    }); } catch(error) {
      if (error instanceof BadRequestException) throw error;
      const e=error as {code?:string;message?:string;detail?:string};
      return {data:null,error:{code:e.code??'DATABASE_ERROR',message:e.message??'Database operation failed'},count:null};
    }
  }
  private async rpc(manager: EntityManager,input: QueryRequest) {
    if(!APPLICATION_FUNCTIONS.has(input.rpc!))throw new BadRequestException('Unknown application operation');
    const functions: Row[]=await manager.query(`SELECT p.proretset,t.typtype,p.proargnames,p.proargtypes::oid[] AS types FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace JOIN pg_type t ON t.oid=p.prorettype WHERE n.nspname='public' AND p.proname=$1`,[input.rpc]);
    const names=Object.keys(input.args??{});const fn=functions.find(f=>names.every(n=>(f.proargnames??[]).includes(n)));
    if(!fn)throw new BadRequestException('Unknown application operation arguments');
    const values:unknown[]=[];const args=names.map(n=>{values.push(input.args![n]);return `${id(n)} => $${values.length}`;}).join(',');
    const rows: Row[]=await manager.query(`SELECT ${fn.proretset||fn.typtype==='c'?'* FROM ':''}public.${id(input.rpc!)}(${args})${fn.proretset||fn.typtype==='c'?'':' AS result'}`,values);
    const data=fn.proretset?rows:fn.typtype==='c'?(rows[0]??null):(rows[0]?.result??null);
    return {data,error:null,count:null};
  }
  private async query(manager: EntityManager,input: QueryRequest) {
    const table=input.table??'';if(!APPLICATION_TABLES.has(table))throw new BadRequestException('Unknown application resource');
    const columns: Row[]=await manager.query(`SELECT a.attname AS name,format_type(a.atttypid,a.atttypmod) AS type FROM pg_attribute a WHERE a.attrelid=to_regclass($1) AND a.attnum>0 AND NOT a.attisdropped`,['public.'+table]);
    if(!columns.length)throw new BadRequestException('Unknown application resource');
    const types=new Map(columns.map(c=>[c.name,c.type]));
    const values:unknown[]=[];const bind=(value:unknown)=>{values.push(value);return '$'+values.length;};
    const filter=(f:Filter):string=>{
      const col=column(f.column,'t');let sql:string;
      if(f.op==='in'){if(!Array.isArray(f.value))throw new BadRequestException('Invalid list filter');sql=f.value.length?`${col} IN (${f.value.map(bind).join(',')})`:'FALSE';}
      else if(f.op==='is'){if(![null,true,false].includes(f.value as any))throw new BadRequestException('Invalid null filter');sql=`${col} IS ${f.value===null?'NULL':f.value?'TRUE':'FALSE'}`;}
      else {const op:Record<string,string>={eq:'=',neq:'<>',gt:'>',gte:'>=',lt:'<',lte:'<=',like:'LIKE',ilike:'ILIKE',contains:'@>',containedBy:'<@',overlaps:'&&'};if(!op[f.op])throw new BadRequestException('Invalid filter operator');const value=(f.op==='contains'||f.op==='containedBy')&&types.get(f.column)==='jsonb'?JSON.stringify(f.value):f.value;sql=`${col} ${op[f.op]} ${bind(value)}`;}
      return f.negate?`NOT (${sql})`:sql;
    };
    const parseOr=(expression:string):string=>split(expression).map(part=>{
      const group=/^(and|or)\((.*)\)$/.exec(part);if(group)return '('+split(group[2]).map(p=>parseOr(p)).join(group[1]==='and'?' AND ':' OR ')+')';
      const m=/^([A-Za-z_][A-Za-z0-9_]*)(?:\.(not))?\.(eq|neq|gt|gte|lt|lte|like|ilike|is|in)\.(.*)$/.exec(part);if(!m)throw new BadRequestException('Invalid grouped filter');
      let value:unknown=m[4];if(m[3]==='is')value=m[4]==='null'?null:m[4]==='true';if(m[3]==='in')value=split(m[4].replace(/^\(|\)$/g,''));
      return filter({column:m[1],negate:!!m[2],op:m[3],value});
    }).join(' OR ');
    const where=[...(input.filters??[]).map(filter),...(input.or??[]).map(o=>'('+parseOr(o)+')')];
    const predicate=where.length?' WHERE '+where.join(' AND '):'';
    const operation=input.operation??'select';let rows:Row[];let count:number|null=null;
    if(operation==='select') {
      if(input.count){const counts=await manager.query(`SELECT count(*)::int AS count FROM public.${id(table)} t${predicate}`,values);count=counts[0].count;}
      if(input.head)return {data:null,error:null,count};
      const order=(input.order??[]).filter(o=>!o.foreignTable&&!o.referencedTable).map(o=>`${column(o.column,'t')} ${o.ascending===false?'DESC':'ASC'} NULLS ${o.nullsFirst?'FIRST':'LAST'}`);
      const limit=input.single?2:input.limit??10000;
      if(!Number.isInteger(limit)||limit<0||limit>10000||!Number.isInteger(input.offset??0)||(input.offset??0)<0)throw new BadRequestException('Invalid pagination');
      rows=await manager.query(`SELECT t.* FROM public.${id(table)} t${predicate}${order.length?' ORDER BY '+order.join(','):''} LIMIT ${bind(limit)} OFFSET ${bind(input.offset??0)}`,values);
    } else if(operation==='delete'||operation==='update') {
      if(!where.length)throw new BadRequestException('A mutation must identify its records');
      if(operation==='delete')rows=await manager.query(`DELETE FROM public.${id(table)} t${predicate} RETURNING *`,values);
      else {const data=input.values as Row;if(!data||Array.isArray(data))throw new BadRequestException('Invalid update');const assignments=Object.keys(data).map(k=>{if(!types.has(k))throw new BadRequestException('Unknown field');return `${id(k)}=${bind(types.get(k)==='jsonb'?JSON.stringify(data[k]):data[k])}`;});if(!assignments.length)throw new BadRequestException('Empty update');rows=await manager.query(`UPDATE public.${id(table)} t SET ${assignments.join(',')}${predicate} RETURNING *`,values);}
    } else if(operation==='insert'||operation==='upsert') {
      const data=Array.isArray(input.values)?input.values:[input.values];if(!data.length)return {data:[],error:null,count:0};if(data.some(r=>!r||typeof r!=='object'))throw new BadRequestException('Invalid insert');
      const keys=[...new Set(data.flatMap(r=>Object.keys(r!)))];if(keys.some(k=>!types.has(k)))throw new BadRequestException('Unknown field');
      const records=data.map(row=>'('+keys.map(k=>Object.hasOwn(row!,k)?bind(types.get(k)==='jsonb'?JSON.stringify(row![k]):row![k]):'DEFAULT').join(',')+')');
      const conflict=(input.onConflict??'id').split(',').map(k=>k.trim());let clause='';
      if(operation==='upsert'){const update=keys.filter(k=>!conflict.includes(k));clause=` ON CONFLICT (${conflict.map(id).join(',')}) DO ${input.ignoreDuplicates||!update.length?'NOTHING':'UPDATE SET '+update.map(k=>`${id(k)}=EXCLUDED.${id(k)}`).join(',')}`;}
      rows=await manager.query(`INSERT INTO public.${id(table)} (${keys.map(id).join(',')}) VALUES ${records.join(',')}${clause} RETURNING *`,values);
    } else throw new BadRequestException('Unknown operation');
    if(operation!=='select'&&!input.returning)return {data:null,error:null,count};
    rows=await this.project(manager,table,rows,input.select??'*');
    if(input.single){if(rows.length>1||(input.single==='one'&&rows.length!==1))return {data:null,error:{code:'PGRST116',message:'Expected a single record'},count};return {data:rows[0]??null,error:null,count};}
    return {data:rows,error:null,count};
  }
  private async project(manager:EntityManager,table:string,rows:Row[],selection:string):Promise<Row[]> {
    const parts=split(selection.replace(/\s+/g,''));if(parts.length===1&&parts[0]==='*')return rows;
    const result:Row[]=rows.map(()=>({}));
    for(const part of parts){
      if(part==='*'){rows.forEach((row,i)=>Object.assign(result[i],row));continue;}
      const relation=/^(?:([A-Za-z_][A-Za-z0-9_]*):)?([A-Za-z_][A-Za-z0-9_]*)(?:!([A-Za-z_][A-Za-z0-9_]*))?(?:!inner)?\((.*)\)$/.exec(part);
      if(relation){const [,alias,target,hint,fields]=relation;if(!APPLICATION_TABLES.has(target))throw new BadRequestException('Unknown relationship');
        const fks:Row[]=await manager.query(`SELECT c.conname,c.conrelid::regclass::text AS source,c.confrelid::regclass::text AS target,a.attname AS source_key,b.attname AS target_key FROM pg_constraint c JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1] JOIN pg_attribute b ON b.attrelid=c.confrelid AND b.attnum=c.confkey[1] WHERE c.contype='f' AND cardinality(c.conkey)=1 AND ((c.conrelid=to_regclass($1) AND c.confrelid=to_regclass($2)) OR (c.conrelid=to_regclass($2) AND c.confrelid=to_regclass($1)))`,['public.'+table,'public.'+target]);
        const fk=fks.find(f=>!hint||hint==='inner'||f.conname===hint||f.source_key===hint);if(!fk)throw new BadRequestException('Unknown relationship');
        const forward=fk.source.replace(/^public\./,'')===table;const sourceKey=forward?fk.source_key:fk.target_key,targetKey=forward?fk.target_key:fk.source_key;
        const ids=[...new Set(rows.map(r=>r[sourceKey]).filter(v=>v!=null))];const related:Row[]=ids.length?await manager.query(`SELECT * FROM public.${id(target)} WHERE ${id(targetKey)}=ANY($1)`,[ids]):[];
        const projected=await this.project(manager,target,related,fields);
        rows.forEach((r,i)=>{const matches=related.map((v,j)=>v[targetKey]===r[sourceKey]?projected[j]:null).filter(Boolean);result[i][alias??target]=forward?(matches[0]??null):matches;});
      } else {const m=/^(?:([A-Za-z_][A-Za-z0-9_]*):)?([A-Za-z_][A-Za-z0-9_]*)$/.exec(part);if(!m)throw new BadRequestException('Invalid selected field');rows.forEach((row,i)=>{result[i][m[1]??m[2]]=row[m[2]];});}
    }
    return result;
  }
}
