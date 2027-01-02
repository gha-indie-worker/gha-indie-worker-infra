#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync, renameSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {homedir} from 'node:os';
const repositories=JSON.parse(readFileSync(new URL('../../config/macbook-ci-repositories.json',import.meta.url),'utf8'));
const destination=join(homedir(),'.local/share/indiebuild/runs.json');
const latest=path=>JSON.parse(execFileSync('/opt/homebrew/bin/gh',['api',path],{encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe']})).workflow_runs[0];
// Most admitted repositories run ci.yml. The infra repositories have no ci.yml,
// so their newest run of any workflow is reported instead.
const latestRun=repository=>{
 try{return latest(`repos/${repository}/actions/workflows/ci.yml/runs?per_page=1`);}
 catch(error){
  if(!String(error.stderr).includes('HTTP 404'))throw error;
  return latest(`repos/${repository}/actions/runs?per_page=1`);
 }
};
const runs=[];
let failures=0;
for(const repository of repositories){
 // One unreadable repository must not hide the evidence of the others.
 try{
  const run=latestRun(repository);
  if(run)runs.push({repository,workflow:run.name,conclusion:run.conclusion??'',databaseId:run.id,headSha:run.head_sha,status:run.status,updatedAt:run.updated_at,url:run.html_url});
 }catch(error){failures++;console.error(`${repository}: ${String(error.stderr||error.message).trim()}`);}
}
// Keep the previous evidence, with its old timestamp, when nothing was readable.
if(failures===repositories.length)process.exit(1);
mkdirSync(dirname(destination),{recursive:true,mode:0o700});
writeFileSync(destination+'.next',JSON.stringify({updatedAt:new Date().toISOString(),runs}),{mode:0o600});
renameSync(destination+'.next',destination);
console.log(`Recorded ${runs.length} actual GitHub runs.`);
