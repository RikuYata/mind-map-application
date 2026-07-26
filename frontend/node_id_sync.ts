type ChildLike = {
  id: string | number;
};

type NodeLike = ChildLike & {
  parent?: NodeLike | null;
  topic?: string;
  children?: ChildLike[];
} & Record<string, unknown>;

function looksLikeServerNodeId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function resolveAddChildSortOrder(children: ChildLike[], child: ChildLike): number {
  const index = children.findIndex((item) => String(item.id) === String(child.id));

  if (index >= 0) {
    return index;
  }

  return children.length;
}

export async function resolveParentNodeId(
  parentNode: NodeLike | string | undefined,
  resolver: ReturnType<typeof createNodeIdResolver>,
): Promise<string | undefined> {
  if (!parentNode) {
    return undefined;
  }

  const directParentId = await resolver.resolveServerNodeId(parentNode);
  if (directParentId) {
    return directParentId;
  }

  if (typeof parentNode === "object") {
    const nodeWithParentId = parentNode as NodeLike & { id?: string | number; parent?: NodeLike | null };
    if (nodeWithParentId.parent && typeof nodeWithParentId.parent === "object") {
      return resolveParentNodeId(nodeWithParentId.parent, resolver);
    }
  }

  return undefined;
}

export function createNodeIdResolver() {
  const pendingNodeIdMap = new Map<string, Promise<string>>();
  const resolvedNodeIdMap = new Map<string, string>();
  const pendingNodeIdByObject = new WeakMap<object, Promise<string>>();
  const resolvedNodeIdByObject = new WeakMap<object, string>();

  const trackPendingNodeId = (node: NodeLike, promise: Promise<string>): void => {
    pendingNodeIdByObject.set(node as object, promise);
    const nodeId = String(node.id ?? "");
    if (nodeId) {
      pendingNodeIdMap.set(nodeId, promise);
    }
  };

  const trackResolvedNodeId = (node: NodeLike | string, serverId: string): void => {
    if (typeof node === "string") {
      resolvedNodeIdMap.set(node, serverId);
      return;
    }

    resolvedNodeIdByObject.set(node as object, serverId);
    const nodeId = String(node.id ?? "");
    if (nodeId) {
      resolvedNodeIdMap.set(nodeId, serverId);
    }
  };

  const resolveNodeIdFromMaps = (nodeId: string): string | undefined => {
    if (looksLikeServerNodeId(nodeId)) {
      return nodeId;
    }

    const pendingId = pendingNodeIdMap.get(nodeId);
    if (pendingId) {
      return pendingId;
    }

    const resolvedId = resolvedNodeIdMap.get(nodeId);
    if (resolvedId) {
      return resolvedId;
    }

    return undefined;
  };

  const resolveServerNodeId = async (node: NodeLike | string | undefined): Promise<string | undefined> => {
    if (!node) {
      return undefined;
    }

    if (typeof node === "object") {
      const pendingId = pendingNodeIdByObject.get(node as object);
      if (pendingId) {
        return pendingId;
      }

      const resolvedId = resolvedNodeIdByObject.get(node as object);
      if (resolvedId) {
        return resolvedId;
      }

      const nodeId = String(node.id ?? "");
      if (nodeId) {
        const mappedNodeId = resolveNodeIdFromMaps(nodeId);
        if (mappedNodeId) {
          return mappedNodeId;
        }
      }
    }

    const nodeId = typeof node === "string" ? node : String(node.id ?? "");
    if (!nodeId) {
      return undefined;
    }

    return resolveNodeIdFromMaps(nodeId);
  };

  const clearPendingNodeId = (node: NodeLike): void => {
    pendingNodeIdByObject.delete(node as object);
    const nodeId = String(node.id ?? "");
    if (nodeId) {
      pendingNodeIdMap.delete(nodeId);
    }
  };

  return {
    trackPendingNodeId,
    trackResolvedNodeId,
    resolveServerNodeId,
    clearPendingNodeId,
  };
}
