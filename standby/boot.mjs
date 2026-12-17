// Standby boot: decrypts bundle.enc (AES-256-GCM, scrypt) with env STANDBY_KEY, extracts to /tmp/standby, runs server.mjs.
import fs from 'node:fs';import crypto from 'node:crypto';import {execFileSync} from 'node:child_process';
const key=process.env.STANDBY_KEY;if(!key){console.error('STANDBY_KEY missing');process.exit(1);}
const b=fs.readFileSync(new URL('./bundle.enc',import.meta.url));
const salt=b.subarray(0,16),iv=b.subarray(16,28),tag=b.subarray(28,44),ct=b.subarray(44);
const d=crypto.createDecipheriv('aes-256-gcm',crypto.scryptSync(key,salt,32),iv);d.setAuthTag(tag);
const tgz=Buffer.concat([d.update(ct),d.final()]);
fs.rmSync('/tmp/standby',{recursive:true,force:true});fs.mkdirSync('/tmp/standby',{recursive:true});fs.writeFileSync('/tmp/standby.tgz',tgz);
execFileSync('tar',['xzf','/tmp/standby.tgz','-C','/tmp/standby']);fs.unlinkSync('/tmp/standby.tgz');
process.chdir('/tmp/standby');process.env.RESTORE_SQL='/tmp/standby/core.sql';process.env.DB_PATH='/tmp/standby.db';
const willRestore = !fs.existsSync(process.env.DB_PATH) || process.env.FORCE_RESTORE === '1';
await import('/tmp/standby/server.mjs');
try {
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(process.env.DB_PATH, { readOnly: true });
  try {
    const row = db.prepare('SELECT COUNT(*) AS total FROM chat').get();
    console.log(`standby history startup: source=${willRestore ? 'restore' : 'existing'} chat_rows=${row.total}`);
  } finally { db.close(); }
} catch { console.warn('standby history startup: count_unavailable'); }
