/**
 * RUNTIME-30 private checkpoint envelope.
 *
 * AES-256-GCM authenticated encryption for project-owned checkpoint bytes.
 * The 32-byte key is supplied by the caller and is never serialized.
 * This module deliberately does not persist files or manage secrets.
 */
import {createCipheriv,createDecipheriv,createHash,randomBytes,timingSafeEqual} from "node:crypto";

export const RUNTIME30_PRIVATE_CHECKPOINT_ENVELOPE_SCHEMA="runtime30-private-checkpoint-aes256gcm/1";
export const RUNTIME30_PRIVATE_CHECKPOINT_MAX_BYTES=256*1024*1024;
const ALGORITHM="aes-256-gcm";
const IV_BYTES=12;
const TAG_BYTES=16;

export interface Runtime30PrivateCheckpointEnvelope {
 readonly schema:typeof RUNTIME30_PRIVATE_CHECKPOINT_ENVELOPE_SCHEMA;
 readonly algorithm:typeof ALGORITHM;
 readonly artifactId:string;
 readonly ivBase64:string;
 readonly authTagBase64:string;
 readonly ciphertextBase64:string;
 readonly plaintextSha256:string;
 readonly plaintextBytes:number;
}

function assertKey(key:Uint8Array):Buffer {
 if(!(key instanceof Uint8Array)||key.byteLength!==32)throw new TypeError("RUNTIME-30 checkpoint encryption requires an externally supplied 32-byte key.");
 return Buffer.from(key);
}
function assertArtifactId(value:string):void {
 if(typeof value!=="string"||value.length<1||value.length>160||!/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/u.test(value)){
  throw new TypeError("Checkpoint artifactId must be a stable 1-160 character identifier.");
 }
}
function sha256(value:Uint8Array):string{return createHash("sha256").update(value).digest("hex");}
function aad(artifactId:string):Buffer{return Buffer.from(RUNTIME30_PRIVATE_CHECKPOINT_ENVELOPE_SCHEMA+"\u0000"+artifactId,"utf8");}
function decodeBase64(value:string,label:string,expectedBytes?:number):Buffer {
 if(typeof value!=="string"||value.length===0||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u.test(value)){
  throw new TypeError("Invalid checkpoint "+label+" encoding.");
 }
 const decoded=Buffer.from(value,"base64");
 if(decoded.toString("base64")!==value||(expectedBytes!==undefined&&decoded.length!==expectedBytes)){
  throw new TypeError("Invalid checkpoint "+label+" length or encoding.");
 }
 return decoded;
}

export function encryptRuntime30PrivateCheckpoint(
 plaintext:Uint8Array,
 key:Uint8Array,
 artifactId:string
):Runtime30PrivateCheckpointEnvelope {
 const secret=assertKey(key);
 assertArtifactId(artifactId);
 if(!(plaintext instanceof Uint8Array)||plaintext.byteLength<1||plaintext.byteLength>RUNTIME30_PRIVATE_CHECKPOINT_MAX_BYTES){
  throw new RangeError("Checkpoint plaintext must be a Uint8Array within the configured size limit.");
 }
 const iv=randomBytes(IV_BYTES);
 const cipher=createCipheriv(ALGORITHM,secret,iv,{authTagLength:TAG_BYTES});
 cipher.setAAD(aad(artifactId));
 const ciphertext=Buffer.concat([cipher.update(plaintext),cipher.final()]);
 return Object.freeze({
  schema:RUNTIME30_PRIVATE_CHECKPOINT_ENVELOPE_SCHEMA,
  algorithm:ALGORITHM,
  artifactId,
  ivBase64:iv.toString("base64"),
  authTagBase64:cipher.getAuthTag().toString("base64"),
  ciphertextBase64:ciphertext.toString("base64"),
  plaintextSha256:sha256(plaintext),
  plaintextBytes:plaintext.byteLength
 });
}

export function decryptRuntime30PrivateCheckpoint(
 envelope:Runtime30PrivateCheckpointEnvelope,
 key:Uint8Array,
 expectedArtifactId:string
):Uint8Array {
 const secret=assertKey(key);
 assertArtifactId(expectedArtifactId);
 if(!envelope||envelope.schema!==RUNTIME30_PRIVATE_CHECKPOINT_ENVELOPE_SCHEMA||
    envelope.algorithm!==ALGORITHM||envelope.artifactId!==expectedArtifactId||
    !Number.isSafeInteger(envelope.plaintextBytes)||envelope.plaintextBytes<0||
    envelope.plaintextBytes>RUNTIME30_PRIVATE_CHECKPOINT_MAX_BYTES||
    !/^[a-f0-9]{64}$/u.test(envelope.plaintextSha256)){
  throw new TypeError("Checkpoint envelope metadata is invalid or does not match the requested artifact.");
 }
 const iv=decodeBase64(envelope.ivBase64,"IV",IV_BYTES);
 const tag=decodeBase64(envelope.authTagBase64,"authentication tag",TAG_BYTES);
 const ciphertext=decodeBase64(envelope.ciphertextBase64,"ciphertext");
 if(ciphertext.byteLength!==envelope.plaintextBytes)throw new TypeError("Checkpoint ciphertext length does not match its metadata.");
 const decipher=createDecipheriv(ALGORITHM,secret,iv,{authTagLength:TAG_BYTES});
 decipher.setAAD(aad(expectedArtifactId));
 decipher.setAuthTag(tag);
 const plaintext=Buffer.concat([decipher.update(ciphertext),decipher.final()]);
 const actualHash=Buffer.from(sha256(plaintext),"hex");
 const expectedHash=Buffer.from(envelope.plaintextSha256,"hex");
 if(plaintext.byteLength!==envelope.plaintextBytes||!timingSafeEqual(actualHash,expectedHash)){
  throw new Error("Checkpoint integrity verification failed.");
 }
 return new Uint8Array(plaintext);
}
