const test = require("node:test");
const assert = require("node:assert");
const app = require("./server");

test("health returns ok", async () => {
  const server = app.listen(0);
  const res = await fetch(`http://localhost:${server.address().port}/health`);
  assert.strictEqual(await res.text(), "ok");
  server.close();
});