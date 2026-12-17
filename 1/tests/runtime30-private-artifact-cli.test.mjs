import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm,stat} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {parsePrivateArtifactArgs,encryptPrivateArtifactFile} from "../scripts/encrypt-runtime30-private-artifacts.mjs";

test("private artifact CLI encrypts outside-repository files with restrictive permissions",async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),"runtime30-encrypted-"));
 try{
  const input=path.join(root,"checkpoint.json"),output=path.join(root,"checkpoint.enc.json");
  const plaintext=Buffer.from(JSON.stringify({weights:[1,2,3]}));
  const key=Buffer.from("0123456789abcdef0123456789abcdef").toString("base64");
  await (await import("node:fs/promises")).writeFile(input,plaintext,{mode:0o600});
  const options=parsePrivateArtifactArgs(["--input="+input,"--output="+output,"--artifact-id=neural-test-v1"]);
  const result=await encryptPrivateArtifactFile(options,{RUNTIME30_CHECKPOINT_ENCRYPTION_KEY:key});
  const envelope=JSON.parse(await readFile(output,"utf8"));
  const metadata=await stat(output);
  assert.equal(result.encrypted,true);
  assert.equal(result.keyPersisted,false);
  assert.equal(envelope.plaintextBytes,plaintext.length);
  assert.equal(metadata.mode&0o777,0o600);
 }finally{await rm(root,{recursive:true,force:true});}
});

test("private artifact CLI refuses repository paths and missing encryption keys",async()=>{
 assert.throws(()=>parsePrivateArtifactArgs(["--input=1/a.json","--output=1/a.enc.json","--artifact-id=test"]));
 await assert.rejects(()=>encryptPrivateArtifactFile({input:"/nonexistent",output:"/tmp/out.enc.json",artifactId:"test"},{}),{code:"ENCRYPTION_KEY_MISSING"});
});
