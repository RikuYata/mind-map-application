import { test } from "vitest";
import assert from "node:assert/strict";

import { createNodeIdResolver, resolveAddChildSortOrder, resolveParentNodeId } from "../../../frontend/node_id_sync";

test("uses the last position when the new child is not in the parent children list yet", () => {
  const children = [{ id: "existing-1" }];
  const child = { id: "new-child" };

  assert.equal(resolveAddChildSortOrder(children, child), 1);
});

test("uses the existing index when the child is already present", () => {
  const child = { id: "new-child" };
  const children = [{ id: "existing-1" }, child];

  assert.equal(resolveAddChildSortOrder(children, child), 1);
});

test("resolves a parent id from a pending parent node object", async () => {
  const resolver = createNodeIdResolver();
  const parentNode = { id: "temp-parent", parent: null };
  resolver.trackPendingNodeId(parentNode, Promise.resolve("server-parent"));

  const resolvedParentId = await resolveParentNodeId(parentNode, resolver);

  assert.equal(resolvedParentId, "server-parent");
});

test("does not reuse a local temp id when no server id was registered", async () => {
  const resolver = createNodeIdResolver();
  const parentNode = { id: "temp-parent", parent: null };

  const resolvedParentId = await resolveParentNodeId(parentNode, resolver);

  assert.equal(resolvedParentId, undefined);
});

test("uses a UUID parent id directly", async () => {
  const resolver = createNodeIdResolver();
  const serverParentId = "821ad2b0-feb4-4598-8d66-963d311aaa53";

  const resolvedParentId = await resolveParentNodeId({ id: serverParentId, parent: null }, resolver);

  assert.equal(resolvedParentId, serverParentId);
});
