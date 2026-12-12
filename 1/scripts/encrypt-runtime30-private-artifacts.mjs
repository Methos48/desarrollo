#!/usr/bin/env node
import {randomBytes} from "node:crypto";
import {chmod,mkdir,readFile,rename,rm,writeFile} from "node:fs/promises";
import path from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {encryptRuntime30PrivateCheckpoint} from "../dist/runtime30-private-checkpoint-crypto.js";

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..","..");
const KEY_ENV="RUNTIME30_CHECKPOINT_ENCRYPTION_KEY";
function fail(message,code="PRIVATE_CHECKPOINT_ENCRYPTION_FAILED"){throw Object.assign(new Error(message),{code});}
function outsideRepository(candidate){
 const relative=path.relative(ROOT,path.resolve(candidate));
 return relative===".."||(!relative.startsWith(".."+path.sep)&&!path.isAbsolute(relative))?false:true;
}
export function parsePrivateArtifactArgs(args){
 const values=new Map();
 for(const arg of args){
  const match=/^--(input|output|artifact-id)=(.*)$/u.exec(arg);
  if(!match||values.has(match[1]))fail("Invalid or repeated argument: "+arg,"INVALID_ARGUMENT");
  values.set(match[1],match[2]);
 }
 for(const name of ["input","output","artifact-id"])if(!values.get(name))fail("Missing --"+name+" argument.","INVALID_ARGUMENT");
 const input=path.resolve(values.get("input")),output=path.resolve(values.get("output"));
 if(!outsideRepository(input)||!outsideRepository(output))fail("Private artifact input and output must remain outside the Git repository.","OUTPUT_PATH_INSIDE_REPOSITORY");
 if(input===output||path.extname(output)!==".enc.json")fail("Output must be a distinct .enc.json file.","INVALID_ARGUMENT");
 return {input,output,artifactId:values.get("artifact-id")};
}
export async function encryptPrivateArtifactFile(options,env=process.env){
 if(!options||!outsideRepository(options.input)||!outsideRepository(options.output)||path.resolve(options.input)===path.resolve(options.output)){
  fail("Private artifact input and output must be distinct files outside the Git repository.","OUTPUT_PATH_INSIDE_REPOSITORY");
 }
 const encoded=env[KEY_ENV];
 if(typeof encoded!=="string"||!/^[A-Za-z0-9+/]{43}=$/u.test(encoded))fail(KEY_ENV+" must contain a base64-encoded 32-byte key.","ENCRYPTION_KEY_MISSING");
 const key=Buffer.from(encoded,"base64");
 if(key.length!==32||key.toString("base64")!==encoded)fail(KEY_ENV+" must contain exactly 32 base64-decoded bytes.","ENCRYPTION_KEY_INVALID");
 const inputStat=await (await import("node:fs/promises")).lstat(options.input);
 if(!inputStat.isFile()||inputStat.isSymbolicLink())fail("Checkpoint input must be a regular non-symlink file.","INVALID_INPUT_FILE");
 const plaintext=await readFile(options.input);
 const envelope=encryptRuntime30PrivateCheckpoint(plaintext,key,options.artifactId);
 const serialized=JSON.stringify(envelope)+"\n";
 await mkdir(path.dirname(options.output),{recursive:true,mode:0o700});
 const temporary=options.output+".tmp-"+randomBytes(8).toString("hex");
 try{
  await writeFile(temporary,serialized,{flag:"wx",mode:0o600});
  await chmod(temporary,0o600);
  await rename(temporary,options.output);
 }catch(error){await rm(temporary,{force:true});throw error;}
 return {output:options.output,artifactId:options.artifactId,plaintextBytes:envelope.plaintextBytes,ciphertextBytes:Buffer.byteLength(envelope.ciphertextBase64,"base64"),plaintextSha256:envelope.plaintextSha256,encrypted:true,keyPersisted:false};
}
async function main(){
 try{
  const result=await encryptPrivateArtifactFile(parsePrivateArtifactArgs(process.argv.slice(2)));
  process.stdout.write(JSON.stringify(result)+"\n");
 }catch(error){
  process.stderr.write((error?.code??"ERROR")+": "+(error instanceof Error?error.message:String(error))+"\n");
  process.exitCode=1;
 }
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)await main();
