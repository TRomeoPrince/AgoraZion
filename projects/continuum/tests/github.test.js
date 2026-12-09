import test from "node:test";
import assert from "node:assert/strict";
import { fetchPublicRepository } from "../src/github.js";

const metadata = {
  full_name: "example/project", name: "project", description: "Public test",
  private: false, default_branch: "main", language: "JavaScript",
  stargazers_count: 3, open_issues_count: 1
};

function response(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

test("connects a public repo and converts API responses to safe local data", async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  const requested = [];
  globalThis.fetch = async (url, options) => {
    requested.push({ url, options });
    if (url.endsWith("/commits?per_page=100")) return response([{ sha: "a".repeat(40), commit: { message: "feat: work", author: { date: "2026-01-01" } } }]);
    if (url.includes("/git/trees/")) return response({ truncated: false, tree: [{ type: "blob", path: "README.md", size: 100 }] });
    if (url.endsWith("/languages")) return response({ JavaScript: 100 });
    return response(metadata);
  };
  const { project, incomplete } = await fetchPublicRepository("example/project");
  assert.equal(incomplete.length, 0);
  assert.equal(project.id, "example/project");
  assert.equal(project.commits[0].message, "feat: work");
  assert.equal(project.files[0].path, "README.md");
  assert.equal(project.languages.JavaScript, 100);
  assert.ok(requested.every(({ options }) => !("Authorization" in options.headers)));
});

test("warns on partial API failures without inventing missing data", async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async url => {
    if (url.endsWith("/languages")) return response({ message: "limit" }, 403);
    if (url.endsWith("/commits?per_page=100")) return response([]);
    if (url.includes("/git/trees/")) return response({ truncated: true, tree: [] });
    return response(metadata);
  };
  const result = await fetchPublicRepository("example/project");
  assert.deepEqual(result.incomplete, ["languages"]);
  assert.equal(result.project.treeTruncated, true);
  assert.equal(result.project.commits.length, 0);
});

test("rejects absent or inaccessible public repositories", async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async () => response({ message: "not found" }, 404);
  await assert.rejects(fetchPublicRepository("example/not-found"), /not found/i);
});
