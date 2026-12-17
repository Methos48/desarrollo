import test from "node:test";
import assert from "node:assert/strict";
import {
 encryptRuntime30PrivateCheckpoint,
 decryptRuntime30PrivateCheckpoint,
 RUNTIME30_PRIVATE_CHECKPOINT_ENVELOPE_SCHEMA
} from "../dist/index.js";

const key=Buffer.from("0123456789abcdef0123456789abcdef","utf8");
const payload=Buffer.from(JSON.stringify({model:"project-owned",weights:[0.1,-0.2,0.3]}),"utf8");

test("private checkpoint AES-256-GCM round-trips without storing the key",()=>{
 const envelope=encryptRuntime30PrivateCheckpoint(payload,key,"runtime30-neural-v1");
 assert.equal(envelope.schema,RUNTIME30_PRIVATE_CHECKPOINT_ENVELOPE_SCHEMA);
 assert.equal(envelope.algorithm,"aes-256-gcm");
 assert.equal(Object.hasOwn(envelope,"key"),false);
 assert.deepEqual(Buffer.from(decryptRuntime30PrivateCheckpoint(envelope,key,"runtime30-neural-v1")),payload);
});

test("private checkpoint rejects wrong keys, artifact substitution and tampering",()=>{
 const envelope=encryptRuntime30PrivateCheckpoint(payload,key,"runtime30-specialist-v1");
 const wrongKey=Buffer.from("abcdef0123456789abcdef0123456789","utf8");
 assert.throws(()=>decryptRuntime30PrivateCheckpoint(envelope,wrongKey,"runtime30-specialist-v1"));
 assert.throws(()=>decryptRuntime30PrivateCheckpoint(envelope,key,"runtime30-neural-v1"));
 const changed={...envelope,ciphertextBase64:Buffer.from("attacker").toString("base64")};
 assert.throws(()=>decryptRuntime30PrivateCheckpoint(changed,key,"runtime30-specialist-v1"));
});

test("private checkpoint round-trips large ciphertext without regex stack overflow",()=>{
 const largePayload=Buffer.alloc(48*1024*1024,0x61);
 const envelope=encryptRuntime30PrivateCheckpoint(largePayload,key,"runtime30-large-checkpoint");
 const restored=Buffer.from(decryptRuntime30PrivateCheckpoint(envelope,key,"runtime30-large-checkpoint"));
 assert.equal(restored.length,largePayload.length);
 assert.equal(restored[0],0x61);
 assert.equal(restored.at(-1),0x61);
});

test("private checkpoint rejects non-canonical base64 padding and alphabet",()=>{
 const envelope=encryptRuntime30PrivateCheckpoint(payload,key,"runtime30-base64-validation");
 assert.throws(()=>decryptRuntime30PrivateCheckpoint({...envelope,ciphertextBase64:envelope.ciphertextBase64+"!"},key,"runtime30-base64-validation"));
 assert.throws(()=>decryptRuntime30PrivateCheckpoint({...envelope,ciphertextBase64:envelope.ciphertextBase64.slice(0,-1)+"B"},key,"runtime30-base64-validation"));
});

test("private checkpoint validates key size, artifact IDs and envelope shape",()=>{
 assert.throws(()=>encryptRuntime30PrivateCheckpoint(payload,Buffer.alloc(16),"runtime30-test"));
 assert.throws(()=>encryptRuntime30PrivateCheckpoint(payload,key,"../checkpoint"));
 assert.throws(()=>encryptRuntime30PrivateCheckpoint(Buffer.alloc(0),key,"empty-checkpoint"));
 assert.throws(()=>decryptRuntime30PrivateCheckpoint({},"bad","runtime30-test"));
});
