import {createHash} from "node:crypto";
import {readdir,readFile} from "node:fs/promises";
import {resolve} from "node:path";
import type {PoolClient} from "pg";

export async function migrate(client:PoolClient,directory=resolve("server/sql")){
  const files=(await readdir(directory)).filter(name=>name.endsWith(".sql")).sort();
  if(!files.length || files.some((name,index)=>!/^\d{3}_[a-z0-9_]+\.sql$/.test(name) || Number(name.slice(0,3))!==index+1)){
    throw new Error("Expected sequential SQL migrations starting at 001");
  }
  await client.query("BEGIN");
  try{
    await client.query("CREATE TABLE IF NOT EXISTS poker_migrations (name text PRIMARY KEY)");
    await client.query("ALTER TABLE poker_migrations ADD COLUMN IF NOT EXISTS checksum text, ADD COLUMN IF NOT EXISTS applied_at timestamptz");
    const {rows}=await client.query("SELECT name,checksum FROM poker_migrations ORDER BY name");
    if(rows.some((row,index)=>row.name!==files[index])) throw new Error("Database migration history differs from this build");
    for(const [index,name] of files.entries()){
      const sql=await readFile(resolve(directory,name),"utf8");
      const checksum=createHash("sha256").update(sql).digest("hex");
      const previous=rows[index];
      if(previous){
        if(previous.checksum===null){
          await client.query("UPDATE poker_migrations SET checksum=$2 WHERE name=$1",[name,checksum]);
        }else if(previous.checksum!==checksum) throw new Error("Applied migration changed: "+name);
        continue;
      }
      await client.query(sql);
      await client.query("INSERT INTO poker_migrations(name,checksum,applied_at) VALUES($1,$2,now())",[name,checksum]);
    }
    await client.query("COMMIT");
  }catch(error){
    await client.query("ROLLBACK");
    throw error;
  }
}
