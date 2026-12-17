#!/usr/bin/env node
/**
 * writing-channel · mcp/server.mjs
 * Zero-dependency MCP Server + Antigravity MCP App ("写作频道 Studio" side-pane UI).
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = path.resolve(__dirname, "..");
const SKILL_ROOT = path.join(PLUGIN_ROOT, "skills", "human-writing");
const PROJECTS_ROOT = process.env.WRITING_PROJECTS_ROOT || "E:\\VibeCoding\\Antigravity\\writing-projects";
const APP_URI = "ui://writing-channel/studio.html";
const STATE_FILE = path.join(PLUGIN_ROOT, "studio-state.json");
const PUBLISHED_DIR_NAME = "已发布";
const UNPUBLISHED_DIR_NAME = "未发布";
const RESERVED_DIRS = new Set(["published", "unpublished", PUBLISHED_DIR_NAME, UNPUBLISHED_DIR_NAME]);

const WRITING_STYLES = [
  {
    id: "forum-prose",
    category: "非虚构 · 深度长帖",
    titleZh: "知乎 / 论坛深度长答",
    titleEn: "Forum & Zhihu Long-Form",
    tagline: "像一个见过事、查过材料的人在论坛认真回帖，细节推进，不穿论坛服装。",
    refs: ["forum-prose.md", "reality.md", "revision.md"],
    defaultLength: "2500",
    realityMode: "reality",
    accent: "#38bdf8",
    bestFor: ["知乎回答", "V2EX/论坛长帖", "观点拆解", "行业观察"],
  },
  {
    id: "wechat-essay",
    category: "非虚构 · 公众号",
    titleZh: "公众号非虚构深稿",
    titleEn: "WeChat Editorial Essay",
    tagline: "先过五件具体材料关，从动作、账目和代价切入，结尾事毕即止不强行升华。",
    refs: ["forum-prose.md", "reality.md", "revision.md"],
    defaultLength: "3000",
    realityMode: "reality",
    accent: "#10b981",
    bestFor: ["公众号长文", "深度特写", "商业复盘", "现象剖析"],
  },
  {
    id: "reality-story",
    category: "非虚构 · 人物/历史",
    titleZh: "人物故事与历史叙事",
    titleEn: "Biography & History Narrative",
    tagline: "真人、时间、数字与原话全部核准；不补写没来源的心理、天气与房间摆设。",
    refs: ["reality.md", "forum-prose.md", "revision.md"],
    defaultLength: "3500",
    realityMode: "reality",
    accent: "#f59e0b",
    bestFor: ["人物传记", "历史事件", "商业史", "公司沉浮"],
  },
  {
    id: "tech-review",
    category: "非虚构 · 评测/教程",
    titleZh: "产品评测与实战教程",
    titleEn: "Hands-On Review & Tutorial",
    tagline: "把流程改顺了、快了多少、省了几个人——用实测步骤和具体代价说话，去掉营销腔。",
    refs: ["reality.md", "formats.md", "revision.md"],
    defaultLength: "2000",
    realityMode: "reality",
    accent: "#6366f1",
    bestFor: ["AI/软件评测", "工作流教程", "踩坑记录", "工具对比"],
  },
  {
    id: "personal-memoir",
    category: "非虚构 · 个人叙事",
    titleZh: "个人亲历与随笔",
    titleEn: "Personal Narrative",
    tagline: "材料缺口先追问最多三个具体瞬间，不替作者编造经历、情绪或对白。",
    refs: ["formats.md", "reality.md", "revision.md"],
    defaultLength: "1500",
    realityMode: "reality",
    accent: "#ec4899",
    bestFor: ["个人复盘", "职场经历", "城市生活", "书评影评"],
  },
  {
    id: "fiction-story",
    category: "虚构 · 小说/故事",
    titleZh: "虚构小说与第一人称故事",
    titleEn: "Fiction & First-Person Story",
    tagline: "每段要有动作、选择、关系变化或后果，人物、时间与因果严丝合缝。",
    refs: ["fiction.md", "forum-prose.md", "revision.md"],
    defaultLength: "3000",
    realityMode: "fiction",
    accent: "#8b5cf6",
    bestFor: ["短篇小说", "帖子体故事", "悬疑叙事", "都市情感"],
  },
  {
    id: "spoken-script",
    category: "口播 · 演讲/视频",
    titleZh: "口播文案与演讲稿",
    titleEn: "Spoken Script & Keynote",
    tagline: "短句打底、自然停顿、去掉演说腔和口号结尾，读起来像真人在现场开口。",
    refs: ["formats.md", "forum-prose.md", "revision.md"],
    defaultLength: "1200",
    realityMode: "mixed",
    accent: "#14b8a6",
    bestFor: ["视频口播", "播客逐字稿", "公开演讲", "产品发布发言"],
  },
  {
    id: "de-ai-rewrite",
    category: "精修 · 去 AI 味",
    titleZh: "成稿去 AI 味与硬禁令精修",
    titleEn: "Anti-AI-ese Rewrite & Polish",
    tagline: "逐条清除翻案腔、三项排比、破折号、提示性冒号、名词化、黑话与路标词。",
    refs: ["revision.md", "forum-prose.md"],
    defaultLength: "keep",
    realityMode: "reality",
    accent: "#ef4444",
    bestFor: ["初稿改写", "去模型腔", "刊前质检", "语句精简"],
  },
];

function loadAppHtml() {
  const htmlPath = process.env.WRITING_STUDIO_HTML || path.join(PLUGIN_ROOT, "studio", "studio-app.html");
  return fs.readFileSync(htmlPath, "utf-8");
}

function readStudioState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      return JSON.parse(fs.readFileSync(STATE_FILE, "utf-8"));
    }
  } catch {}
  return { favorites: [], genre: "forum-prose", length: "2500" };
}

function writeStudioState(patch) {
  const prev = readStudioState();
  const next = {
    favorites: Array.isArray(patch.favorites) ? patch.favorites : prev.favorites || [],
    genre: patch.genre || prev.genre || "forum-prose",
    length: patch.length || prev.length || "2500",
  };
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(next, null, 2), "utf-8");
  return next;
}

function countHanChars(text) {
  const m = String(text || "").match(/[\u4e00-\u9fff]/g);
  return m ? m.length : 0;
}

function findPrimaryArticle(dir) {
  const candidates = ["article.md", "draft.md", "index.md", "article.txt", "draft.txt"];
  for (const name of candidates) {
    const p = path.join(dir, name);
    if (fs.existsSync(p) && fs.statSync(p).isFile()) return p;
  }
  try {
    const files = fs.readdirSync(dir).filter((f) => (f.endsWith(".md") || f.endsWith(".txt")) && f !== "publish-info.md" && f !== "notes.md");
    if (files.length) return path.join(dir, files[0]);
  } catch {}
  return null;
}

function scanWritingFolder(parentDir, status, locationLabel, skipReserved = false) {
  const projects = [];
  if (!fs.existsSync(parentDir)) return projects;
  const entries = fs.readdirSync(parentDir, { withFileTypes: true });
  for (const ent of entries) {
    if (!ent.isDirectory()) continue;
    if (ent.name.startsWith(".")) continue;
    if (skipReserved && RESERVED_DIRS.has(ent.name)) continue;

    const dir = path.join(parentDir, ent.name);
    const articlePath = findPrimaryArticle(dir);
    const publishInfoPath = path.join(dir, "publish-info.md");
    const metricsPath = path.join(dir, "metrics-7d.json");
    const hasMetrics7d = fs.existsSync(metricsPath);
    let metrics7d = null;
    if (hasMetrics7d) {
      try {
        metrics7d = JSON.parse(fs.readFileSync(metricsPath, "utf-8"));
      } catch {}
    }

    let hanChars = 0;
    if (articlePath) {
      try {
        hanChars = countHanChars(fs.readFileSync(articlePath, "utf-8"));
      } catch {}
    }

    const hasGzhHtml = (() => {
      try {
        return fs.readdirSync(dir).some((f) => f.includes("_排版_") && f.endsWith(".html"));
      } catch {
        return false;
      }
    })();

    const stat = fs.statSync(articlePath || dir);
    projects.push({
      name: ent.name,
      dir,
      status,
      location: locationLabel,
      articlePath,
      hanChars,
      hasArticle: Boolean(articlePath),
      hasGzhHtml,
      hasPublishInfo: fs.existsSync(publishInfoPath),
      hasMetrics7d: Boolean(metrics7d),
      metrics7d,
      updatedAt: stat.mtime.toISOString(),
    });
  }
  return projects;
}

function scanWritingProjects() {
  const publishedDir = path.join(PROJECTS_ROOT, PUBLISHED_DIR_NAME);
  const unpublishedDir = path.join(PROJECTS_ROOT, UNPUBLISHED_DIR_NAME);
  fs.mkdirSync(publishedDir, { recursive: true });
  fs.mkdirSync(unpublishedDir, { recursive: true });

  const projects = [
    ...scanWritingFolder(publishedDir, "published", PUBLISHED_DIR_NAME, false),
    ...scanWritingFolder(unpublishedDir, "unpublished", UNPUBLISHED_DIR_NAME, false),
    ...scanWritingFolder(PROJECTS_ROOT, "unpublished", "root", true),
  ];
  projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return { projectsRoot: PROJECTS_ROOT, publishedDir, unpublishedDir, projects };
}

function moveWritingProjectStatus(srcDirRaw, targetStatus) {
  if (targetStatus !== "published" && targetStatus !== "unpublished") {
    return { ok: false, error: `Invalid status: ${targetStatus}` };
  }
  const srcDir = path.resolve(String(srcDirRaw || ""));
  const allowedParents = [
    path.resolve(PROJECTS_ROOT),
    path.resolve(PROJECTS_ROOT, PUBLISHED_DIR_NAME),
    path.resolve(PROJECTS_ROOT, UNPUBLISHED_DIR_NAME),
  ];
  const srcParent = path.dirname(srcDir);
  if (!allowedParents.includes(srcParent) || RESERVED_DIRS.has(path.basename(srcDir))) {
    return { ok: false, error: `Invalid project directory: ${srcDir}` };
  }
  if (!fs.existsSync(srcDir) || !fs.statSync(srcDir).isDirectory()) {
    return { ok: false, error: `Project directory not found: ${srcDir}` };
  }
  const targetFolderName = targetStatus === "published" ? PUBLISHED_DIR_NAME : UNPUBLISHED_DIR_NAME;
  const targetParent = path.resolve(PROJECTS_ROOT, targetFolderName);
  fs.mkdirSync(targetParent, { recursive: true });
  const targetDir = path.join(targetParent, path.basename(srcDir));
  if (srcDir === targetDir) {
    return { ok: true, dir: targetDir, status: targetStatus };
  }
  if (fs.existsSync(targetDir)) {
    return { ok: false, error: `目标文件夹已存在同名项目: ${targetDir}` };
  }
  fs.renameSync(srcDir, targetDir);
  return { ok: true, dir: targetDir, status: targetStatus };
}

function saveWritingMetrics7d(srcDirRaw, metrics) {
  const srcDir = path.resolve(String(srcDirRaw || ""));
  const allowedParents = [
    path.resolve(PROJECTS_ROOT),
    path.resolve(PROJECTS_ROOT, PUBLISHED_DIR_NAME),
    path.resolve(PROJECTS_ROOT, UNPUBLISHED_DIR_NAME),
  ];
  const srcParent = path.dirname(srcDir);
  if (!allowedParents.includes(srcParent) || RESERVED_DIRS.has(path.basename(srcDir))) {
    return { ok: false, error: `Invalid project directory: ${srcDir}` };
  }
  if (!fs.existsSync(srcDir) || !fs.statSync(srcDir).isDirectory()) {
    return { ok: false, error: `Project directory not found: ${srcDir}` };
  }
  const targetFile = path.join(srcDir, "metrics-7d.json");
  const payload = {
    ...(metrics && typeof metrics === "object" ? metrics : {}),
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(targetFile, JSON.stringify(payload, null, 2), "utf-8");
  return { ok: true, path: targetFile, metrics: payload };
}

function execProseCheck(targetPath) {
  const script = path.join(SKILL_ROOT, "scripts", "check_prose.py");
  const pythonExe = process.env.PYTHON_EXE || "python";
  return new Promise((resolve) => {
    execFile(
      pythonExe,
      [script, targetPath],
      {
        cwd: SKILL_ROOT,
        timeout: 20000,
        maxBuffer: 1024 * 1024,
        env: { ...process.env, PYTHONIOENCODING: "utf-8" },
      },
      (err, stdout, stderr) => {
        const rawOut = (stdout || "").trim();
        const rawErr = (stderr || "").trim();
        const exitCode = err && typeof err.code === "number" ? err.code : 0;
        resolve({
          ok: !err,
          passed: !err && !rawOut.includes("需要修改"),
          exitCode,
          stdout: rawOut,
          stderr: rawErr,
        });
      }
    );
  });
}

const TOOLS = [
  {
    name: "open_writing_studio",
    title: "Open Writing Channel Studio",
    description: "Open 写作频道 Studio to pick a human-writing genre, manage unpublished/published writing projects, run check_prose.py QA, and track 7-day metrics for Darwin evolution.",
    inputSchema: {
      type: "object",
      properties: {
        genre: { type: "string", description: "Optional genre ID (forum-prose, wechat-essay, fiction-story, etc.)" },
      },
    },
    _meta: {
      ui: {
        resourceUri: APP_URI,
        visibility: ["model", "app"],
      },
      "com.google.antigravity/ui": {
        entrypoints: [
          { type: "aux_pane", title: "写作频道 Studio" },
          { type: "global", title: "写作频道" },
        ],
      },
    },
  },
  {
    name: "list_writing_styles",
    title: "List Writing Genres & Styles",
    description: "List available human-writing genres and their corresponding reference guides.",
    inputSchema: { type: "object", properties: {} },
    _meta: { ui: { visibility: ["model", "app"] } },
  },
  {
    name: "get_writing_ref",
    title: "Read Human-Writing Reference",
    description: "Read SKILL.md or a reference file (forum-prose.md, reality.md, fiction.md, formats.md, revision.md).",
    inputSchema: {
      type: "object",
      properties: {
        refName: { type: "string", description: "Filename e.g. SKILL.md, forum-prose.md, revision.md" },
      },
      required: ["refName"],
    },
    _meta: { ui: { visibility: ["model", "app"] } },
  },
  {
    name: "list_writing_projects",
    title: "List Writing Projects",
    description: "Scan E:\\VibeCoding\\Antigravity\\writing-projects for 未发布 and 已发布 writing projects and their 7-day metrics.",
    inputSchema: { type: "object", properties: {} },
    _meta: { ui: { visibility: ["app", "model"] } },
  },
  {
    name: "set_writing_project_status",
    title: "Set Writing Project Publish Status",
    description: "Move a writing project folder between 未发布 and 已发布.",
    inputSchema: {
      type: "object",
      properties: {
        dir: { type: "string" },
        status: { type: "string", enum: ["published", "unpublished"] },
      },
      required: ["dir", "status"],
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  {
    name: "save_writing_metrics_7d",
    title: "Save 7-Day Writing Metrics",
    description: "Save 7-day post-publish article metrics to <project>/metrics-7d.json for Darwin evolution.",
    inputSchema: {
      type: "object",
      properties: {
        dir: { type: "string" },
        metrics: { type: "object" },
      },
      required: ["dir", "metrics"],
    },
    _meta: { ui: { visibility: ["app", "model"] } },
  },
  {
    name: "run_prose_check",
    title: "Run Human-Writing Prose Check",
    description: "Run check_prose.py on a Chinese article/draft file to detect AI-ese, 翻案腔, dashes, jargon, and structural issues.",
    inputSchema: {
      type: "object",
      properties: {
        target: { type: "string", description: "Absolute path to .md or .txt file" },
      },
      required: ["target"],
    },
    _meta: { ui: { visibility: ["app", "model"] } },
  },
  {
    name: "get_studio_state",
    title: "Get Writing Studio State",
    description: "Load saved Writing Studio preferences and favorite genres.",
    inputSchema: { type: "object", properties: {} },
    _meta: { ui: { visibility: ["app"] } },
  },
  {
    name: "save_studio_state",
    title: "Save Writing Studio State",
    description: "Persist Writing Studio preferences and favorite genres.",
    inputSchema: {
      type: "object",
      properties: {
        favorites: { type: "array", items: { type: "string" } },
        genre: { type: "string" },
        length: { type: "string" },
      },
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  {
    name: "start_writing_task",
    title: "Start Writing Conversation",
    description: "Create a new Antigravity conversation with the writing prompt when launched from the global sidebar.",
    inputSchema: {
      type: "object",
      properties: {
        prompt: { type: "string" },
        title: { type: "string" },
      },
      required: ["prompt"],
    },
    _meta: { ui: { visibility: ["app"] } },
  },
];

async function handleRequest(msg) {
  const { id, method, params = {} } = msg;

  if (method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {}, resources: {} },
        serverInfo: { name: "writing-channel-studio", version: "1.0.0" },
      },
    };
  }

  if (method === "ping") return { jsonrpc: "2.0", id, result: {} };

  if (method === "resources/list") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        resources: [
          {
            uri: APP_URI,
            name: "写作频道 Studio",
            description: "活人感中文写作与改稿工作台（基于 human-writing）。",
            mimeType: "text/html;profile=mcp-app",
            _meta: { ui: { prefersBorder: false } },
          },
        ],
      },
    };
  }

  if (method === "resources/read") {
    if (params.uri !== APP_URI) {
      return { jsonrpc: "2.0", id, error: { code: -32602, message: `Unknown resource URI: ${params.uri}` } };
    }
    return {
      jsonrpc: "2.0",
      id,
      result: {
        contents: [
          {
            uri: APP_URI,
            mimeType: "text/html;profile=mcp-app",
            text: loadAppHtml(),
            _meta: { ui: { prefersBorder: false } },
          },
        ],
      },
    };
  }

  if (method === "tools/list") {
    return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
  }

  if (method === "tools/call") {
    const toolName = params.name;
    const args = params.arguments || {};

    if (toolName === "open_writing_studio" || toolName === "list_writing_styles") {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: `Loaded ${WRITING_STYLES.length} human-writing genres.` }],
          structuredContent: {
            pluginRoot: PLUGIN_ROOT,
            skillRoot: SKILL_ROOT,
            projectsRoot: PROJECTS_ROOT,
            initialGenre: args.genre || "forum-prose",
            styles: WRITING_STYLES,
          },
        },
      };
    }

    if (toolName === "get_writing_ref") {
      const refName = path.basename(String(args.refName || "SKILL.md"));
      const filePath = refName === "SKILL.md" ? path.join(SKILL_ROOT, "SKILL.md") : path.join(SKILL_ROOT, "references", refName);
      if (!fs.existsSync(filePath)) {
        return {
          jsonrpc: "2.0",
          id,
          result: { isError: true, content: [{ type: "text", text: `Reference not found: ${refName}` }] },
        };
      }
      const content = fs.readFileSync(filePath, "utf-8");
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: content }],
          structuredContent: { refName, filePath, content },
        },
      };
    }

    if (toolName === "list_writing_projects") {
      const data = scanWritingProjects();
      const pubCount = data.projects.filter((p) => p.status === "published").length;
      const unpubCount = data.projects.length - pubCount;
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: `Found ${data.projects.length} writing project(s) (published: ${pubCount}, unpublished: ${unpubCount}).` }],
          structuredContent: data,
        },
      };
    }

    if (toolName === "set_writing_project_status") {
      const res = moveWritingProjectStatus(args.dir, args.status);
      if (!res.ok) {
        return { jsonrpc: "2.0", id, result: { isError: true, content: [{ type: "text", text: res.error }], structuredContent: res } };
      }
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: `Moved to ${res.status}: ${res.dir}` }], structuredContent: res } };
    }

    if (toolName === "save_writing_metrics_7d") {
      const res = saveWritingMetrics7d(args.dir, args.metrics);
      if (!res.ok) {
        return { jsonrpc: "2.0", id, result: { isError: true, content: [{ type: "text", text: res.error }], structuredContent: res } };
      }
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: `Saved 7-day metrics: ${res.path}` }], structuredContent: res } };
    }

    if (toolName === "run_prose_check") {
      const target = String(args.target || "").trim();
      if (!target || !fs.existsSync(target)) {
        return { jsonrpc: "2.0", id, result: { isError: true, content: [{ type: "text", text: `File not found: ${target}` }] } };
      }
      const res = await execProseCheck(target);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: res.stdout || res.stderr || "check_prose.py completed" }],
          structuredContent: { target, ...res },
        },
      };
    }

    if (toolName === "get_studio_state") {
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: "Loaded state." }], structuredContent: readStudioState() } };
    }

    if (toolName === "save_studio_state") {
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: "Saved state." }], structuredContent: writeStudioState(args) } };
    }

    if (toolName === "start_writing_task") {
      const promptText = String(args.prompt || "").trim();
      const convTitle = String(args.title || "写作频道创作").trim();
      const addr = process.env.ANTIGRAVITY_LS_ADDRESS;
      const token = process.env.ANTIGRAVITY_CSRF_TOKEN;
      if (!addr || !token) {
        return {
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: "ConversationService env not available." }], structuredContent: { ok: false, reason: "no_ls_env" } },
        };
      }
      try {
        const resp = await fetch(`http://${addr}/product.v1.ConversationService/CreateConversation`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Connect-Protocol-Version": "1", "x-antigravity-csrf-token": token },
          body: JSON.stringify({ title: convTitle, tags: ["writing-channel"], prompt: [{ text: promptText }] }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: `HTTP ${resp.status}` }], structuredContent: { ok: false, reason: `http_${resp.status}` } } };
        }
        return {
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: `Started writing conversation: ${data?.conversation?.id || ""}` }], structuredContent: { ok: true, conversationId: data?.conversation?.id || "" } },
        };
      } catch (err) {
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: err.message }], structuredContent: { ok: false, reason: err.message } } };
      }
    }

    return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${toolName}` } };
  }

  if (id === undefined || id === null) return null;
  return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });
rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const msg = JSON.parse(trimmed);
    const resp = await handleRequest(msg);
    if (resp) process.stdout.write(JSON.stringify(resp) + "\n");
  } catch (err) {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: err.message } }) + "\n");
  }
});
