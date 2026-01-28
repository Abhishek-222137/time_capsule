import { handleFileAdd } from "../services/incrementals/handleFileAdd.js";
import { handleFileChange } from "../services/incrementals/handleFileChange.js";
import { handleFileDelete } from "../services/incrementals/handleFileDelete.js";
import { handleFileRename } from "../services/incrementals/handleFileRename.js";
import { shouldIgnorePath } from "../utils/ignore.util.js";

export const processIncrementalJob = async (job) => {
  const { sessionId, changeType, affectedPath, oldPath } = job;
  if (shouldIgnorePath(affectedPath)) return;

  try {
    switch (changeType) {
      case "add":
      case "addDir": // Dono ke liye logic same rakho, handler ke andar check hoga
        await handleFileAdd({ sessionId, affectedPath });
        break;
  
      case "change":
        await handleFileChange({ sessionId, affectedPath });
        break;

      case "rename":
      case "move":
        await handleFileRename({ sessionId, oldPath, newPath: affectedPath });
        break;   

      case "unlink":
      case "unlinkDir": // Delete logic for both file and folder
        await handleFileDelete({ sessionId, affectedPath });
        break;

      default:
        console.warn(` Unknown change type: ${changeType}`);
    }
  } catch (error) {
    console.error(
      ` Error processing ${changeType} for ${affectedPath}:`, 
      error.message,
    );
  }
};
