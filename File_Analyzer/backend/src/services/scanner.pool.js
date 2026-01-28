import Piscina from 'piscina';
import path from 'path';
import { fileURLToPath } from 'url';
import os from "os";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const cpuCount = os.cpus().length; // Aapke computer mein kitne cores hain

export const workerPool = new Piscina({
  filename: path.resolve(__dirname, '../workers/main.worker.js'),
  // minThreads: Math.max(2, Math.floor(cpuCount / 4)), // Kam se kam 2 ya total ka 25%
  maxThreads: 2, // Jitne cores, utne threads (Full Power!)
  idleTimeout: 10000 ,
  resourceLimits: { maxOldSpaceSizeMb: 512 }
});   