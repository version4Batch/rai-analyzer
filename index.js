const { OpenAIClient, AzureKeyCredential } = require("@azure/openai");
const Busboy = require("busboy");

module.exports = async function (context, req) {
  context.res = {
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    }
  };

  if (req.method === "OPTIONS") { context.res.status = 200; context.res.body = ""; return; }
  if (req.method !== "POST")    { context.res.status = 405; context.res.body = JSON.stringify({ error: "Method not allowed" }); return; }

  // ── Parse uploaded files ────────────────────────────────────────
  let fileTexts = [];
  try {
    fileTexts = await parseFiles(req);
  } catch (e) {
    context.res.status = 400;
    context.res.body = JSON.stringify({ error: "Could not parse uploaded files: " + e.message });
    return;
  }
  if (!fileTexts.length) {
    context.res.status = 400;
    context.res.body = JSON.stringify({ error: "No files received." });
    return;
  }

  // ── Azure OpenAI credentials (set in Azure App Settings) ────────
  const endpoint   = process.env.AZURE_OPENAI_ENDPOINT;
  const apiKey     = process.env.AZURE_OPENAI_KEY;
  const deployment = process.env.AZURE_OPENAI_DEPLOYMENT || "gpt-4o";

  if (!endpoint || !apiKey) {
    context.res.status = 500;
    context.res.body = JSON.stringify({
      error: "Azure OpenAI not configured. Set AZURE_OPENAI_ENDPOINT and AZURE_OPENAI_KEY in Azure App Settings."
    });
    return;
  }

  // ── Build prompt ────────────────────────────────────────────────
  const combinedText = fileTexts
    .map(f => `=== FILE: ${f.name} ===\n${f.content.substring(0, 4000)}`)
    .join("\n\n");

  const systemPrompt = `You are a Microsoft Responsible AI (RAI) compliance expert.
Analyze documents for compliance with Microsoft's 6 Responsible AI principles.
Always respond ONLY with valid JSON — no markdown, no code fences, no explanatory text.`;

  const userPrompt = `Analyze the following document(s) for compliance with Microsoft's 6 Responsible AI principles:
Fairness, Reliability & Safety, Privacy & Security, Inclusiveness, Transparency, Accountability.

DOCUMENTS:
${combinedText}

Return ONLY this exact JSON (no markdown, no extra text):
{
  "documentTitle": "short title extracted or inferred from document",
  "overall": "pass|warn|fail",
  "scores": {
    "overall": 0-100,
    "fairness": 0-100,
    "transparency": 0-100,
    "privacy": 0-100,
    "reliability": 0-100,
    "accountability": 0-100
  },
  "findings": [
    {
      "title": "Short finding title",
      "description": "1-2 sentence specific description referencing this document",
      "severity": "critical|high|medium|low|pass",
      "principle": "Fairness|Reliability & Safety|Privacy & Security|Inclusiveness|Transparency|Accountability"
    }
  ],
  "recommendations": [
    "Specific actionable recommendation 1",
    "Specific actionable recommendation 2",
    "Specific actionable recommendation 3",
    "Specific actionable recommendation 4"
  ]
}`;

  // ── Call Azure OpenAI ───────────────────────────────────────────
  try {
    const client = new OpenAIClient(endpoint, new AzureKeyCredential(apiKey));
    const result = await client.getChatCompletions(
      deployment,
      [
        { role: "system", content: systemPrompt },
        { role: "user",   content: userPrompt   }
      ],
      { maxTokens: 1200, temperature: 0.2 }
    );

    const raw    = result.choices[0]?.message?.content || "{}";
    const clean  = raw.replace(/```json|```/g, "").trim();
    const parsed = JSON.parse(clean);

    context.res.status = 200;
    context.res.body   = JSON.stringify(parsed);
  } catch (e) {
    context.res.status = 500;
    context.res.body   = JSON.stringify({ error: "AI analysis failed: " + e.message });
  }
};

// ── Multipart file parser ─────────────────────────────────────────
function parseFiles(req) {
  return new Promise((resolve, reject) => {
    const results     = [];
    const contentType = req.headers["content-type"] || "";

    if (!contentType.includes("multipart/form-data")) {
      return reject(new Error("Expected multipart/form-data"));
    }

    const bb = Busboy({ headers: req.headers });

    bb.on("file", (_name, stream, info) => {
      const chunks = [];
      stream.on("data", d => chunks.push(d));
      stream.on("end",  () => {
        const buf = Buffer.concat(chunks);
        results.push({
          name:    info.filename,
          content: buf.toString("utf8", 0, Math.min(buf.length, 100000))
        });
      });
    });

    bb.on("finish", () => resolve(results));
    bb.on("error",  reject);

    const body = req.rawBody || req.body;
    if (Buffer.isBuffer(body))    bb.write(body);
    else if (typeof body === "string") bb.write(Buffer.from(body));
    bb.end();
  });
}
