export const mergeDeltas = (oldTree, deltas, deletedIds = []) => {
  let newTree = JSON.parse(JSON.stringify(oldTree));

  // Handle Deletions First (Udaana pehle hai) ---
  if (deletedIds.length > 0) {
    const removeNodes = (nodes) => {
      return nodes.filter((node) => {
        if (deletedIds.includes(node.id)) return false; // Delete it
        if (node.children) {
          node.children = removeNodes(node.children); // Recurse
        }
        return true;
      });
    };
    newTree = removeNodes(newTree);
  }

  // --- STEP 2: Handle Updates/Adds (Deltas) ---
  deltas.forEach((delta) => {
    const findAndApply = (nodes) => {
      for (let i = 0; i < nodes.length; i++) {
        // CASE: Node mil gaya (Update)
        if (nodes[i].id === delta.id) {
          nodes[i] = {
            ...nodes[i],
            ...delta,
            children: nodes[i].children || [],
          };
          return true;
        }

        // CASE: Parent mil gaya (Naya bacha add ho raha hai)
        if (nodes[i].id === delta.parentId) {
          if (!nodes[i].children) nodes[i].children = [];
          const exists = nodes[i].children.find((c) => c.id === delta.id);
          if (!exists) {
            nodes[i].children.push({ ...delta, children: [] });
          } else {
            // Agar pehle se hai toh update kar do
            const idx = nodes[i].children.findIndex((c) => c.id === delta.id);
            nodes[i].children[idx] = { ...nodes[i].children[idx], ...delta };
          }
          return true;
        }

        if (nodes[i].children && nodes[i].children.length > 0) {
          if (findAndApply(nodes[i].children)) return true;
        }
      }
      return false;
    };
    if (!delta.parentId) {
      const rootIndex = newTree.findIndex((n) => n.id === delta.id);
      if (rootIndex === -1) {
        newTree.push({ ...delta, children: [] });
      } else {
        newTree[rootIndex] = { ...newTree[rootIndex], ...delta };
      }
    } else {
      findAndApply(newTree);
    }
  });

  return newTree;
};
