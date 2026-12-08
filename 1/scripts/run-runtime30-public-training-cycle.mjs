#!/usr/bin/env node
/**
 * Public-checkpoint RUNTIME-30 cycle.
 * Checkpoints are intentionally plaintext and publicly readable in this repository,
 * as explicitly authorized by the project owner. Corpus source text remains transient.
 */
import {randomBytes,createHash} from "node:crypto";
import {mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {encryptRuntime30PrivateCheckpoint,decryptRuntime30PrivateCheckpoint} from "../dist/runtime30-private-checkpoint-crypto.js";
import {runEncryptedApprovedTraining} from "./train-encrypted-approved-literature-runtime30.mjs";

const OWNER="Methos48";
const REPOSITORY="desarrollo";
const CHECKPOINT_PATH="runtime30-checkpoints/checkpoint-bundle.json";
const MAX_CHECKPOINT_BYTES=256*1024*1024;
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..","..");
const sha256=value=>createHash("sha256").update(value).digest("hex");

function getConfig(env) {
  const token=env.GITHUB_TOKEN;
  const repository=env.GITHUB_REPOSITORY;
  if(typeof token!=="string"||token.length<16) throw Object.assign(new Error("The automatic GITHUB_TOKEN is unavailable."),{code:"GITHUB_TOKEN_MISSING"});
  if(repository!==OWNER+"/"+REPOSITORY) throw Object.assign(new Error("Public checkpoint writes are restricted to Methos48/desarrollo."),{code:"PUBLIC_CHECKPOINT_REPOSITORY_INVALID"});
  return {token,endpoint:"https://api.github.com/repos/"+OWNER+"/"+REPOSITORY+"/contents/"+CHECKPOINT_PATH};
}
function headers(token,extra={}) {
  return {authorization:"Bearer "+token,accept:"application/vnd.github+json","x-github-api-version":"2022-11-28",...extra};
}
export async function pullRuntime30PublicCheckpoint({token,endpoint,fetchImpl=fetch,outputPath,writeFileImpl=writeFile}) {
  const response=await fetchImpl(endpoint,{headers:headers(token)});
  if(response.status===404)return Object.freeze({found:false});
  if(!response.ok)throw new Error("Public checkpoint download failed with HTTP "+response.status+".");
  const record=await response.json();
  if(typeof record.content!=="string"||record.encoding!=="base64")throw new Error("Public checkpoint response encoding is invalid.");
  const bytes=Buffer.from(record.content.replace(/\\s/gu,""),"base64");
  if(bytes.length<1||bytes.length>MAX_CHECKPOINT_BYTES)throw new Error("Public checkpoint has an invalid size.");
  const text=bytes.toString("utf8");
  let bundle;
  try{bundle=JSON.parse(text);}catch{throw new Error("Public checkpoint is not valid JSON.");}
  if(!bundle||typeof bundle!=="object"||Array.isArray(bundle))throw new Error("Public checkpoint root must be a JSON object.");
  await writeFileImpl(outputPath,bytes,{flag:"wx",mode:0o600});
  return Object.freeze({found:true,sha256:sha256(bytes),bytes:bytes.length,blobSha:record.sha});
}
export async function pushRuntime30PublicCheckpoint({token,endpoint,inputPath,fetchImpl=fetch,readFileImpl=readFile}) {
  const bytes=await readFileImpl(inputPath);
  if(bytes.length<1||bytes.length>MAX_CHECKPOINT_BYTES)throw new Error("Checkpoint size is outside the supported limit.");
  const text=bytes.toString("utf8");
  try{JSON.parse(text);}catch{throw new Error("Refusing to publish a checkpoint that is not valid JSON.");}
  const current=await fetchImpl(endpoint,{headers:headers(token)});
  let sha;
  if(current.ok){const record=await current.json();if(typeof record.sha!=="string")throw new Error("Existing checkpoint has no Git blob SHA.");sha=record.sha;}
  else if(current.status!==404)throw new Error("Existing public checkpoint lookup failed with HTTP "+current.status+".");
  const body={message:"RUNTIME-30 public checkpoint update",content:bytes.toString("base64"),branch:"main",...(sha?{sha}:{})};
  const response=await fetchImpl(endpoint,{method:"PUT",headers:headers(token,{"content-type":"application/json"}),body:JSON.stringify(body)});
  if(!response.ok)throw new Error("Public checkpoint upload failed with HTTP "+response.status+".");
  return Object.freeze({uploaded:true,sha256:sha256(bytes),bytes:bytes.length,public:true});
}
function validateArgs(args) {
  if(!Array.isArray(args))throw new TypeError("Training arguments must be an array.");
  for(const arg of args)if(typeof arg!=="string"||arg.startsWith("--output=")||arg.startsWith("--resume-checkpoint-bundle=")||arg.startsWith("--resume-neural-checkpoint="))throw new Error("Output and resume paths are controlled by the public training cycle.");
}
export async function runRuntime30PublicTrainingCycle(args=[],env=process.env,dependencies={}) {
  const config=getConfig(env);validateArgs(args);
  const makeTemp=dependencies.mkdtempImpl??mkdtemp;
  const removeTemp=dependencies.rmImpl??rm;
  const read=dependencies.readFileImpl??readFile;
  const write=dependencies.writeFileImpl??writeFile;
  const pull=dependencies.pullImpl??pullRuntime30PublicCheckpoint;
  const push=dependencies.pushImpl??pushRuntime30PublicCheckpoint;
  const train=dependencies.trainImpl??runEncryptedApprovedTraining;
  const staging=await makeTemp(path.join(os.tmpdir(),"runtime30-public-training-"));
  const key=randomBytes(32);
  const keyBase64=key.toString("base64");
  const previousPath=path.join(staging,"previous-public-checkpoint.json");
  const resumePath=path.join(staging,"resume-checkpoint-bundle.enc.json");
  const outputPath=path.join(staging,"runtime30-profile.json");
  const nextPath=path.join(staging,"next-public-checkpoint.json");
  try {
    const previous=await pull({...config,outputPath:previousPath,...(dependencies.fetchImpl?{fetchImpl:dependencies.fetchImpl}:{}),...(dependencies.writeFileImpl?{writeFileImpl:dependencies.writeFileImpl}:{})});
    const trainingArgs=[...args,"--output="+outputPath];
    if(previous.found){
      const prior=await read(previousPath);
      const envelope=encryptRuntime30PrivateCheckpoint(prior,key,"runtime30-checkpoint-bundle");
      await write(resumePath,JSON.stringify(envelope)+"\\n",{flag:"wx",mode:0o600});
      trainingArgs.push("--resume-checkpoint-bundle="+resumePath);
    }
    const training=await train(trainingArgs,{...env,RUNTIME30_CHECKPOINT_ENCRYPTION_KEY:keyBase64},dependencies.trainingDependencies??{});
    const encryptedBundlePath=outputPath.replace(/\\.json$/u,".checkpoint-bundle.enc.json");
    const encryptedBundle=JSON.parse(await read(encryptedBundlePath,"utf8"));
    const plaintext=Buffer.from(decryptRuntime30PrivateCheckpoint(encryptedBundle,key,"runtime30-checkpoint-bundle"));
    await write(nextPath,plaintext,{flag:"wx",mode:0o600});
    const persisted=await push({...config,inputPath:nextPath,...(dependencies.fetchImpl?{fetchImpl:dependencies.fetchImpl}:{}),...(dependencies.readFileImpl?{readFileImpl:dependencies.readFileImpl}:{})});
    const verifyPath=path.join(staging,"verified-public-checkpoint.json");
    const verified=await pull({...config,outputPath:verifyPath,...(dependencies.fetchImpl?{fetchImpl:dependencies.fetchImpl}:{}),...(dependencies.writeFileImpl?{writeFileImpl:dependencies.writeFileImpl}:{})});
    if(!verified.found||verified.sha256!==persisted.sha256)throw Object.assign(new Error("Public checkpoint round-trip verification failed."),{code:"PUBLIC_CHECKPOINT_ROUNDTRIP_FAILED"});
    const {encryptedArtifacts,...summary}=training;
    return Object.freeze({...summary,encryptedArtifactCount:Array.isArray(encryptedArtifacts)?encryptedArtifacts.length:0,checkpointPersistence:Object.freeze({
      mode:previous.found?"resumed-and-replaced":"initial-public-checkpoint",
      encrypted:false,public:true,publiclyReadable:true,persisted:true,roundTripVerified:true,
      sha256:persisted.sha256,bytes:persisted.bytes,plaintextCheckpointPersisted:true,
      encryptionKey:"ephemeral-only; not needed to read the public checkpoint"
    })});
  } finally {key.fill(0);await removeTemp(staging,{recursive:true,force:true});}
}
async function main() {
  const result=await runRuntime30PublicTrainingCycle(process.argv.slice(2));
  process.stdout.write(JSON.stringify(result,null,2)+"\\n");
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)main().catch(error=>{
  process.stderr.write(JSON.stringify({code:error?.code??"RUNTIME30_PUBLIC_TRAINING_FAILED",message:String(error?.message??error)})+"\\n");
  process.exitCode=1;
});
