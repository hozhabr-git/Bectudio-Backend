import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { hashPassword } from '../../helper/password';

@Injectable()
export class PlatformAccountsService {
  constructor(private readonly db:DataSource){}
  async execute(input:Record<string,any>){
    const projection=`id,email,name AS full_name,json_build_object('full_name',name) AS user_metadata,"createdAt" AS created_at`;
    if(input.operation==='list'){const users=await this.db.query(`SELECT ${projection} FROM users ORDER BY id LIMIT $1 OFFSET $2`,[Math.min(input.perPage??200,200),(Math.max(input.page??1,1)-1)*Math.min(input.perPage??200,200)]);return {data:{users},error:null};}
    if(input.operation==='get'){const [user]=await this.db.query(`SELECT ${projection} FROM users WHERE id=$1 OR "authUserId"=$1`,[input.id]);return {data:{user:user??null},error:null};}
    if(!['create','update'].includes(input.operation)||typeof input.password!=='string'||input.password.length<8)throw new BadRequestException('Invalid account details');
    const password=await hashPassword(input.password);
    try {const users=input.operation==='create'?await this.db.query(`INSERT INTO users(email,name,"passwordHash","passwordAlgo") VALUES(lower($1),$2,$3,'argon2') RETURNING ${projection}`,[input.email,input.user_metadata?.full_name??input.email,password]):await this.db.query(`UPDATE users SET "passwordHash"=$2,"passwordAlgo"='argon2',"tokenVersion"="tokenVersion"+1,name=coalesce($3,name) WHERE id=$1 OR "authUserId"=$1 RETURNING ${projection}`,[input.id,password,input.user_metadata?.full_name??null]);return {data:{user:users[0]??null},error:null};}
    catch(e){return {data:{user:null},error:{message:(e as {code?:string}).code==='23505'?'This email is already registered.':'Account could not be saved.'}};}
  }
}
