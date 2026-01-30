import prisma from "../../../prisma.js";

const cleanupJsonArrayInTable = async (tableName, fileId) => {
  try {
    // 1. Dhoondho wo saare records jisme ye fileId hai
    // Quotes wala hack: search for '"id"' instead of 'id' to avoid partial matches
    const searchPattern = `"${fileId}"`;
    
    const affectedGroups = await prisma[tableName].findMany({
      where: { fileIds: { contains: searchPattern } }
    });

    if (affectedGroups.length === 0) return;

    console.log(`[CLEANUP][${tableName}] Found ${affectedGroups.length} groups containing file: ${fileId}`);

    for (const group of affectedGroups) {
      let ids = [];
      try {
        ids = JSON.parse(group.fileIds || "[]");
      } catch (e) {
        console.error(`[CLEANUP][${tableName}] JSON Parse error in group ${group.id}`);
        continue; 
      }
      
      const originalCount = ids.length;
      ids = ids.filter(id => id !== fileId);

      // Agar ID remove hui hai tabhi DB touch karo
      if (ids.length < originalCount) {
        if (ids.length < 2) {
          // CASE: Group bekar ho gaya (Groups minimum 2 files ke hone chahiye)
          await prisma[tableName].delete({ where: { id: group.id } });
          console.log(`[CLEANUP][${tableName}] Group ${group.id} deleted (less than 2 files left)`);
        } else {
          // CASE: Group update karo
          await prisma[tableName].update({
            where: { id: group.id },
            data: { fileIds: JSON.stringify(ids) }
          });
          console.log(`[CLEANUP][${tableName}] File removed from group ${group.id}`);
        }
      }
    }
  } catch (error) {
    console.error(`[ERROR][CLEANUP][${tableName}] Failed:`, error.message);
    throw error; // Master function ko signal dene ke liye
  }
};

export const cleanupFromDuplicateGroups = async (fileId) => {
  await cleanupJsonArrayInTable('duplicateGroup', fileId);
};

export const cleanupFromNamingAnomalies = async (fileId) => {
  await cleanupJsonArrayInTable('namingAnomaly', fileId);
};

export const cleanupFromInefficiencyGroups = async (fileId) => {
  await cleanupJsonArrayInTable('inefficiencyGroup', fileId);
};

export const cleanupEverywhere = async (fileId) => {
  console.log(`[MASTER_CLEANUP] Starting purge for File ID: ${fileId}`);
  
  try {
    //Sabse pehle FileHash saaf karo (Foreign key relation)
    await prisma.fileHash.deleteMany({ where: { fileMetaId: fileId } });
    console.log(`[MASTER_CLEANUP] Hashes deleted for: ${fileId}`);

    //Parallel mein saare Intelligence groups saaf karo
    await Promise.all([
      cleanupFromDuplicateGroups(fileId),
      cleanupFromNamingAnomalies(fileId),
      cleanupFromInefficiencyGroups(fileId)
    ]);
    
    console.log(`[MASTER_CLEANUP] Complete success for File ID: ${fileId}`);
  } catch (err) {
    console.error(`[MASTER_CLEANUP] Master Purge failed for ${fileId}:`, err.message);
  }
};