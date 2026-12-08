import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
import {
  runRuntime30PublicTrainingCycle,
  pullRuntime30PublicCheckpoint,
  pushRuntime30PublicCheckpoint
} from "../scripts/run-runtime30-public-training-cycle.mjs";
import {encryptRuntime30PrivateCheckpoint} from "../dist/runtime30-private-checkpoint-crypto.js";

const env={GITHUB_TOKEN:"github-actions-test-token-123456",GITHUB_REPOSITORY:"Methos48/desarrollo"};
const endpoint="https://api.github.com/repos/Methos48/desarrollo/contents/1/runtime30-checkpoints/checkpoint-bundle.json";
const sha=value=>createHash("sha256").update(value).digest("hex");

test("public checkpoint configuration is restricted to the existing public project repository",async()=>{
  await assert.rejects(()=>runRuntime30PublicTrainingCycle([],{}),{code:"GITHUB_TOKEN_MISSING"});
  await assert.rejects(()=>runRuntime30PublicTrainingCycle([],{...env,GITHUB_REPOSITORY:"Methos48/other"}),{code:"PUBLIC_CHECKPOINT_REPOSITORY_INVALID"});
});

test("public checkpoint download validates JSON and writes the exact bytes",async()=>{
  const bytes=Buffer.from(JSON.stringify({schema:"runtime30-test-bundle/1",generation:1}));
  let written;
  const result=await pullRuntime30PublicCheckpoint({
    token:env.GITHUB_TOKEN,endpoint,outputPath:"/tmp/runtime30-public-test.json",
    fetchImpl:async()=>({status:200,ok:true,arrayBuffer:async()=>bytes}),
    writeFileImpl:async(_path,value)=>{written=Buffer.from(value);}
  });
  assert.equal(result.found,true);
  assert.equal(result.sha256,sha(bytes));
  assert.deepEqual(written,bytes);
});

test("public checkpoint upload uses the existing file SHA and publishes plaintext JSON",async()=>{
  const bytes=Buffer.from(JSON.stringify({schema:"runtime30-test-bundle/1",generation:2}));
  let putBody;
  let calls=0;
  const result=await pushRuntime30PublicCheckpoint({
    token:env.GITHUB_TOKEN,endpoint,inputPath:"/tmp/runtime30-public-test.json",
    readFileImpl:async()=>bytes,
    fetchImpl:async(_url,options)=>{
      calls++;
      if(options.method!=="PUT")return {ok:true,status:200,json:async()=>({sha:"existing-blob-sha"})};
      putBody=JSON.parse(options.body);
      return {ok:true,status:200};
    }
  });
  assert.equal(result.public,true);
  assert.equal(result.sha256,sha(bytes));
  assert.equal(calls,2);
  assert.equal(putBody.sha,"existing-blob-sha");
  assert.deepEqual(Buffer.from(putBody.content,"base64"),bytes);
});

test("public training cycle resumes, publishes plaintext checkpoint, and verifies round trip",async()=>{
  let stored=Buffer.from(JSON.stringify({schema:"runtime30-test-bundle/1",generation:1}));
  let pullCount=0;
  let pushCount=0;
  let resumeSeen=false;
  const result=await runRuntime30PublicTrainingCycle(["--max-code-points=4000"],env,{
    pullImpl:async({outputPath})=>{
      pullCount++;
      if(stored===null)return {found:false};
      await writeFile(outputPath,stored,{flag:"wx",mode:0o600});
      return {found:true,sha256:sha(stored),bytes:stored.length};
    },
    trainImpl:async(args,trainingEnv)=>{
      assert.match(trainingEnv.RUNTIME30_CHECKPOINT_ENCRYPTION_KEY,/^[A-Za-z0-9+/]{43}=$/u);
      const resume=args.find(value=>value.startsWith("--resume-checkpoint-bundle="));
      resumeSeen=Boolean(resume);
      const output=args.find(value=>value.startsWith("--output=")).slice("--output=".length);
      const bundle=Buffer.from(JSON.stringify({schema:"runtime30-test-bundle/1",generation:2}));
      const key=Buffer.from(trainingEnv.RUNTIME30_CHECKPOINT_ENCRYPTION_KEY,"base64");
      const envelope=encryptRuntime30PrivateCheckpoint(bundle,key,"runtime30-checkpoint-bundle");
      await writeFile(output.replace(/\.json$/u,".checkpoint-bundle.enc.json"),JSON.stringify(envelope)+"\n",{flag:"wx",mode:0o600});
      return {status:"trained-and-runtime-verified",languagesTrained:30,encryptedArtifacts:[{kind:"bundle"}]};
    },
    pushImpl:async({inputPath})=>{
      pushCount++;
      stored=await readFile(inputPath);
      return {uploaded:true,public:true,sha256:sha(stored),bytes:stored.length};
    }
  });
  assert.equal(result.status,"trained-and-runtime-verified");
  assert.equal(result.languagesTrained,30);
  assert.equal(result.checkpointPersistence.encrypted,false);
  assert.equal(result.checkpointPersistence.publiclyReadable,true);
  assert.equal(result.checkpointPersistence.roundTripVerified,true);
  assert.equal(pullCount,2);
  assert.equal(pushCount,1);
  assert.equal(resumeSeen,true);
  assert.equal(JSON.parse(stored.toString("utf8")).generation,2);
});
