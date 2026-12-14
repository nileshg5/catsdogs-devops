const express = require("express");
const client = require("prom-client");
const { MongoClient } = require("mongodb");

const VERSION = "v1";
const app = express();
const memory = { cats: 0, dogs: 0 };
let votes;

client.collectDefaultMetrics();
const requests = new client.Counter({ name: "http_requests_total", help: "Total requests", labelNames: ["status"] });

app.use(express.urlencoded({ extended: false }));
app.use((req, res, next) => {
  res.on("finish", () => requests.inc({ status: res.statusCode }));
  next();
});

async function count() {
  if (!votes) return memory;
  const result = { cats: 0, dogs: 0 };
  for (const doc of await votes.find().toArray()) result[doc._id] = doc.total;
  return result;
}

app.get("/", async (req, res) => {
  const total = await count();
  res.send(`<h1>${process.env.APP_TITLE || "Cats vs Dogs"} ${VERSION}</h1>
  <form method="post" action="/vote">
  <button name="pet" value="cats">Cats ${total.cats}</button>
  <button name="pet" value="dogs">Dogs ${total.dogs}</button>
  </form><p>Vote for your favourite</p>`);
});

app.post("/vote", async (req, res) => {
  const { pet } = req.body;
  if (!Object.hasOwn(memory, pet)) return res.sendStatus(400);
  if (votes) await votes.updateOne({ _id: pet }, { $inc: { total: 1 } }, { upsert: true });
  else memory[pet]++;
  res.redirect("/");
});

app.get("/health", (req, res) => res.send("ok"));

app.get("/metrics", async (req, res) => {
  res.type(client.register.contentType).send(await client.register.metrics());
});

app.get("/stress", (req, res) => {
  const end = Date.now() + 200;
  while (Date.now() < end);
  res.send("done");
});

async function start() {
  if (process.env.MONGO_URL) {
    const mongo = await MongoClient.connect(process.env.MONGO_URL);
    votes = mongo.db().collection("votes");
  }
  app.listen(3000, () => console.log("listening on 3000"));
}

if (require.main === module) start();
module.exports = app;
