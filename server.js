const http = require("http");
const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, "data");
const DATA_FILE = path.join(DATA_DIR, "db.json");

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml"
};

function createId(prefix) {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
}

function seedData() {
  return {
    books: [
      {
        id: "book_li",
        surname: "李",
        branch: "陇西堂",
        description: "示例族谱，可直接编辑。竖向树从最高辈分向下展开，配偶与成员并列显示。",
        generations: [
          { id: "gen_li_yuan", name: "元字辈", order: 1 },
          { id: "gen_li_cheng", name: "承字辈", order: 2 },
          { id: "gen_li_ming", name: "明字辈", order: 3 }
        ],
        members: [
          {
            id: "li_1",
            name: "李元敬",
            generationId: "gen_li_yuan",
            gender: "男",
            birthDate: "1898-03-12",
            parentId: "",
            spouseIds: ["li_1_spouse"],
            sortOrder: 1,
            photos: [],
            bio: "迁居本支始祖，重视家学与耕读。"
          },
          {
            id: "li_1_spouse",
            name: "周婉清",
            generationId: "",
            gender: "女",
            birthDate: "1902-09-24",
            parentId: "",
            spouseIds: ["li_1"],
            sortOrder: 2,
            photos: [],
            bio: "配偶信息示例。"
          },
          {
            id: "li_2",
            name: "李承德",
            generationId: "gen_li_cheng",
            gender: "男",
            birthDate: "1926-10-08",
            parentId: "li_1",
            spouseIds: ["li_2_spouse"],
            sortOrder: 1,
            photos: [],
            bio: "承家训，修田产，整理旧谱手稿。"
          },
          {
            id: "li_2_spouse",
            name: "陈月兰",
            generationId: "",
            gender: "女",
            birthDate: "1930-05-03",
            parentId: "",
            spouseIds: ["li_2"],
            sortOrder: 2,
            photos: [],
            bio: "配偶信息示例。"
          },
          {
            id: "li_3",
            name: "李承芳",
            generationId: "gen_li_cheng",
            gender: "女",
            birthDate: "1931-07-19",
            parentId: "li_1",
            spouseIds: [],
            sortOrder: 2,
            photos: [],
            bio: "擅刺绣，保存多封家书。"
          },
          {
            id: "li_4",
            name: "李明修",
            generationId: "gen_li_ming",
            gender: "男",
            birthDate: "1958-02-28",
            parentId: "li_2",
            spouseIds: [],
            sortOrder: 1,
            photos: [],
            bio: "参与续修族谱，补录外迁支系。"
          }
        ]
      }
    ]
  };
}

async function ensureDataFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(DATA_FILE);
  } catch {
    await fs.writeFile(DATA_FILE, JSON.stringify(seedData(), null, 2), "utf8");
  }
}

async function readState() {
  await ensureDataFile();
  const raw = await fs.readFile(DATA_FILE, "utf8");
  return JSON.parse(raw);
}

async function writeState(state) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(state, null, 2), "utf8");
}

function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function sendError(res, status, message) {
  sendJson(res, status, { error: message });
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function normalizeBook(input, existing = {}) {
  return {
    id: existing.id || input.id || createId("book"),
    surname: String(input.surname || "").trim(),
    branch: String(input.branch || "").trim(),
    description: String(input.description || "").trim(),
    generations: Array.isArray(input.generations) ? input.generations : existing.generations || [],
    members: Array.isArray(input.members) ? input.members : existing.members || []
  };
}

async function handleApi(req, res, url) {
  const state = await readState();
  const parts = url.pathname.split("/").filter(Boolean);

  if (req.method === "GET" && url.pathname === "/api/state") {
    sendJson(res, 200, state);
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/books") {
    const body = await readBody(req);
    const book = normalizeBook({
      ...body,
      generations: [],
      members: []
    });
    if (!book.surname) {
      sendError(res, 400, "姓氏不能为空");
      return;
    }
    state.books.push(book);
    await writeState(state);
    sendJson(res, 201, book);
    return;
  }

  if (parts[0] === "api" && parts[1] === "books" && parts[2]) {
    const bookIndex = state.books.findIndex((book) => book.id === parts[2]);
    if (bookIndex === -1) {
      sendError(res, 404, "族谱不存在");
      return;
    }

    if (req.method === "PUT" && parts.length === 3) {
      const body = await readBody(req);
      const book = normalizeBook(body, state.books[bookIndex]);
      if (!book.surname) {
        sendError(res, 400, "姓氏不能为空");
        return;
      }
      state.books[bookIndex] = book;
      await writeState(state);
      sendJson(res, 200, book);
      return;
    }

    if (req.method === "DELETE" && parts.length === 3) {
      const [deleted] = state.books.splice(bookIndex, 1);
      await writeState(state);
      sendJson(res, 200, deleted);
      return;
    }
  }

  sendError(res, 404, "接口不存在");
}

async function serveStatic(req, res, url) {
  const requestedPath = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
  const filePath = path.normalize(path.join(ROOT_DIR, requestedPath));
  const relativePath = path.relative(ROOT_DIR, filePath);

  if (relativePath.startsWith("..") || path.isAbsolute(relativePath)) {
    sendError(res, 403, "禁止访问");
    return;
  }

  try {
    const content = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": mimeTypes[ext] || "application/octet-stream" });
    res.end(content);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
      return;
    }
    await serveStatic(req, res, url);
  } catch (error) {
    sendError(res, 500, error.message || "服务器错误");
  }
});

server.listen(PORT, () => {
  console.log(`Zupu manager running at http://localhost:${PORT}`);
});
