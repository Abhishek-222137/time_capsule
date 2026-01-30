import { processIncrementalJob } from "../workers/incremental.worker.js";

const queue = [];
let isProcessing = false;

export const enqueueIncrementalJob = (job) => {
  queue.push(job);
  console.log(`Job added to queue: ${job.changeType} on ${job.affectedPath}`);
  
  // Worker ko trigger karo agar wo so raha hai
  if (!isProcessing) {
    runWorker();
  }
};  
 
const runWorker = async () => {
  isProcessing = true;
  while (queue.length > 0) {
    const currentJob = queue.shift(); // Pehla job uthao
    try {
      await processIncrementalJob(currentJob);
    } catch (err) {
      console.error("Worker Error:", err);
    }
  }
  isProcessing = false;
};  