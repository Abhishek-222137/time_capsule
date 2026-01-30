import crypto from "crypto";
import fs from "fs";
import fsPromises from "fs/promises";
import path from "path";
import sharp from "sharp"; // Visual hashing
import * as pdf from "pdf-parse";
import mammoth from "mammoth";
import { SimHash } from "simhash-js";
import natural from "natural";
import MurmurHash3 from "imurmurhash";
import ffmpeg from "fluent-ffmpeg";
import { PassThrough } from "stream";
import { isSimHashable } from "../services/duplicate.service.js";

// Exact Hash (SHA-256)
export const generateSHA256 = (filePath) => {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);
    stream.on("data", (data) => hash.update(data));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", reject);
  });
};

export const generatePHash = async (filePath, fileType) => {
  try {
    let targetBuffer;

    if (fileType === "image") {
      targetBuffer = await sharp(filePath)
        .resize(8, 8, { fit: "fill" })
        .greyscale()
        .raw()
        .toBuffer();
    } else if (fileType === "video") {
      targetBuffer = await new Promise((resolve, reject) => {
        const chunks = [];
        const passthrough = new PassThrough();

        // FFmpeg command configuration
        const command = ffmpeg(filePath)
          .inputOptions([
            "-ss 00:00:01", // Fast seek to 1 second
            "-t 1", // Sirf 1 second read karo
          ])
          .outputOptions([
            "-vframes 1", // Sirf ek frame extract karo
            "-f image2", // Image format output
            "-vcodec mjpeg", // JPEG codec for Sharp compatibility
          ])
          .on("start", (cmd) => {
            // Debug: console.log("Running FFmpeg:", cmd);
          })
          .on("error", (err) => {
            // Agar yahan "Invalid data" aaye, toh hum "FILE_BUSY" bhejenge
            if (err.message.includes("Invalid data")) {
              reject(new Error("FILE_BUSY"));
            } else {
              reject(err);
            }
          });

        // Pipe to stream and collect chunks
        command.pipe(passthrough);

        passthrough.on("data", (chunk) => chunks.push(chunk));
        passthrough.on("end", () => {
          const result = Buffer.concat(chunks);
          if (result.length === 0) {
            reject(new Error("FILE_BUSY")); // Buffer khali matlab file ready nahi thi
          } else {
            resolve(result);
          }
        });

        passthrough.on("error", reject);
      }).then((buf) => sharp(buf).resize(8, 8).greyscale().raw().toBuffer());
    }

    if (!targetBuffer) return null;

    // Hashing Logic
    let hash = "";
    const avg = targetBuffer.reduce((a, b) => a + b) / targetBuffer.length;
    for (let i = 0; i < targetBuffer.length; i++) {
      hash += targetBuffer[i] > avg ? "1" : "0";
    }
    return hash;
  } catch (err) {
    // Agar humne reject kiya hai toh yahan catch hoga
    if (err.message === "FILE_BUSY") {
      throw err; // Upar handleFileAdd ko retry ke liye signal bhejo
    }
    console.error(`[PHASH_ERROR] Failed for ${filePath}:`, err.message);
    return null;
  }
};
  
