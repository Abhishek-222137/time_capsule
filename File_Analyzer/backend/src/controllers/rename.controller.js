import fs from "fs/promises";
import path from "path";
import prisma from "../../prisma.js";
import { determineFileType } from "../services/localScanner.service.js";

export const renameFile = async (req, res) => {
  try {
    console.log("Inside the rename file controller");
    
    const { fileId, sessionId, newName } = req.body;

    //Database se file ki current details nikalo
    const file = await prisma.fileMeta.findUnique({
      where: {
        id: fileId,
        scanSessionId: sessionId,
      },
    });

    if (!file) {
      return res.status(404).json({ success: false, message: "File not found in this session" });
    }

    const oldAbsolutePath = file.absolutePath;
    const directory = path.dirname(oldAbsolutePath);
    
    // Naya absolute path taiyaar karo
    const newAbsolutePath = path.join(directory, newName);

    //Physical File System par rename karo
    // Note: Agar file pehle se wahan exist karti hai toh ye error dega (Safety First)
    try {
      await fs.rename(oldAbsolutePath, newAbsolutePath);
    } catch (fsErr) {
      console.error("[FS_RENAME_ERROR]", fsErr);
      return res.status(500).json({ 
        success: false, 
        message: "Could not rename file on disk. Check permissions or if name exists." 
      });
    }

    // Database mein update karo
    const updatedFile = await prisma.fileMeta.update({
      where: { id: fileId },
      data: {
        fileName: newName,
        absolutePath: newAbsolutePath,
        extension: path.extname(newName),
        fileType:determineFileType(newName),
        // updatedAt logic agar aapka schema allow karta hai
      },
    });

    console.log(`[RENAME_SUCCESS] ${file.fileName} -> ${newName}`);

    res.status(200).json({
      success: true,
      message: "File renamed successfully on disk and database",
      data: updatedFile,
    });

  } catch (error) {
    console.error("Error in renameFile controller:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};