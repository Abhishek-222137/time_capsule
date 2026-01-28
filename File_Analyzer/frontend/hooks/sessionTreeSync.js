import { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { mergeDeltas } from "../utils/treehelper";

export const useSessionTree = (sessionId, setLoading) => {
  const [tree, setTree] = useState(null);
  console.log("i am inside use sesseion tree", sessionId);

  const syncSessionTree = useCallback(async () => {
    if (!sessionId) return;

    setLoading(true);
    const localKey = `tree_${sessionId}`;
    const localData = JSON.parse(localStorage.getItem(localKey));

    const lastSync = localData?.updatedAt || null;

    try {
      const res = await axios.get(
        `http://localhost:3000/api/scan/tree/sync/${sessionId}`,
        {
          params: { since: lastSync },
        },
      );

      let finalTree;
      const hasDeltas = res.data.deltas && res.data.deltas.length > 0;
      const hasDeletions =
        res.data.deletedIds && res.data.deletedIds.length > 0;

      if (res.data.fullRefresh || !localData) {
        finalTree = res.data.tree;
      } else if (res.data.hasUpdates || hasDeltas || hasDeletions) {
        finalTree = mergeDeltas(
          localData.tree,
          res.data.deltas || [],
          res.data.deletedIds || [],
        );
      } else {
        finalTree = localData.tree;
      }

      setTree(finalTree);
      localStorage.setItem(
        localKey,
        JSON.stringify({
          tree: finalTree,
          updatedAt: res.data.serverTime || new Date().toISOString(),
        }),
      );
    } catch (err) {
      console.error("Sync failed, falling back to local if available", err);
      if (localData) setTree(localData.tree);
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    // Jab bhi sessionId badle (user click kare), sync trigger karo
    syncSessionTree();

    // Background Poller se aane wale updates ko listen karo
    const handleBackgroundUpdate = (event) => {
      setTree(event.detail);
    };

    window.addEventListener(
      `tree_updated_${sessionId}`,
      handleBackgroundUpdate,
    );
    return () =>
      window.removeEventListener(
        `tree_updated_${sessionId}`,
        handleBackgroundUpdate,
      );
  }, [sessionId, syncSessionTree]);

  return { tree, refetch: syncSessionTree };
};