const CONTENT_TAG_MAP = {
  Finance: {
    keywords: [
      "invoice",
      "billing",
      "receipt",
      "salary",
      "payment",
      "gst",
      "tax",
      "ledger",
      "balance",
      "debit",
      "credit",
      "transaction",
      "cheque",
      "account",
    ],
    patterns: [
      /\binvoice\s*#?[\w-]*/,
      /total.*[\$₹€]/i,
      /amount.*[\$₹€]/i,
      /\bpaid\b/,
      /\bdue\b/,
      /\btax\b.*\d/i,
    ],
  },
  Legal: {
    keywords: [
      "contract",
      "agreement",
      "policy",
      "terms",
      "confidential",
      "affidavit",
      "clause",
      "hereby",
      "whereas",
      "plaintiff",
      "defendant",
    ],
    patterns: [
      /\bSection\s+\d+/i,
      /\bArticle\s+\d+/i,
      /whereas/i,
      /herein/i,
      /\bagreement\b/i,
    ],
  },
  Career: {
    keywords: [
      "resume",
      "cv",
      "portfolio",
      "experience",
      "education",
      "hiring",
      "employment",
      "qualification",
      "skill",
      "project",
    ],
    patterns: [
      /\bexperience\b.*:/i,
      /\bskill.*:/i,
      /education/i,
      /\bexpertise\b/i,
    ],
  },
  "Tech/Code": {
    keywords: [
      "function",
      "import",
      "const",
      "class",
      "async",
      "interface",
      "export",
      "return",
      "require",
      "module",
      "variable",
      "array",
    ],
    patterns: [
      /function\s+\w+\s*\(/,
      /const\s+\w+\s*=/,
      /class\s+\w+/,
      /import\s+.*from/,
      /\{.*\}/,
    ],
  },
  Personal: {
    keywords: [
      "letter",
      "journal",
      "diary",
      "secret",
      "personal",
      "private",
      "memo",
      "note",
      "thought",
    ],
    patterns: [/\bdear\s+\w+/i, /yours?/i, /sincerely/i, /\bhope\b/i],
  },
};

export const suggestTagsFromContent = (text) => {
  if (!text || text.length === 0) return [];

  const tokenizer = new natural.WordTokenizer();
  const stemmer = natural.PorterStemmer;
  const textLower = text.toLowerCase();
  const tokens = tokenizer.tokenize(textLower);
  const stemmedTokens = tokens.map((token) => stemmer.stem(token));

  const tagScores = {};
  const firstPage = text.substring(0, 15000); // Check more content

  for (const [tag, config] of Object.entries(CONTENT_TAG_MAP)) {
    let score = 0;

    // Keyword matching with stemming
    const stemmedKeywords = config.keywords.map((k) =>
      stemmer.stem(k.toLowerCase()),
    );
    stemmedKeywords.forEach((keyword) => {
      const count = stemmedTokens.filter((t) => t === keyword).length;
      score += count * 1; // Keyword weight
    });

    // Pattern matching (higher weight)
    config.patterns.forEach((pattern) => {
      const matches = (firstPage.match(pattern) || []).length;
      score += matches * 3; // Pattern weight higher
    });

    if (score > 0) tagScores[tag] = score;
  }

  // Return top 5 tags sorted by relevance with threshold
  return Object.entries(tagScores)
    .filter(([_, score]) => score >= 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([tag]) => tag);
};

// Helper: 128-bit hash simulate karne ke liye function
const get128BitHashParts = (token) => {
  // 4 alag seeds se 32-bit hashes nikaal kar jodo (Total 128 bits)
  const h1 = new MurmurHash3(token, 0).result();
  const h2 = new MurmurHash3(token, 1).result();
  const h3 = new MurmurHash3(token, 2).result();
  const h4 = new MurmurHash3(token, 3).result();
  return [h1, h2, h3, h4];
};

// Har file type ke liye parsers
export const generateFileSimHash = async (absolutePath) => {
  try {
    const ext = path.extname(absolutePath).toLowerCase();
    if (!isSimHashable(ext)) {
      return null;
    }

    let text = "";

    // 1. Processing Logic based on Extension
    if (ext === ".pdf") {
      const dataBuffer = await fsPromises.readFile(absolutePath);
      const data = await pdf(dataBuffer);
      text = data.text;
    } else if (ext === ".docx") {
      const dataBuffer = await fsPromises.readFile(absolutePath);
      const result = await mammoth.extractRawText({ buffer: dataBuffer });
      text = result.value;
    } else {
      // Default: Baki saari files (code, config, meta) text/utf8 ki tarah read hongi
      text = await fsPromises.readFile(absolutePath, "utf8");
    }

    if (!text || text.trim().length === 0) {
      return { hash: null, autoTags: [], contentSizeAnalyzed: 0 };
    }

    const contentForAnalysis = text.substring(0, 15000);
    const autoTags = suggestTagsFromContent(contentForAnalysis);

    // 128-bit SimHash Implementation
    // Clean text and Tokenize (Shingles ya Words)
    const tokens = text
      .toLowerCase()
      .replace(/[^\w\s]/g, "")
      .split(/\s+/)
      .filter((t) => t.length > 2);

    // 128-bit V-vector initialize karo (zeros se)
    const v = new Array(128).fill(0);

    for (const token of tokens) {
      const hashes = get128BitHashParts(token); // 4 chunks of 32 bits

      for (let i = 0; i < 128; i++) {
        const hashIdx = Math.floor(i / 32); // Kaunsa 32-bit chunk use karna hai
        const bitIdx = i % 32; // Us chunk ka kaunsa bit

        // Bit check logic (32-bit integer ke liye)
        const bitIsSet = (hashes[hashIdx] & (1 << bitIdx)) !== 0;

        if (bitIsSet) v[i]++;
        else v[i]--;
      }
    }

    //Generate Fingerprint (Fingerprint vector ko 128-bit string/hex mein badlo)
    let fingerprint = "";
    for (let i = 0; i < 128; i++) {
      fingerprint += v[i] > 0 ? "1" : "0";
    }

    // Binary string ko Hex mein convert karo storage bachaane ke liye
    const hexHash = binaryToHex(fingerprint);

    return {
      hash: hexHash,
      autoTags,
      contentSizeAnalyzed: contentForAnalysis.length,
    };
  } catch (error) {
    console.error(`[SimHash Error] ${absolutePath}:`, error.message);
    return { hash: null, autoTags: [] };
  }
};

// Helper to convert 128-bit binary string to Hex
const binaryToHex = (bin) => {
  let hex = "";
  for (let i = 0; i < bin.length; i += 4) {
    hex += parseInt(bin.substr(i, 4), 2).toString(16);
  }
  return hex;
};
