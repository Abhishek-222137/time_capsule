import { useEffect } from "react";
import { mergeDeltas } from "../utils/treehelper";
import axios from "axios";

export const useGlobalSync = () => {
  useEffect(() => {
    const pollAllSessions = async () => {
      const trackedSessions = JSON.parse(
        localStorage.getItem("allSessions") || "[]",
      );

      for (const session of trackedSessions) {
        const { sessionId } = session;

        const localTreeKey = `tree_${sessionId}`;
        const localTreeData = JSON.parse(localStorage.getItem(localTreeKey));
        if (localTreeData) {
          console.log("inside global tree update");

          const lastSync = localTreeData.updatedAt;

          try {
            const res = await axios.get(
              `http://localhost:3000/api/scan/tree/sync/${sessionId}`,
              {
                params: { since: lastSync },
              },
            );
            const hasDeltas = res.data.deltas && res.data.deltas.length > 0;
            const hasDeletions =
              res.data.deletedIds && res.data.deletedIds.length > 0;

            if (res.data.hasUpdates || hasDeltas || hasDeletions) {
              console.log(
                `[Sync] Updates detected for ${sessionId}. Deltas: ${hasDeltas}, Deletes: ${hasDeletions}`,
              );
              const updatedTree = mergeDeltas(
                localTreeData.tree,
                res.data.deltas || [],
                res.data.deletedIds || [],
              );
              console.log(res.data.deltas);

              localStorage.setItem(
                localTreeKey,
                JSON.stringify({
                  tree: updatedTree,
                  updatedAt: res.data.serverTime,
                }),
              );

              window.dispatchEvent(
                new CustomEvent(`tree_updated_${sessionId}`, {
                  detail: updatedTree,
                }),
              );
            }
          } catch (err) {
            console.error(`Polling failed for ${sessionId}`, err);
          }
        }
      }
    };
    pollAllSessions();

    const interval = setInterval(pollAllSessions, 80000);
    return () => clearInterval(interval);
  }, []);
};
