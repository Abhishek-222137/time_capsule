import prisma from "../../../prisma.js";
import path from "path"
import { cleanupFromNamingAnomalies } from "../incrementalHelper/cleanupFromGroups.js";
import { detectNamingAnomaliesForBase } from "../incrementalHelper/namingAnomaliesForBase.js";

export const handleFileRename = async ({ sessionId, oldPath, newPath }) => {
  try {
    //Purana record dhoondho
    console.log("inside handle file rename ",oldPath,newPath);
    
    const oldFile = await prisma.fileMeta.findUnique({
      where: {
        absolutePath_scanSessionId: {
          absolutePath: oldPath,
          scanSessionId: sessionId,
        },
      },
    });

    if (!oldFile) {
      console.log("No file found on past address");
      
      return; 
    }

    // Database mein Path Update karo (Sabse Fast!)
    const updatedFile = await prisma.fileMeta.update({
      where: { id: oldFile.id },
      data: {
        absolutePath: newPath,
        fileName: path.basename(newPath),
        extension: path.extname(newPath),
      },
    });

    // Naming Anomaly Logic (Kyunki naam badla hai, toh group badal sakta hai)
    // Purane naam ke group se safai karo
    // await cleanupFromNamingAnomalies(oldFile.id);
    
    // // Naye naam ke hisaab se check karo
    // await detectNamingAnomaliesForBase(sessionId, updatedFile.fileName, updatedFile.id);

    console.log(`Renamed: ${path.basename(oldPath)} -> ${updatedFile.fileName}`);

  } catch (err) {
    console.error("Error in Rename Handler:", err.message);
  }
};