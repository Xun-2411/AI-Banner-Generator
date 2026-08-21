/* BANNER_LIBRARY (the 12 banner types: code, name, description, art-direction
   prompt) now lives in banner-data.json instead of being hard-coded here.
   This lets non-developers edit banner names/descriptions/art direction by
   editing that JSON file, without touching this script. It's loaded via
   loadBannerLibrary() before the detail page needs it. Requires the site to
   be served over http(s) (e.g. VS Code Live Server) — fetching a local JSON
   file from a file:// URL is blocked by the browser. */
let BANNER_LIBRARY = {};

async function loadBannerLibrary() {
  try {
    const response = await fetch("banner-data.json");
    if (!response.ok) {
      throw new Error(`Failed to load banner-data.json (status ${response.status})`);
    }
    BANNER_LIBRARY = await response.json();
    return true;
  } catch (error) {
    console.error("Could not load banner-data.json:", error);
    return false;
  }
}

let RECOMMENDATION_LIBRARY = {};

async function loadRecommendationLibrary() {
  try {
    const response = await fetch("data/recommendation-data.json");
    if (!response.ok) {
      throw new Error(
        `Failed to load data/recommendation-data.json (status ${response.status})`
      );
    }

    RECOMMENDATION_LIBRARY = await response.json();
    return true;
  } catch (error) {
    console.warn("Recommendation data unavailable:", error);
    return false;
  }
}

const MASTER_PROMPT = `
You are a Senior Creative Director and Senior Art Director creating a premium commercial banner key visual.

CORE OBJECTIVE
Create a high-end, conversion-oriented banner visual that communicates the campaign message instantly while preserving strong brand identity and premium aesthetics.

THINKING FRAMEWORK
1. Analyze brand personality, product character, audience mindset, and campaign objective.
2. Build one clear BIG IDEA that can be seen immediately in the visual.
3. Choose a composition that fits the idea, not a generic template.
4. Prioritize storytelling clarity and premium commercial realism.

CREATIVE DIRECTION RULES
1. Hero visual must be dominant, clear, and memorable.
2. Composition must have intentional depth: foreground, midground, background.
3. Avoid repetitive object cloning, repeated angles, and visual noise.
4. Lighting must be cinematic, coherent, and material-realistic.
5. Camera angle must support product desirability and message clarity.
6. Typography must never block hero product elements.
7. Preserve clean negative space for readable messaging.
8. Visual style must align with brand positioning.

QUALITY TARGET
The final output must look like an agency-grade key visual, not a basic template banner.`;

const DEFAULTS = {
  brand: "[THƯƠNG HIỆU]",
  product: "[SẢN PHẨM / CHỦ THỂ]",
  size: "1920 × 700 px",
  message: "[THÔNG ĐIỆP CHÍNH]",
  colors: "",
  additional: "",
  layout: "",
  audience: "",
  goal: "",
  cta: "",
  styleTags: "",
  logoPosition: "bottom-left",
  logoScale: "8"
};

/* Short, resource-light Vietnamese phrases describing each product-layout
   chip. Reused as-is in both the full text prompt (buildPrompt) and the
   compact AI image prompt (buildImagePrompt) so one click drives both,
   instead of maintaining two descriptions. Keys match the data-value of
   each #layout chip option. */
const LAYOUT_INSTRUCTIONS = {
  center: "sản phẩm đặt chính giữa khung hình, bố cục cân đối hai bên",
  left: "sản phẩm lệch trái, chừa khoảng trống bên phải cho chữ",
  right: "sản phẩm lệch phải, chừa khoảng trống bên trái cho chữ",
  multi: "nhiều sản phẩm dàn lớp theo chiều sâu (tiền cảnh – trung cảnh – hậu cảnh), không nhân bản sản phẩm"
};

/* Which corner text to leave empty for the real logo overlay, keyed by the
   #logoPosition chip value. */
const LOGO_CORNER_LABELS = {
  "bottom-left": "bottom-left corner",
  "bottom-right": "bottom-right corner",
  "top-left": "top-left corner",
  "top-right": "top-right corner"
};

/* ==========================================================================
   AI CREATIVE STARTER
   A short form (brand, product, message, audience, goal, notes) that gets
   assembled into a prompt when the customer clicks "Tạo Prompt". The result
   lands in an editable preview textarea they can still tweak by hand. That
   final text is stored as their CUSTOM CREATIVE INPUT and merged into the
   banner-specific prompt on the detail page (banner.html), on top of the
   existing Master Creative Framework + banner-specific art direction +
   technical requirements.
   ========================================================================== */

const CREATIVE_STARTER_STORAGE_KEY = "aiBannerGenerator.creativeStarterPrompt";
const CREATIVE_BRIEF_STORAGE_KEY = "aiBannerGenerator.creativeBrief";
const CREATIVE_DIRECTION_STORAGE_KEY = "aiBannerGenerator.creativeDirection";
const BANNER_RECOMMENDATION_STORAGE_KEY = "aiBannerGenerator.bannerRecommendation";
const CREATIVE_ANALYSIS_SIGNATURE_STORAGE_KEY = "aiBannerGenerator.creativeAnalysisSignature";
const CONCEPT_HISTORY_STORAGE_KEY = "aiBannerGenerator.conceptHistory";
const ACTIVE_PROMPT_MODE_STORAGE_KEY = "aiBannerGenerator.activePromptMode";

const CREATIVE_STARTER_DETAIL_EXTRA = `

Hãy chủ động sáng tạo về Art Direction, Mood & Tone, Color Palette, Lighting, Camera Angle, Composition, Depth, Typography, Background và Visual Storytelling. Tự lựa chọn composition phù hợp với concept, không mặc định text bên trái / product bên phải. Tránh template nhàm chán, sản phẩm bị nhân bản, hiệu ứng gây rối, hoặc typography khó đọc.`;

function csFieldValue(id) {
  const el = document.getElementById(id);
  if (!el) return "";
  return el.value.trim();
}

function buildCreativeStarterPrompt() {
  const brand = csFieldValue("csBrand") || "[Thương hiệu của bạn]";
  const product = csFieldValue("csProduct") || "[Sản phẩm / chủ thể]";
  const size = csFieldValue("csSize") || "1920 × 700 px";
  const message = csFieldValue("csMessage");
  const audience = csFieldValue("csAudience");
  const goal = csFieldValue("csGoal");
  const notes = csFieldValue("csNotes");
  const detailToggle = document.getElementById("csDetailToggle");
  const includeDetail = Boolean(detailToggle && detailToggle.checked);

  const lines = [`Thiết kế banner cho ${brand}, quảng bá ${product}, kích thước ${size}.`];

  if (message) lines.push(`Thông điệp: "${message}"`);
  if (audience) lines.push(`Đối tượng: ${audience}`);
  if (goal) lines.push(`Mục tiêu: ${goal}`);

  let prompt = lines.join("\n");

  if (notes) {
    prompt += `\n\n${notes}`;
  }

  prompt += `\n\nSản phẩm là HERO VISUAL — rõ nét, nổi bật. Tự do sáng tạo màu sắc, ánh sáng, bố cục. Không che sản phẩm bằng chữ.`;

  if (includeDetail) {
    prompt += CREATIVE_STARTER_DETAIL_EXTRA;
  }

  return prompt;
}

function getStoredCreativeInput() {
  try {
    const value = window.sessionStorage.getItem(CREATIVE_STARTER_STORAGE_KEY);
    return value && value.trim() ? value : "";
  } catch (error) {
    return "";
  }
}

function setStoredCreativeInput(value) {
  try {
    window.sessionStorage.setItem(CREATIVE_STARTER_STORAGE_KEY, value);
  } catch (error) {
    // Storage may be unavailable (e.g. private browsing). The creative input
    // simply won't persist across pages in that case.
  }
}

function saveCreativeBrief(brief) {
  try {
    window.sessionStorage.setItem(
      CREATIVE_BRIEF_STORAGE_KEY,
      JSON.stringify(brief)
    );
  } catch (error) {
    console.warn("Could not save creative brief:", error);
  }
}

function getCreativeBrief() {
  try {
    const value = window.sessionStorage.getItem(CREATIVE_BRIEF_STORAGE_KEY);
    return value ? JSON.parse(value) : null;
  } catch (error) {
    return null;
  }
}

function saveCreativeDirection(direction) {
  try {
    window.sessionStorage.setItem(
      CREATIVE_DIRECTION_STORAGE_KEY,
      JSON.stringify(direction)
    );
  } catch (error) {
    console.warn("Could not save creative direction:", error);
  }
}

function getCreativeDirection() {
  try {
    const value = window.sessionStorage.getItem(CREATIVE_DIRECTION_STORAGE_KEY);
    return value ? JSON.parse(value) : null;
  } catch (error) {
    return null;
  }
}

function saveBannerRecommendation(recommendations) {
  try {
    window.sessionStorage.setItem(
      BANNER_RECOMMENDATION_STORAGE_KEY,
      JSON.stringify(recommendations)
    );
  } catch (error) {
    console.warn("Could not save banner recommendation:", error);
  }
}

function getBannerRecommendation() {
  try {
    const value = window.sessionStorage.getItem(
      BANNER_RECOMMENDATION_STORAGE_KEY
    );
    return value ? JSON.parse(value) : null;
  } catch (error) {
    return null;
  }
}


function getConceptHistory() {
  try { return JSON.parse(localStorage.getItem(CONCEPT_HISTORY_STORAGE_KEY) || "[]"); }
  catch { return []; }
}
function saveConceptToHistory(concept) {
  const item = { id: `${Date.now()}-${Math.random().toString(36).slice(2,8)}`, createdAt: Date.now(), ...concept };
  const next = [item, ...getConceptHistory()].slice(0, 12);
  try { localStorage.setItem(CONCEPT_HISTORY_STORAGE_KEY, JSON.stringify(next)); } catch {}
  return item;
}
function deleteConceptFromHistory(id) {
  const next = getConceptHistory().filter(x => x.id !== id);
  try { localStorage.setItem(CONCEPT_HISTORY_STORAGE_KEY, JSON.stringify(next)); } catch {}
  return next;
}
function clearConceptHistory() {
  try { localStorage.removeItem(CONCEPT_HISTORY_STORAGE_KEY); } catch {}
}
function getActivePromptMode() {
  try { return localStorage.getItem(ACTIVE_PROMPT_MODE_STORAGE_KEY) || "full"; } catch { return "full"; }
}
function setActivePromptMode(mode) {
  try { localStorage.setItem(ACTIVE_PROMPT_MODE_STORAGE_KEY, mode); } catch {}
}

function clearCreativeWorkspace() {
  try {
    [
      CREATIVE_STARTER_STORAGE_KEY,
      CREATIVE_BRIEF_STORAGE_KEY,
      CREATIVE_DIRECTION_STORAGE_KEY,
      BANNER_RECOMMENDATION_STORAGE_KEY,
      CREATIVE_ANALYSIS_SIGNATURE_STORAGE_KEY
    ].forEach((key) => window.sessionStorage.removeItem(key));
  } catch (error) {
    // Ignore storage failures.
  }
}

function showToastOn(toastEl, message, duration = 2200) {
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.classList.add("show");
  window.setTimeout(() => toastEl.classList.remove("show"), duration);
}

function autoGrowTextarea(el) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}

function makeCreativeStarterFieldMultiline(id) {
  const input = document.getElementById(id);
  if (!input || input.tagName !== "INPUT") return input;

  const textarea = document.createElement("textarea");
  Array.from(input.attributes).forEach((attribute) => {
    if (attribute.name !== "type" && attribute.name !== "value") {
      textarea.setAttribute(attribute.name, attribute.value);
    }
  });
  textarea.value = input.value;
  textarea.defaultValue = input.defaultValue;
  input.replaceWith(textarea);
  return textarea;
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const helper = document.createElement("textarea");
  helper.value = text;
  helper.style.position = "fixed";
  helper.style.top = "-1000px";
  document.body.appendChild(helper);
  helper.focus();
  helper.select();
  const success = document.execCommand("copy");
  document.body.removeChild(helper);
  if (!success) {
    throw new Error("Fallback copy failed");
  }
}

const CREATIVE_STARTER_FIELD_IDS = [
  "csBrand",
  "csProduct",
  "csSize",
  "csAudience",
  "csMessage",
  "csGoal",
  "csNotes"
];

const CREATIVE_ACTIVITY_COPY = {
  idle: { label: "Waiting for your brief", detail: "" },
  changed: { label: "Brief updated", detail: "Creative brief đã thay đổi và sẵn sàng để phân tích." },
  analyzing: { label: "Analyzing creative brief...", detail: "Đang đọc thương hiệu, sản phẩm, đối tượng và mục tiêu." },
  building: { label: "Đang xây dựng định hướng sáng tạo...", detail: "Đang xây Big Idea, mood, composition và visual direction." },
  matching: { label: "Matching banner concepts...", detail: "Đang đối chiếu brief với 12 banner frameworks." },
  ready: { label: "Phân tích sáng tạo đã sẵn sàng", detail: "Định hướng sáng tạo và Best Match đã được cập nhật." },
  error: { label: "Creative analysis failed", detail: "Không thể hoàn tất phân tích. Hãy thử lại." }
};

const CREATIVE_STARTER_TEMPLATES = {
  sale: { label: "Flash Sale", fields: { csBrand: "Lumin Studio", csProduct: "Máy xay sinh tố mini", csSize: "1920 × 700 px", csAudience: "Người trẻ năng động, yêu lối sống lành mạnh", csMessage: "Giảm đến 30% cho năng lượng mới mỗi ngày", csGoal: "Tăng click và đơn hàng trong chiến dịch flash sale", csNotes: "Tông xanh dương - trắng, năng động, sản phẩm là hero visual." } },
  launch: { label: "Ra mắt sản phẩm", fields: { csBrand: "Nova Tech", csProduct: "Tai nghe không dây thế hệ mới", csSize: "1920 × 700 px", csAudience: "Người yêu công nghệ, phong cách sống hiện đại", csMessage: "Âm thanh vượt chuẩn. Sẵn sàng cho mọi chuyển động.", csGoal: "Tạo nhận biết và thúc đẩy đăng ký nhận thông tin ra mắt", csNotes: "Premium futuristic, ánh sáng studio, bố cục product reveal." } },
  brand: { label: "Nhận diện thương hiệu", fields: { csBrand: "Mộc Nhiên", csProduct: "Bộ sưu tập chăm sóc cơ thể thiên nhiên", csSize: "1920 × 700 px", csAudience: "Khách hàng quan tâm đến lối sống tinh giản và bền vững", csMessage: "Chạm vào sự dịu lành mỗi ngày", csGoal: "Tăng nhận diện thương hiệu và cảm nhận premium tự nhiên", csNotes: "Warm editorial, vật liệu hữu cơ, cảm giác thư giãn và tinh tế." } }
};

let creativeActivityTimers = [];

function clearCreativeActivityTimers() {
  creativeActivityTimers.forEach((timer) => window.clearTimeout(timer));
  creativeActivityTimers = [];
}

function setCreativeActivity(state, label, detail) {
  const activity = document.getElementById("promptEngineActivity");
  const title = document.getElementById("promptEngineActivityTitle");
  const message = document.getElementById("promptEngineActivityMessage");
  const copy = CREATIVE_ACTIVITY_COPY[state] || CREATIVE_ACTIVITY_COPY.idle;

  if (!activity || !title || !message) return;

  const starterIntro = document.querySelector(".creative-starter-intro");
  if (starterIntro && !starterIntro.querySelector(".creative-starter-intro-row")) {
    const introLabel = starterIntro.querySelector(".creative-starter-label");
    const introHint = starterIntro.querySelector(".creative-starter-hint");
    const introRow = document.createElement("div");

    introRow.className = "creative-starter-intro-row";
    if (introLabel) introRow.append(introLabel);
    introRow.append(activity);
    starterIntro.insertBefore(introRow, introHint || null);
  }

  const statusRow = activity.querySelector(".prompt-engine-status-row");
  if (statusRow && !statusRow.querySelector(".creative-activity-copy")) {
    const activityCopy = document.createElement("div");
    const activityHead = activity.querySelector(".prompt-engine-activity-head");

    activityCopy.className = "creative-activity-copy";
    activityCopy.append(title, message);
    statusRow.append(activityCopy);
    if (activityHead) activityHead.hidden = true;
  }

  activity.className = `prompt-engine-activity state-${state}`;
  title.textContent = label || copy.label;
  message.textContent = detail || copy.detail;
  message.hidden = !message.textContent;
}

function scheduleCreativeActivity(callback, delay) {
  const timer = window.setTimeout(() => {
    creativeActivityTimers = creativeActivityTimers.filter((item) => item !== timer);
    callback();
  }, delay);
  creativeActivityTimers.push(timer);
}

function runCreativeAnalysisWithActivity(brief, variation = 0) {
  clearCreativeActivityTimers();
  setCreativeActivity("analyzing");
  scheduleCreativeActivity(() => setCreativeActivity("building"), 320);
  scheduleCreativeActivity(() => setCreativeActivity("matching"), 680);
  scheduleCreativeActivity(() => {
    try {
      runCreativeAnalysis(brief, variation);
      setCreativeActivity("ready");
    } catch (error) {
      console.error("Creative analysis failed:", error);
      setCreativeActivity("error");
    }
  }, 1000);
}

function updateCreativeBriefCompleteness() {
  const indicator = document.getElementById("creativeBriefCompleteness");
  if (!indicator) return;

  const fields = ["csBrand", "csProduct", "csSize", "csAudience", "csMessage", "csGoal"];
  const complete = fields.filter((id) => csFieldValue(id)).length;
  indicator.querySelector("strong").textContent = `Brief readiness · ${complete}/${fields.length}`;
  indicator.querySelector("span").textContent = complete === fields.length
    ? "Đủ thông tin để tạo direction rõ ràng."
    : "Hoàn thiện brief để có gợi ý chính xác hơn.";
}

function setupCreativeStarterSupport() {
  const intro = document.querySelector(".creative-starter-intro");
  if (!intro || document.getElementById("creativeStarterSupport")) return;

  const support = document.createElement("div");
  support.id = "creativeStarterSupport";
  support.className = "creative-starter-support";
  support.innerHTML = `<div class="brief-completeness" id="creativeBriefCompleteness"><strong>Brief readiness · 0/6</strong><span>Hoàn thiện brief để có gợi ý chính xác hơn.</span></div><div class="quick-start-briefs"><span>THỬ BRIEF MẪU</span><div>${Object.entries(CREATIVE_STARTER_TEMPLATES).map(([key, template]) => `<button type="button" class="quick-brief-btn" data-quick-brief="${key}">${template.label}</button>`).join("")}</div></div>`;
  intro.insertAdjacentElement("afterend", support);

  support.querySelectorAll("[data-quick-brief]").forEach((button) => {
    button.addEventListener("click", () => {
      const template = CREATIVE_STARTER_TEMPLATES[button.dataset.quickBrief];
      if (!template) return;
      Object.entries(template.fields).forEach(([id, value]) => {
        const field = document.getElementById(id);
        if (field) field.value = value;
      });
      const textarea = document.getElementById("creativeStarterInput");
      if (textarea) { textarea.value = ""; autoGrowTextarea(textarea); }
      setStoredCreativeInput("");
      clearCreativeActivityTimers();
      updateCreativeBriefCompleteness();
      setCreativeActivity("changed", "Đã áp dụng brief mẫu", "Bạn có thể chỉnh brief mẫu hoặc tạo prompt ngay.");
    });
  });
}


/* ==========================================================================
   PHASE 1 — CREATIVE DIRECTION + BANNER RECOMMENDATION
   No external AI API is required for this first version. The system uses
   the user's brief + weighted creative rules to produce a deterministic,
   explainable recommendation. The architecture is ready to replace the
   direction engine with a real AI API later.
   ========================================================================== */

function escapeHtml(value) {
  return String(value ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;")
    .replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#039;");
}
function normalizeCreativeText(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function getCreativeBriefFromStarter() {
  return {
    brand: csFieldValue("csBrand"),
    product: csFieldValue("csProduct"),
    size: csFieldValue("csSize") || "1920 × 700 px",
    audience: csFieldValue("csAudience"),
    message: csFieldValue("csMessage"),
    goal: csFieldValue("csGoal"),
    additional: csFieldValue("csNotes"),
    creativePrompt: getStoredCreativeInput()
  };
}

function getCreativeBriefSignature(brief) {
  const fields = ["brand", "product", "size", "audience", "message", "goal", "additional", "creativePrompt"];
  return fields.map((field) => String(brief?.[field] || "").trim()).join("\u001f");
}

function saveCreativeAnalysisSignature(brief) {
  try {
    window.sessionStorage.setItem(
      CREATIVE_ANALYSIS_SIGNATURE_STORAGE_KEY,
      getCreativeBriefSignature(brief)
    );
  } catch (error) {
    // Storage is optional; the UI still works within the current page.
  }
}

function hasCurrentCreativeAnalysis(brief) {
  try {
    return Boolean(
      hasCreativeBriefContent(brief) &&
      window.sessionStorage.getItem(CREATIVE_ANALYSIS_SIGNATURE_STORAGE_KEY) ===
        getCreativeBriefSignature(brief)
    );
  } catch (error) {
    return false;
  }
}

// Direction and recommendations are derived from one specific brief. Keeping
// them paired prevents a reload from showing old results beside an empty form.
function hasCreativeBriefContent(brief) {
  return Boolean(brief && [
    brief.brand,
    brief.product,
    brief.audience,
    brief.message,
    brief.goal,
    brief.additional,
    brief.creativePrompt
  ].some((value) => String(value || "").trim()));
}

function restoreCreativeStarterBrief(brief) {
  if (!hasCreativeBriefContent(brief)) return false;

  const fieldValues = {
    csBrand: brief.brand,
    csProduct: brief.product,
    csSize: brief.size,
    csAudience: brief.audience,
    csMessage: brief.message,
    csGoal: brief.goal,
    csNotes: brief.additional
  };

  Object.entries(fieldValues).forEach(([id, value]) => {
    const field = document.getElementById(id);
    if (field && value) field.value = value;
  });

  return true;
}

function invalidateCreativeAnalysis() {
  try {
    window.sessionStorage.removeItem(CREATIVE_DIRECTION_STORAGE_KEY);
    window.sessionStorage.removeItem(BANNER_RECOMMENDATION_STORAGE_KEY);
    window.sessionStorage.removeItem(CREATIVE_ANALYSIS_SIGNATURE_STORAGE_KEY);
  } catch (error) {
    // The visible workspace still resets if browser storage is unavailable.
  }

  resetCreativeDirectionPanel();
  resetBannerRecommendationPanel();
}

function saveCreativeStarterDraft(textarea) {
  const brief = {
    ...getCreativeBriefFromStarter(),
    creativePrompt: textarea ? textarea.value.trim() : getStoredCreativeInput(),
    updatedAt: Date.now()
  };

  setStoredCreativeInput(brief.creativePrompt);
  saveCreativeBrief(brief);
  return brief;
}

function buildCreativeDirection(brief, variation = 0) {
  const text = normalizeCreativeText([
    brief.brand,
    brief.product,
    brief.audience,
    brief.message,
    brief.goal,
    brief.additional
  ].join(" "));

  const productFocused =
    /san pham|product|usp|feature|tinh nang|loi ich|mua|ban|conversion|click|ctr/.test(text);

  const premium =
    /premium|luxury|cao cap|sang trong|elegant|exclusive|high end|chinh hang/.test(text);

  const energetic =
    /dynamic|nang dong|tre|youth|vui|cheerful|playful|fast|energy|manh me/.test(text);

  const emotional =
    /cam xuc|emotion|family|gia dinh|memory|ky niem|human|story|cau chuyen|hanh trinh/.test(text);

  const futuristic =
    /future|futuristic|tech|technology|digital|innovation|tuong lai|sang tao/.test(text);

  const seasonal =
    /tet|trung thu|noel|christmas|halloween|valentine|mua|season|holiday|summer|winter/.test(text);

  const styles = [
    {
      mood: premium ? "Luxury · Cinematic · Refined" : energetic ? "Bold · Dynamic · Confident" : "Modern · Focused · Premium",
      visual: premium
        ? "Một visual world cao cấp với vật liệu chân thực, bề mặt được kiểm soát và hero subject nổi bật như một key visual của luxury campaign."
        : productFocused
          ? "Một visual world tập trung vào chủ thể chính, tạo context đủ mạnh để sản phẩm trở thành điểm nhìn đầu tiên thay vì chỉ đặt sản phẩm lên nền."
          : "Một visual world có câu chuyện rõ ràng, xây dựng bối cảnh và chiều sâu để truyền tải brand/campaign idea.",
      composition: productFocused
        ? "Hero-led composition, scale lớn, negative space có chủ đích và góc nhìn được chọn để tăng desirability."
        : "Asymmetrical editorial composition với foreground, middle ground và background rõ ràng; tránh layout text-left / product-right mặc định.",
      lighting: premium
        ? "Controlled cinematic lighting, specular highlights tinh tế và shadow sâu để tạo cảm giác premium."
        : energetic
          ? "Directional lighting với contrast rõ, tạo cảm giác chuyển động và năng lượng."
          : "Soft directional cinematic light, kiểm soát highlight và shadow để giữ hình ảnh sạch.",
      typography: premium
        ? "Minimal premium sans-serif, tracking thoáng, headline ngắn và có nhiều negative space."
        : energetic
          ? "Bold contemporary typography, hierarchy mạnh nhưng không che hero visual."
          : "Clean modern sans-serif với hierarchy rõ và mật độ chữ thấp."
    },
    {
      mood: "Experimental · Cinematic · Memorable",
      visual: futuristic
        ? "Một môi trường futuristic/surreal biến sản phẩm hoặc thông điệp thành trung tâm của một thế giới có tính nhận diện cao."
        : emotional
          ? "Một cinematic moment có human context hoặc visual metaphor để biến thông điệp thành một câu chuyện có cảm xúc."
          : "Một visual metaphor táo bạo, biến thông điệp thành hình ảnh có thể nhớ ngay ở first glance.",
      composition: "Concept-driven asymmetry, controlled scale contrast và một focal point duy nhất; mọi supporting element phải phục vụ Big Idea.",
      lighting: "Dramatic directional light với controlled atmosphere, depth và separation giữa hero subject với background.",
      typography: "Editorial typography, ít chữ, headline như một phần của composition thay vì một block text độc lập."
    },
    {
      mood: seasonal ? "Festive · Warm · Brand-led" : "Minimal · Art-directed · Contemporary",
      visual: seasonal
        ? "Kết hợp seasonal culture với brand identity bằng một thế giới thị giác riêng, tránh icon lễ hội rời rạc."
        : "Một scene tối giản nhưng có art direction rõ, sử dụng vật liệu, scale và khoảng trống để tạo cảm giác premium.",
      composition: "Centered or sculptural composition với deliberate negative space và một visual gesture mạnh.",
      lighting: seasonal
        ? "Warm cinematic light với controlled glow, texture và chiều sâu."
        : "Clean studio/editorial lighting, shadow mềm và contrast vừa đủ.",
      typography: "Refined modern typography, hierarchy đơn giản, readable và không cạnh tranh với hero visual."
    }
  ];

  const selected = styles[((variation % styles.length) + styles.length) % styles.length];

  const productName = brief.product || "sản phẩm / chủ thể";
  const brandName = brief.brand || "thương hiệu";
  const message = brief.message || "thông điệp chính";

  let bigIdea;

  if (variation === 1) {
    bigIdea = `${brandName}: ${message || "Make the ordinary remarkable"}`;
  } else if (variation === 2) {
    bigIdea = `A world built around ${productName}`;
  } else if (productFocused) {
    bigIdea = `${productName} — the hero of the experience`;
  } else if (emotional) {
    bigIdea = `${message || "A moment worth remembering"}`;
  } else {
    bigIdea = `${brandName} — one idea, one visual world`;
  }

  const confidenceSignals = [
    brief.brand,
    brief.product,
    brief.message,
    brief.audience,
    brief.goal
  ].filter(Boolean).length;

  const confidence =
    confidenceSignals >= 5
      ? { label: "Độ tin cậy cao", value: 92 }
      : confidenceSignals >= 3
        ? { label: "Độ tin cậy tốt", value: 78 }
        : { label: "Độ tin cậy trung bình", value: 62 };

  return {
    bigIdea,
    mood: selected.mood,
    visual: selected.visual,
    composition: selected.composition,
    lighting: selected.lighting,
    typography: selected.typography,
    confidence,
    variation,
    generatedAt: Date.now()
  };
}

function recommendBannerTypes(brief) {
  const text = normalizeCreativeText([
    brief.brand,
    brief.product,
    brief.message,
    brief.audience,
    brief.goal,
    brief.additional,
    brief.creativePrompt
  ].join(" "));

  const results = Object.entries(RECOMMENDATION_LIBRARY).map(([type, rule]) => {
    let score = 0;
    const matches = [];

    rule.keywords.forEach((keyword) => {
      const normalized = normalizeCreativeText(keyword);
      if (normalized && text.includes(normalized)) {
        score += 10 * (rule.weight || 1);
        matches.push(keyword);
      }
    });

    return { type, score, matches };
  });

  // Brief-shape signals help when the user uses natural language without
  // exact banner-type keywords.
  const productCountSignal = /san pham|product|model|may|xe|tai nghe|dien thoai|laptop/.test(text);
  const goalConversionSignal = /ban|mua|conversion|chuyen doi|click|ctr|don hang|order/.test(text);
  const brandSignal = /brand|thuong hieu|nhan dien|dna|positioning|dinh vi/.test(text);

  const addScore = (type, amount, reason) => {
    const item = results.find((entry) => entry.type === type);
    if (item) {
      item.score += amount;
      item.matches.push(reason);
    }
  };

  if (productCountSignal) addScore("product", 18, "product-focused brief");
  if (productCountSignal && goalConversionSignal) addScore("product", 10, "conversion-oriented product");
  if (brandSignal) addScore("brand", 16, "brand-oriented brief");

  if (!results.some((item) => item.score > 0)) {
    addScore("hero", 50, "general creative brief");
    addScore("campaign", 35, "general campaign fit");
    addScore("storytelling", 30, "general storytelling fit");
  }

  results.sort((a, b) => b.score - a.score);

  const maxScore = Math.max(...results.map((item) => item.score), 1);

  return results.map((item, index) => ({
    ...item,
    rank: index + 1,
    match: Math.min(
      98,
      Math.max(
        58,
        Math.round(
          58 + ((item.score / maxScore) * 40)
        )
      )
    )
  }));
}

function recommendationReason(type) {
  const reasons = {
    hero: "Brief phù hợp với một key visual lớn đại diện cho brand hoặc campaign.",
    product: "Brief tập trung vào sản phẩm/USP và cần một hero element thật rõ.",
    sale: "Brief có tín hiệu mạnh về offer, discount hoặc hành động mua nhanh.",
    collection: "Brief có nhiều sản phẩm hoặc một dòng sản phẩm cần được curate thành một visual world.",
    brand: "Brief ưu tiên brand identity, positioning và cảm nhận thương hiệu.",
    campaign: "Brief có một campaign idea cần được biến thành hình ảnh có sức nhớ.",
    launch: "Brief có yếu tố sản phẩm mới hoặc reveal/launch.",
    event: "Brief mang tính sự kiện và cần truyền tải không khí + thông tin event.",
    announcement: "Brief ưu tiên một thông báo rõ ràng, nhanh và dễ đọc.",
    seasonal: "Brief có yếu tố mùa vụ/lễ hội cần kết hợp với brand identity.",
    category: "Brief đại diện cho một category thay vì một sản phẩm đơn lẻ.",
    storytelling: "Brief thiên về câu chuyện, cảm xúc hoặc hành trình."
  };

  return reasons[type] || "Mức độ phù hợp cao với creative brief hiện tại.";
}

function renderCreativeDirection(direction) {
  const panel = document.getElementById("aiCreativeDirection");
  if (!panel || !direction) return;

  document.getElementById("directionBigIdea").textContent = direction.bigIdea;
  document.getElementById("directionMood").textContent = direction.mood;
  document.getElementById("directionVisual").textContent = direction.visual;
  document.getElementById("directionComposition").textContent = direction.composition;
  document.getElementById("directionLighting").textContent = direction.lighting;
  document.getElementById("directionTypography").textContent = direction.typography;

  const confidence = document.getElementById("directionConfidence");
  if (confidence) {
    confidence.textContent = `${direction.confidence.label} · ${direction.confidence.value}%`;
  }

  const status = document.getElementById("directionStatus");
  if (status) {
    status.textContent =
      direction.variation > 0
        ? `Direction #${direction.variation + 1} được tạo lại từ cùng một brief.`
        : "Direction được suy ra từ creative brief hiện tại.";
  }

  renderBannerLayoutPreview(getCreativeBrief(), direction);
  panel.hidden = false;
}

function renderBannerLayoutPreview(brief, direction) {
  const panel = document.getElementById("aiCreativeDirection");
  if (!panel || !direction) return;

  let preview = document.getElementById("bannerLayoutPreview");
  if (!preview) {
    preview = document.createElement("section");
    preview.id = "bannerLayoutPreview";
    preview.className = "banner-layout-preview";
    preview.innerHTML = '<span class="direction-label">XEM TRƯỚC BỐ CỤC BANNER</span><div class="layout-preview-canvas"><div class="layout-preview-copy"><strong></strong><span>Vùng an toàn cho thông điệp + CTA</span></div><div class="layout-preview-hero"><span></span></div></div>';
    panel.append(preview);
  }

  preview.querySelector(".layout-preview-copy strong").textContent = brief?.message || direction.bigIdea;
  preview.querySelector(".layout-preview-hero span").textContent = brief?.product || "Hình ảnh chủ đạo";
  preview.hidden = false;
}

function resetCreativeDirectionPanel() {
  const panel = document.getElementById("aiCreativeDirection");
  if (!panel) return;

  [
    "directionBigIdea",
    "directionMood",
    "directionVisual",
    "directionComposition",
    "directionLighting",
    "directionTypography"
  ].forEach((id) => {
    const field = document.getElementById(id);
    if (field) field.textContent = "-------";
  });

  const confidence = document.getElementById("directionConfidence");
  const status = document.getElementById("directionStatus");

  if (confidence) confidence.textContent = "Waiting for brief";
  if (status) status.textContent = "Định hướng sáng tạo sẽ được cập nhật khi bạn tạo prompt.";
  const layoutPreview = document.getElementById("bannerLayoutPreview");
  if (layoutPreview) layoutPreview.hidden = true;
  panel.hidden = false;
}

function renderBannerRecommendations(results) {
  const section = document.getElementById("bannerRecommendation");
  const container = document.getElementById("recommendationContent");

  if (!section || !container || !results?.length) return;

  const best = results[0];
  const bestInfo = BANNER_LIBRARY[best.type];

  if (!bestInfo) return;

  const otherOptions = results
    .slice(1)
    .filter((item) => item.score > 0)
    .slice(0, 3);

  container.innerHTML = `
    <div class="best-match-card">
      <div class="best-match-content">
        <div class="recommendation-kicker">★ PHÙ HỢP NHẤT</div>

        <div class="best-match-title-row">
          <span class="recommendation-code">${bestInfo.code}</span>
          <div class="best-match-name">
            <h4>${bestInfo.name}</h4>
            <span>${bestInfo.description}</span>
          </div>
          <span class="match-score">${best.match}% PHÙ HỢP</span>
        </div>

        <div class="match-reasons">
          <strong>Vì sao phù hợp?</strong>
          <p>${recommendationReason(best.type)}</p>
          ${
            best.matches.length
              ? `<div class="match-tags">${best.matches.slice(0, 3).map((item) => `<span>✓ ${item}</span>`).join("")}</div>`
              : ""
          }
        </div>

        <button
          class="primary-btn recommendation-use-btn"
          type="button"
          data-recommendation-type="${best.type}"
        >
          Dùng hướng này →
        </button>
      </div>
    </div>

    ${
      otherOptions.length
        ? `
          <div class="other-options">
          <div class="other-options-heading">CÁC LỰA CHỌN PHÙ HỢP KHÁC</div>
            <div class="other-options-grid">
              ${otherOptions.map((item) => {
                const info = BANNER_LIBRARY[item.type];
                if (!info) return "";
                return `
                  <button
                    type="button"
                    class="recommendation-option"
                    data-recommendation-type="${item.type}"
                  >
                    <span class="option-code">${info.code}</span>
                    <strong>${info.name}</strong>
                    <span class="option-score">${item.match}% PHÙ HỢP</span>
                    <span class="option-reason">${recommendationReason(item.type)}</span>
                    <span class="option-action">Dùng hướng này →</span>
                  </button>
                `;
              }).join("")}
            </div>
          </div>
        `
        : ""
    }
  `;

  section.hidden = false;

  container
    .querySelectorAll("[data-recommendation-type]")
    .forEach((button) => {
      button.addEventListener("click", () => {
        openRecommendedBanner(button.dataset.recommendationType);
      });
    });
}

function resetBannerRecommendationPanel() {
  const section = document.getElementById("bannerRecommendation");
  const container = document.getElementById("recommendationContent");

  if (!section || !container) return;

  container.innerHTML = `
    <div class="recommendation-empty-grid" aria-label="Recommendation waiting state">
      <article class="recommendation-empty-card recommendation-empty-best">
        <span>PHÙ HỢP NHẤT</span>
        <strong>-------</strong>
      </article>
      <article class="recommendation-empty-card">
        <span>LỰA CHỌN PHÙ HỢP KHÁC</span>
        <strong>-------</strong>
      </article>
      <article class="recommendation-empty-card">
        <span>LỰA CHỌN PHÙ HỢP KHÁC</span>
        <strong>-------</strong>
      </article>
    </div>
  `;
  section.hidden = false;
}

function openRecommendedBanner(type) {
  if (!type) return;

  const card = document.querySelector(
    `.banner-card[data-type="${type}"]`
  );

  if (card) {
    card.click();
    return;
  }

  window.location.href =
    `banner.html?type=${encodeURIComponent(type)}`;
}

function runCreativeAnalysis(brief, variation = 0) {
  const direction = buildCreativeDirection(brief, variation);
  const recommendations = recommendBannerTypes(brief);

  saveCreativeDirection(direction);
  saveBannerRecommendation(recommendations);
  saveCreativeAnalysisSignature({
    ...brief,
    creativePrompt: getStoredCreativeInput()
  });

  renderCreativeDirection(direction);
  renderBannerLayoutPreview(brief, direction);
  renderBannerRecommendations(recommendations);

  return { direction, recommendations };
}


function buildCurrentConcept() {
  const brief = getCreativeBrief() || (typeof getCreativeBriefFromStarter === "function" ? getCreativeBriefFromStarter() : {});
  return {
    title: getCreativeDirection()?.bigIdea || brief?.message || brief?.product || brief?.brand || "Untitled Concept",
    brief, direction: getCreativeDirection(), recommendations: getBannerRecommendation(),
    activeBannerType: typeof activeBannerType !== "undefined" ? activeBannerType : null
  };
}

function saveCurrentConceptFromWorkspace() {
  const promptInput = document.getElementById("creativeStarterInput");
  const prompt = promptInput ? promptInput.value.trim() : getStoredCreativeInput();
  const brief = {
    ...getCreativeBriefFromStarter(),
    creativePrompt: prompt,
    updatedAt: Date.now()
  };

  setStoredCreativeInput(prompt);
  saveCreativeBrief(brief);
  return saveConceptToHistory(buildCurrentConcept());
}
function renderHistory() {
  const list=document.getElementById("historyList"), panel=document.getElementById("historyPanel");
  if(!list||!panel)return;
  const history=getConceptHistory();
  if(!history.length){list.innerHTML='<div class="history-empty"><strong>Chưa có concept nào được lưu.</strong><span>Các concept đã lưu sẽ xuất hiện tại đây.</span></div>';return;}
  list.innerHTML=history.map(x=>`<article class="history-item">
    <div class="history-item-main"><span class="history-item-date">${new Date(x.createdAt).toLocaleString("vi-VN")}</span>
    <h4>${escapeHtml(x.title)}</h4><p>${escapeHtml(x.brief?.brand||"Chưa có thương hiệu")} · ${escapeHtml(x.brief?.product||"Chưa có sản phẩm")}</p></div>
    <div class="history-item-actions"><button class="secondary-btn compact-btn" data-history-load="${x.id}" type="button">Mở</button>
    <button class="link-button danger-link" data-history-delete="${x.id}" type="button">Xóa</button></div></article>`).join("");
  list.querySelectorAll("[data-history-load]").forEach(b=>b.onclick=()=>loadConceptFromHistory(b.dataset.historyLoad));
  list.querySelectorAll("[data-history-delete]").forEach(b=>b.onclick=()=>{
    if (!window.confirm("Bạn có chắc muốn xóa concept này khỏi lịch sử không?")) return;
    deleteConceptFromHistory(b.dataset.historyDelete);
    renderHistory();
  });
}
function loadConceptFromHistory(id){
  const item=getConceptHistory().find(x=>x.id===id); if(!item)return;
  if(item.brief)saveCreativeBrief(item.brief); if(item.direction)saveCreativeDirection(item.direction);
  if(item.recommendations)saveBannerRecommendation(item.recommendations);
  const b=item.brief||{};
  [["csBrand","brand"],["csProduct","product"],["csSize","size"],["csAudience","audience"],["csMessage","message"],["csGoal","goal"],["csNotes","additional"]].forEach(([id,key])=>{const e=document.getElementById(id);if(e&&b[key]!=null)e.value=b[key];});
  const t=document.getElementById("creativeStarterInput"), prompt=b.creativePrompt||""; if(t){t.value=prompt;autoGrowTextarea(t);} setStoredCreativeInput(prompt);
  autoGrowTextarea(document.getElementById("csGoal"));
  updateCreativeBriefCompleteness();
  if(item.direction)renderCreativeDirection(item.direction); if(item.recommendations)renderBannerRecommendations(item.recommendations);
  setCreativeActivity(item.direction ? "ready" : "changed");
  const starter=document.getElementById("creativeStarter"); if(starter)starter.scrollIntoView({behavior:"smooth",block:"start"});
  showToastOn(document.getElementById("csToast"),"Đã mở concept đã lưu.",2200);
}
function exportCurrentConcept(){
  const blob=new Blob([JSON.stringify(buildCurrentConcept(),null,2)],{type:"application/json"});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=`ai-banner-concept-${Date.now()}.json`;
  document.body.appendChild(a);a.click();a.remove();
}
function setupWorkspaceTools(){
  const save=document.getElementById("saveConceptBtn"), hist=document.getElementById("viewHistoryBtn"), exp=document.getElementById("exportConceptBtn"), clear=document.getElementById("clearHistoryBtn"), panel=document.getElementById("historyPanel");
  if(save)save.onclick=()=>{saveCurrentConceptFromWorkspace();document.getElementById("workspaceSaveStatus").textContent="Vừa lưu xong";renderHistory();if(panel)panel.hidden=false;showToastOn(document.getElementById("csToast"),"Đã lưu concept thành công.",2200);};
  if(hist)hist.onclick=()=>{panel.hidden=!panel.hidden;if(!panel.hidden){renderHistory();panel.scrollIntoView({behavior:"smooth",block:"start"});}};
  if(exp)exp.onclick=exportCurrentConcept;
  if(clear)clear.onclick=()=>{
    if (!window.confirm("Bạn có chắc muốn xóa toàn bộ lịch sử concept không?")) return;
    clearConceptHistory();
    renderHistory();
  };
  renderHistory();
}
function directionToPromptText(d){
  if(!d)return "Chưa có định hướng sáng tạo.";
  return `BIG IDEA: ${d.bigIdea}\n\nMOOD & TONE: ${d.mood}\n\nVISUAL DIRECTION: ${d.visual}\n\nCOMPOSITION: ${d.composition}\n\nLIGHTING: ${d.lighting}\n\nTYPOGRAPHY: ${d.typography}`;
}
function renderPromptByMode(mode){
  const out=document.getElementById("promptOutput");if(!out)return;
  const full=out.dataset.fullPrompt||"";
  if(!full){
    const template=out.dataset.templatePrompt||buildBlankPromptTemplate(getActiveBannerType());
    out.textContent=mode==="direction"
      ? "ĐỊNH HƯỚNG SÁNG TẠO MẪU\n\nBIG IDEA\n[Ý TƯỞNG LỚN]\n\nMOOD & TONE\n[MOOD / CẢM XÚC]\n\nVISUAL DIRECTION\n[HƯỚNG HÌNH ẢNH]\n\nĐiền brief ở phần 01 và bấm “Tạo prompt” để hệ thống hoàn thiện phần này."
      : mode==="editable"
        ? "BRIEF MẪU CÓ THỂ CHỈNH SỬA\n\nThương hiệu: [THƯƠNG HIỆU]\nSản phẩm: [SẢN PHẨM / CHỦ THỂ]\nThông điệp: [THÔNG ĐIỆP CHÍNH]\n\nĐiền thông tin ở phần 01, sau đó bấm “Tạo prompt”."
        : template;
    setActivePromptMode(mode);
    document.querySelectorAll(".prompt-mode-tab").forEach(x=>x.classList.toggle("active",x.dataset.promptMode===mode));
    return;
  }
  const d=getCreativeDirection(), b=collectBrief();
  out.textContent=mode==="direction"?directionToPromptText(d):mode==="editable"?`CREATIVE BRIEF\nBrand: ${b.brand||""}\nProduct: ${b.product||""}\nMessage: ${b.message||""}\n\nCREATIVE DIRECTION\n${directionToPromptText(d)}\n\nBANNER PROMPT\n${full}`:full;
  setActivePromptMode(mode);
  document.querySelectorAll(".prompt-mode-tab").forEach(x=>x.classList.toggle("active",x.dataset.promptMode===mode));
}
function setupPromptModes(){
  document.querySelectorAll(".prompt-mode-tab").forEach(t=>t.onclick=()=>renderPromptByMode(t.dataset.promptMode));
}
function renderWhyNot(){
  const p=document.getElementById("whyNotPanel"), r=getBannerRecommendation();if(!p||!r?.length)return;
  const best=r[0];p.innerHTML=`<div class="section-heading"><div><p class="eyebrow">Hỗ trợ quyết định</p><h3>Vì sao không chọn các loại khác?</h3></div></div><div class="why-not-list">${
    r.slice(1,5).map(x=>{const i=BANNER_LIBRARY[x.type];if(!i)return "";return `<article class="why-not-item"><div><strong>${escapeHtml(i.name)}</strong><p>${escapeHtml(recommendationReason(x.type))}</p></div><span>${x.match}%</span><small>${Math.max(0,best.match-x.match)}% below Best Match</small></article>`}).join("")
  }</div>`;p.hidden=false;
}
function buildShareUrl(){
  const payload=btoa(unescape(encodeURIComponent(JSON.stringify(buildCurrentConcept()))));
  return `${location.origin}${location.pathname}#concept=${payload}`;
}
async function shareCurrentConcept(){
  const url=buildShareUrl();
  if(navigator.share){try{await navigator.share({title:"AI Banner Creative Concept",text:buildCurrentConcept().title,url});return;}catch(e){if(e?.name==="AbortError")return;}}
  try{await copyTextToClipboard(url);showToastOn(document.getElementById("csToast"),"Đã copy link concept.",2200);}catch{window.prompt("Copy link concept:",url);}
}
function importConceptFromFile(file){
  if(!file)return;const reader=new FileReader();reader.onload=()=>{try{const c=JSON.parse(reader.result);
    if(c.brief)saveCreativeBrief(c.brief);if(c.direction)saveCreativeDirection(c.direction);if(c.recommendations)saveBannerRecommendation(c.recommendations);
    if(c.brief?.creativePrompt)setStoredCreativeInput(c.brief.creativePrompt);
    const t=document.getElementById("creativeStarterInput");if(t&&c.brief?.creativePrompt){t.value=c.brief.creativePrompt;autoGrowTextarea(t);}
    if(c.direction)renderCreativeDirection(c.direction);if(c.recommendations)renderBannerRecommendations(c.recommendations);
    showToastOn(document.getElementById("csToast"),"Đã import concept.",2200);
  }catch{showToastOn(document.getElementById("csToast"),"File concept không hợp lệ.",2200);}};reader.readAsText(file);
}
function setupAdvancedActions(){
  const why=document.getElementById("whyNotBtn"),share=document.getElementById("shareConceptBtn"),imp=document.getElementById("importConceptInput");
  if(why)why.onclick=()=>{const p=document.getElementById("whyNotPanel");if(p.hidden){renderWhyNot();p.scrollIntoView({behavior:"smooth",block:"start"});}else p.hidden=true;};
  if(share)share.onclick=shareCurrentConcept;
  if(imp)imp.onchange=()=>{importConceptFromFile(imp.files?.[0]);imp.value="";};
}

function setupCreativeStarter() {
  const textarea = document.getElementById("creativeStarterInput");
  if (!textarea) return;

  const goalField = makeCreativeStarterFieldMultiline("csGoal");

  const form = document.getElementById("creativeStarterForm");
  const restoreBtn = document.getElementById("csRestoreBtn");
  const copyBtn = document.getElementById("csCopyBtn");
  const createBtn = document.getElementById("csCreateBtn");
  const toast = document.getElementById("csToast");
  const detailToggle = document.getElementById("csDetailToggle");
  const regenerateDirectionBtn = document.getElementById("regenerateDirectionBtn");
  const storedBrief = getCreativeBrief();

  setCreativeActivity("idle");
  setupCreativeStarterSupport();
  const restoredBrief = restoreCreativeStarterBrief(storedBrief);
  if (!restoredBrief) invalidateCreativeAnalysis();
  updateCreativeBriefCompleteness();
  window.requestAnimationFrame(() => autoGrowTextarea(goalField));
  window.requestAnimationFrame(() => autoGrowTextarea(textarea));
  textarea.addEventListener("input", () => {
    autoGrowTextarea(textarea);
    clearCreativeActivityTimers();
    updateCreativeBriefCompleteness();
    saveCreativeStarterDraft(textarea);
    invalidateCreativeAnalysis();
    setCreativeActivity("changed");
  });

  CREATIVE_STARTER_FIELD_IDS.forEach((id) => {
    const field = document.getElementById(id);
    if (!field) return;

    field.addEventListener("input", () => {
      if (field.tagName === "TEXTAREA") autoGrowTextarea(field);
      clearCreativeActivityTimers();
      updateCreativeBriefCompleteness();
      saveCreativeStarterDraft(textarea);
      invalidateCreativeAnalysis();
      setCreativeActivity("changed");
    });
  });

  if (detailToggle) {
    detailToggle.addEventListener("change", () => {
      clearCreativeActivityTimers();
      saveCreativeStarterDraft(textarea);
      invalidateCreativeAnalysis();
      setCreativeActivity("changed");
    });
  }

  const stored = restoredBrief ? (storedBrief.creativePrompt || getStoredCreativeInput()) : "";
  if (stored) {
    textarea.value = stored;
    window.requestAnimationFrame(() => autoGrowTextarea(textarea));
  }

  const storedDirection = getCreativeDirection();
  const hasCurrentAnalysis = hasCurrentCreativeAnalysis(storedBrief);
  if (restoredBrief && hasCurrentAnalysis && storedDirection) {
    renderCreativeDirection(storedDirection);
  } else {
    resetCreativeDirectionPanel();
  }

  const storedRecommendation = getBannerRecommendation();
  if (restoredBrief && hasCurrentAnalysis && storedRecommendation && BANNER_LIBRARY && Object.keys(BANNER_LIBRARY).length) {
    renderBannerRecommendations(storedRecommendation);
  } else {
    resetBannerRecommendationPanel();
  }

  if (restoreBtn) {
    restoreBtn.addEventListener("click", () => {
      clearCreativeActivityTimers();
      setCreativeActivity("idle");
      if (form) form.reset();

      const sizeInput = document.getElementById("csSize");
      if (sizeInput) sizeInput.value = "1920 × 700 px";

      autoGrowTextarea(document.getElementById("csGoal"));
      if (detailToggle) detailToggle.checked = false;

      textarea.value = "";
      autoGrowTextarea(textarea);
      clearCreativeWorkspace();
      updateCreativeBriefCompleteness();

      resetCreativeDirectionPanel();
      resetBannerRecommendationPanel();

      showToastOn(toast, "Đã khôi phục form và xoá creative workspace.");
    });
  }

  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      if (!textarea.value.trim()) {
        showToastOn(toast, "Hãy bấm “Tạo Prompt” trước khi copy.");
        return;
      }

      try {
        await copyTextToClipboard(textarea.value);
        showToastOn(toast, "Đã copy prompt.");
      } catch (error) {
        showToastOn(toast, "Copy thất bại. Vui lòng chọn và copy thủ công.");
      }
    });
  }

  if (createBtn) {
    createBtn.addEventListener("click", () => {
      const prompt = buildCreativeStarterPrompt();
      const brief = getCreativeBriefFromStarter();

      textarea.value = prompt;
      autoGrowTextarea(textarea);
      setStoredCreativeInput(prompt);
      saveCreativeBrief({
        ...brief,
        creativePrompt: prompt,
        createdAt: Date.now()
      });

      runCreativeAnalysisWithActivity(brief, 0);

      showToastOn(
        toast,
        "Đã tạo Prompt + Định hướng sáng tạo + Best Match.",
        3000
      );

      const directionPanel = document.getElementById("aiCreativeDirection");
      if (directionPanel) {
        window.setTimeout(() => {
          directionPanel.scrollIntoView({
            behavior: "smooth",
            block: "start"
          });
        }, 80);
      }
    });
  }

  if (regenerateDirectionBtn) {
    regenerateDirectionBtn.addEventListener("click", () => {
      const brief = getCreativeBriefFromStarter();

      if (!brief.brand && !brief.product && !brief.message && !brief.goal) {
        showToastOn(
          toast,
          "Hãy tạo brief trước khi thử một định hướng sáng tạo khác."
        );
        return;
      }

      const current = getCreativeDirection();
      const nextVariation = ((current?.variation || 0) + 1) % 3;

      runCreativeAnalysisWithActivity(brief, nextVariation);

      showToastOn(
        toast,
        `Đã tạo Định hướng sáng tạo #${nextVariation + 1}.`,
        2400
      );
    });
  }
}

/* ==========================================================================
   BANNER DETAIL PAGE
   ========================================================================== */

/* Which banner type the brief form / prompt preview currently targets.
   On banner.html this is set from the URL (?type=...). On index.html it's
   set when the customer opens the popup for a given card. Every function
   that needs "the current type" (generatePrompt, generateImage, copyPrompt)
   reads this instead of re-deriving it from the page/URL, so the exact same
   code works whether the brief form lives on its own page or inside a modal
   on the homepage. */
let activeBannerType = null;

function getActiveBannerType() {
  return activeBannerType;
}

function getCurrentType() {
  const params = new URLSearchParams(window.location.search);
  const type = (params.get("type") || "").toLowerCase();

  if (!BANNER_LIBRARY[type]) {
    window.location.href = "index.html";
    return null;
  }

  return type;
}

function fieldValue(id, fallback = "") {
  const el = document.getElementById(id);
  if (!el) return fallback;
  const value = el.value.trim();
  return value || fallback;
}

function setTypeBadge(type) {
  const badge = document.getElementById("detailType");
  if (!badge) return;
  badge.textContent = `${BANNER_LIBRARY[type].code} • ${BANNER_LIBRARY[type].name.toUpperCase()}`;
}

function setCreativeInputNote() {
  const note = document.getElementById("creativeInputNote");
  if (!note) return;
  note.textContent = "✦ Đang sử dụng creative input từ Khởi tạo sáng tạo AI cho prompt này.";
  note.hidden = !getStoredCreativeInput();
}

/* Turns any arbitrary hex (from the manual color wheel) into a rough
   Vietnamese color name — same idea as the preset labels, just computed
   instead of hand-picked, so a custom pick reads as "Xanh dương đậm ·
   #1A4FBF" instead of a bare hex nobody can picture. Classifies by hue
   bucket, with a "nhạt"/"đậm" modifier from lightness, and falls back to
   Trắng/Xám/Đen for anything with almost no saturation. */
function nameColorFromHex(hex) {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));

  if (l < 0.1) return "Đen";
  if (l > 0.95) return "Trắng";
  if (s < 0.08) return "Xám";

  let h;
  if (d === 0) h = 0;
  else if (max === r) h = 60 * (((g - b) / d) % 6);
  else if (max === g) h = 60 * ((b - r) / d + 2);
  else h = 60 * ((r - g) / d + 4);
  if (h < 0) h += 360;

  let base;
  if (h < 12 || h >= 348) base = "Đỏ";
  else if (h < 40) base = "Cam";
  else if (h < 65) base = "Vàng";
  else if (h < 150) base = "Xanh lá";
  else if (h < 185) base = "Ngọc";
  else if (h < 220) base = "Xanh dương";
  else if (h < 255) base = "Chàm";
  else if (h < 290) base = "Tím";
  else if (h < 330) base = "Hồng cánh sen";
  else base = "Hồng";

  if (l > 0.82) return `${base} nhạt`;
  if (l < 0.25) return `${base} đậm`;
  return base;
}

/* Color picker next to the logo: a row of quick preset swatches for anyone
   who just wants "a blue" or "a red", plus a native color-wheel swatch at
   the end for people who want to dial in an exact hex by hand. Both paths
   add straight to the same removable chip list, synced into the hidden
   #colors field so buildPrompt() can fold it into the prompt as an
   optional "Màu sắc mong muốn" line. */
function setupColorPicker() {
  const swatchButton = document.getElementById("colorSwatchButton");
  const swatchPreview = document.getElementById("colorSwatchPreview");
  const presetList = document.getElementById("colorPresetList");
  const chipList = document.getElementById("colorChipList");
  const colorsField = document.getElementById("colors");
  if (!swatchButton || !chipList || !colorsField) return;
  if (chipList.dataset.wired) return;
  chipList.dataset.wired = "true";

  const chips = [];

  // Maps known preset hex codes back to their Vietnamese name, so a chip
  // added from a named preset still reads as "Đỏ · #E53935" instead of
  // just the hex — same clarity as the preset pill it came from. Anything
  // not in this map (a manual color-wheel pick) falls back to
  // nameColorFromHex() further down.
  const presetNames = {};
  if (presetList) {
    presetList.querySelectorAll(".color-preset[data-hex]").forEach((preset) => {
      if (preset.dataset.name) presetNames[preset.dataset.hex.toUpperCase()] = preset.dataset.name;
    });
  }

  /* ---- Custom color-picker popup ----
     A self-drawn saturation/value square + hue strip + RGB fields, with
     OK / Huỷ built right into the same panel. This replaces the native
     <input type="color"> dialog, which has no confirm/cancel of its own
     and can't be reached from outside code to add any. Everything here
     only touches a *pending* HSV/hex value; addColor() (below) is only
     ever called when the person taps OK, and Huỷ (or clicking outside)
     just closes the panel and throws the pending value away. */
  const panel = document.getElementById("colorPickerPanel");
  const svArea = document.getElementById("colorPickerSV");
  const svThumb = document.getElementById("colorPickerSVThumb");
  const hueArea = document.getElementById("colorPickerHue");
  const hueThumb = document.getElementById("colorPickerHueThumb");
  const rInput = document.getElementById("colorPickerR");
  const gInput = document.getElementById("colorPickerG");
  const bInput = document.getElementById("colorPickerB");
  const hexLabel = document.getElementById("colorPickerHex");
  const okBtn = document.getElementById("colorPickerOk");
  const cancelBtn = document.getElementById("colorPickerCancel");

  const hasCustomPicker = panel && svArea && svThumb && hueArea && hueThumb && rInput && gInput && bInput;

  // Only starts showing a solid color on the swatch button once the person
  // has actually confirmed a pick with OK — before that (including on a
  // fresh page load) the button keeps its rainbow "pick a color" icon.
  let hasConfirmedColor = false;
  let lastConfirmedHex = "#7D8CFF";
  let pending = hexToHsv(lastConfirmedHex); // { h: 0-360, s: 0-100, v: 0-100 }

  function setSwatchColor(hex) {
    if (swatchPreview) swatchPreview.style.background = hex;
    else swatchButton.style.background = hex;
  }

  // Clears any inline color so the button falls back to its own CSS
  // background — the rainbow conic-gradient icon.
  function clearSwatchColor() {
    if (swatchPreview) swatchPreview.style.background = "";
    else swatchButton.style.background = "";
  }

  function applySwatchDisplay() {
    if (hasConfirmedColor) setSwatchColor(lastConfirmedHex);
    else clearSwatchColor();
  }

  function pendingHex() {
    const { r, g, b } = hsvToRgb(pending.h, pending.s, pending.v);
    return rgbToHex(r, g, b);
  }

  // Repaints the SV square, both thumbs, the RGB number fields and the
  // hex label from the current `pending` HSV state. Called after every
  // drag step and every manual RGB edit, but never touches the chip list.
  function renderPending() {
    const hex = pendingHex();
    const { r, g, b } = hsvToRgb(pending.h, pending.s, pending.v);

    svArea.style.backgroundColor = `hsl(${pending.h}, 100%, 50%)`;
    svThumb.style.left = `${pending.s}%`;
    svThumb.style.top = `${100 - pending.v}%`;
    hueThumb.style.left = `${(pending.h / 360) * 100}%`;

    rInput.value = r;
    gInput.value = g;
    bInput.value = b;
    if (hexLabel) hexLabel.textContent = hex;

    setSwatchColor(hex);
  }

  function openPanel() {
    if (!hasCustomPicker) return;
    // Moved to <body> once, so a scrollable/clipped ancestor card can
    // never crop part of the panel off (that's what was hiding the OK
    // button before) — position is computed fresh from the button's
    // current screen location every time it opens.
    if (panel.parentElement !== document.body) document.body.appendChild(panel);
    const rect = swatchButton.getBoundingClientRect();
    const panelWidth = 220;
    let left = rect.left;
    if (left + panelWidth > window.innerWidth - 8) left = window.innerWidth - panelWidth - 8;
    if (left < 8) left = 8;
    panel.style.left = `${left}px`;
    panel.style.top = `${rect.bottom + 8}px`;

    pending = hexToHsv(hasConfirmedColor ? lastConfirmedHex : "#7D8CFF");
    renderPending();
    panel.hidden = false;
    swatchButton.setAttribute("aria-expanded", "true");
  }

  function closePanel() {
    if (!hasCustomPicker) return;
    panel.hidden = true;
    swatchButton.setAttribute("aria-expanded", "false");
    applySwatchDisplay();
  }

  if (hasCustomPicker) {
    swatchButton.addEventListener("click", (event) => {
      event.stopPropagation();
      if (panel.hidden) openPanel();
      else closePanel();
    });

    panel.addEventListener("click", (event) => event.stopPropagation());

    // Clicking anywhere outside the panel closes it without confirming —
    // same intent as Huỷ, just via the usual "click away" gesture.
    document.addEventListener("click", () => {
      if (!panel.hidden) closePanel();
    });

    // Dragging inside the saturation/value square updates saturation
    // (x-axis) and value (y-axis) live; nothing is added to the chip
    // list until OK is pressed.
    function handleSvPointer(event) {
      const rect = svArea.getBoundingClientRect();
      const x = Math.min(Math.max(event.clientX - rect.left, 0), rect.width);
      const y = Math.min(Math.max(event.clientY - rect.top, 0), rect.height);
      pending.s = rect.width === 0 ? 0 : (x / rect.width) * 100;
      pending.v = rect.height === 0 ? 0 : 100 - (y / rect.height) * 100;
      renderPending();
    }

    svArea.addEventListener("pointerdown", (event) => {
      svArea.setPointerCapture(event.pointerId);
      handleSvPointer(event);
      const onMove = (moveEvent) => handleSvPointer(moveEvent);
      const onUp = () => {
        svArea.removeEventListener("pointermove", onMove);
        svArea.removeEventListener("pointerup", onUp);
      };
      svArea.addEventListener("pointermove", onMove);
      svArea.addEventListener("pointerup", onUp);
    });

    // Dragging the hue strip rotates the base hue, keeping current
    // saturation/value untouched.
    function handleHuePointer(event) {
      const rect = hueArea.getBoundingClientRect();
      const x = Math.min(Math.max(event.clientX - rect.left, 0), rect.width);
      pending.h = rect.width === 0 ? 0 : (x / rect.width) * 360;
      renderPending();
    }

    hueArea.addEventListener("pointerdown", (event) => {
      hueArea.setPointerCapture(event.pointerId);
      handleHuePointer(event);
      const onMove = (moveEvent) => handleHuePointer(moveEvent);
      const onUp = () => {
        hueArea.removeEventListener("pointermove", onMove);
        hueArea.removeEventListener("pointerup", onUp);
      };
      hueArea.addEventListener("pointermove", onMove);
      hueArea.addEventListener("pointerup", onUp);
    });

    // Typing an exact R/G/B value re-derives hue/saturation/value from
    // it, so the square + strip stay in sync with manual entry too.
    function handleRgbInput() {
      const r = Math.min(255, Math.max(0, Number(rInput.value) || 0));
      const g = Math.min(255, Math.max(0, Number(gInput.value) || 0));
      const b = Math.min(255, Math.max(0, Number(bInput.value) || 0));
      pending = rgbToHsv(r, g, b);
      renderPending();
    }
    [rInput, gInput, bInput].forEach((input) => {
      input.addEventListener("change", handleRgbInput);
    });

    // OK: commit the pending color as a chip, remember it as the new
    // "last confirmed" starting point, close the panel.
    if (okBtn) {
      okBtn.addEventListener("click", (event) => {
        event.stopPropagation();
        const hex = pendingHex();
        addColor(hex);
        lastConfirmedHex = hex;
        hasConfirmedColor = true;
        closePanel();
      });
    }

    // Huỷ: throw away the pending pick, panel closes, nothing added —
    // swatch drops back to the last confirmed color.
    if (cancelBtn) {
      cancelBtn.addEventListener("click", (event) => {
        event.stopPropagation();
        closePanel();
      });
    }
  }

  function syncColorsField() {
    colorsField.value = chips.join(", ");
    colorsField.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function renderChips() {
    chipList.innerHTML = chips
      .map((hex) => {
        const label = `${presetNames[hex] || nameColorFromHex(hex)} · ${hex}`;
        return `
      <span class="color-chip" data-hex="${hex}">
        <span class="color-chip-dot" style="background:${hex}"></span>
        ${label}
        <button type="button" class="color-chip-remove" data-remove="${hex}" aria-label="Xoá màu ${hex}">×</button>
      </span>`;
      })
      .join("");
  }

  function addColor(hex) {
    const normalized = hex.toUpperCase();
    if (chips.includes(normalized)) return;
    chips.push(normalized);
    syncColorsField();
    renderChips();
  }

  if (presetList) {
    presetList.querySelectorAll(".color-preset[data-hex]").forEach((preset) => {
      preset.addEventListener("click", () => addColor(preset.dataset.hex));
    });
  }

  chipList.addEventListener("click", (event) => {
    const hex = event.target?.dataset?.remove;
    if (!hex) return;
    const chipIndex = chips.indexOf(hex);
    if (chipIndex === -1) return;
    chips.splice(chipIndex, 1);
    syncColorsField();
    renderChips();
  });

  // Exposed so a full form reset (new concept) can drop the picker's chip
  // state along with the field it feeds, instead of leaving stale chips.
  chipList.clearColorChips = () => {
    chips.length = 0;
    syncColorsField();
    renderChips();
  };

  // Exposed so the logo upload flow can drop in the colors it auto-extracts
  // from the logo file, through the exact same add-a-chip path as the "+
  // Thêm màu" button (same de-dup, same field sync).
  chipList.addColorChip = addColor;
}

/* Holds the customer's uploaded logo (as a data URL) for the lifetime of the
   current concept. Read by generateImage()/buildImagePrompt() so the AI
   image and its prompt both account for a real logo being layered on top —
   see setupLogoUpload() below for why we never ask the AI to draw the logo
   itself. */
let uploadedLogo = null;

/* Moves/resizes the real-logo overlay preview to match the #logoPosition
   chip and #logoScale slider currently selected. Kept as a plain DOM read
   (not part of collectBrief) since it needs to run on every chip/slider
   change, not only when a prompt is generated. */
function positionLogoOverlay(overlay) {
  const position = fieldValue("logoPosition", DEFAULTS.logoPosition);
  const scale = Number(fieldValue("logoScale", DEFAULTS.logoScale)) || Number(DEFAULTS.logoScale);

  overlay.classList.remove(
    "logo-pos-bottom-left",
    "logo-pos-bottom-right",
    "logo-pos-top-left",
    "logo-pos-top-right"
  );
  overlay.classList.add(`logo-pos-${position}`);
  overlay.style.maxWidth = `${scale}%`;
  overlay.style.maxHeight = `${scale * 1.4}%`;

  const scaleLabel = document.getElementById("logoScaleValue");
  if (scaleLabel) scaleLabel.textContent = `${scale}%`;
}

/* Wires the logo position chips + scale slider once, and keeps the on-
   screen overlay preview in sync whenever either changes — even before an
   image has been generated, so switching corners never looks broken. */
function setupLogoPlacementControls() {
  const positionGroup = document.querySelector('[data-chip-group="logoPosition"]');
  const scaleInput = document.getElementById("logoScale");
  if (positionGroup?.dataset.placementWired && scaleInput?.dataset.placementWired) return;

  const refreshOverlay = () => {
    const fileInput = document.getElementById("logoFileInput");
    if (fileInput?.applyLogoOverlay) fileInput.applyLogoOverlay();
  };

  if (positionGroup && !positionGroup.dataset.placementWired) {
    positionGroup.dataset.placementWired = "true";
    positionGroup.addEventListener("click", refreshOverlay);
  }

  if (scaleInput && !scaleInput.dataset.placementWired) {
    scaleInput.dataset.placementWired = "true";
    scaleInput.addEventListener("input", () => {
      const scaleLabel = document.getElementById("logoScaleValue");
      if (scaleLabel) scaleLabel.textContent = `${scaleInput.value}%`;
      refreshOverlay();
    });
  }
}

function rgbToHex(r, g, b) {
  return (
    "#" +
    [r, g, b]
      .map((value) => Math.max(0, Math.min(255, value)).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

/* HSV <-> RGB/hex helpers for the custom color-picker panel: the SV
   square drags in saturation/value, the strip drags in hue, and the R/G/B
   fields need the reverse conversion — this trio covers every direction
   the panel needs without pulling in an external color library. */
function hsvToRgb(h, s, v) {
  s /= 100;
  v /= 100;
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  };
}

function rgbToHsv(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;
  return { h, s, v };
}

function hexToHsv(hex) {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return rgbToHsv(r, g, b);
}

/* Samples a small canvas render of the logo and returns its most common
   colors as hex strings. Near-white/near-black pixels are skipped since most
   logo files are dominated by transparent or plain background, not the
   brand's actual accent colors; quantizing to 24-unit buckets groups near-
   identical shades (anti-aliased edges) into one result instead of dozens. */
function extractDominantColorsFromImage(imgEl, maxColors = 3) {
  const size = 48;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return [];

  ctx.drawImage(imgEl, 0, 0, size, size);

  let pixels;
  try {
    pixels = ctx.getImageData(0, 0, size, size).data;
  } catch (error) {
    // Shouldn't happen for a same-origin data: URL, but fail quietly rather
    // than block the rest of the upload flow if a browser disagrees.
    return [];
  }

  const buckets = new Map();
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b, a] = [pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]];
    if (a < 128) continue;
    const brightness = (r + g + b) / 3;
    if (brightness > 245 || brightness < 12) continue;
    const key = `${Math.round(r / 24) * 24},${Math.round(g / 24) * 24},${Math.round(b / 24) * 24}`;
    buckets.set(key, (buckets.get(key) || 0) + 1);
  }

  return [...buckets.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxColors)
    .map(([key]) => {
      const [r, g, b] = key.split(",").map(Number);
      return rgbToHex(r, g, b);
    });
}

/* Turns a file name like "lumin-studio_logo_final.png" into a starting guess
   "Lumin Studio Final" for the brand field — never overwrites text the
   person already typed, just saves a little typing when the field is
   empty. */
function guessBrandNameFromFileName(fileName) {
  return fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .replace(/\blogo\b/gi, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/* Logo upload under the "brand" field. Deliberately does NOT try to feed the
   logo into the AI image generator — text-to-image models routinely mangle
   real logos/wordmarks, so asking the AI to redraw one is worse than not
   having a logo at all. Instead: (1) the logo's own dominant colors are
   auto-added to the color picker so a customer who only has a logo file
   still gets a usable palette without picking colors by hand, and (2) once
   a banner is generated, the real logo file is layered on top of it (see
   generateImage()) — the prompt just asks the AI to leave that corner
   empty. */
function setupLogoUpload() {
  const fileInput = document.getElementById("logoFileInput");
  const uploadBtn = document.getElementById("logoUploadBtn");
  const previewWrap = document.getElementById("logoPreviewWrap");
  const previewImg = document.getElementById("logoPreviewImg");
  const removeBtn = document.getElementById("logoRemoveBtn");
  const brandField = document.getElementById("brand");
  if (!fileInput || !uploadBtn || !previewWrap || !previewImg || !removeBtn || !brandField) return;
  if (fileInput.dataset.wired) return;
  fileInput.dataset.wired = "true";

  function applyOverlayToGeneratedImage() {
    const overlay = document.getElementById("logoOverlayImg");
    if (!overlay) return;
    const generated = document.getElementById("generatedImage");
    if (uploadedLogo && generated && !generated.hidden) {
      overlay.src = uploadedLogo.dataUrl;
      overlay.hidden = false;
      positionLogoOverlay(overlay);
    } else {
      overlay.hidden = true;
    }
    const downloadBtn = document.getElementById("downloadWithLogoBtn");
    if (downloadBtn) downloadBtn.hidden = overlay.hidden;
  }

  function handleFile(file) {
    if (!file || !file.type.startsWith("image/")) return;

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      previewImg.src = dataUrl;
      previewImg.onload = () => {
        uploadedLogo = { dataUrl };
        uploadBtn.hidden = true;
        previewWrap.hidden = false;
        applyOverlayToGeneratedImage();

        const extracted = extractDominantColorsFromImage(previewImg);
        const chipList = document.getElementById("colorChipList");
        if (chipList?.addColorChip) extracted.forEach((hex) => chipList.addColorChip(hex));

        if (!brandField.value.trim()) {
          const guess = guessBrandNameFromFileName(file.name);
          if (guess) brandField.value = guess;
        }

        const toast = document.getElementById("toast");
        if (toast && extracted.length) {
          showToastOn(toast, `Đã tự động lấy ${extracted.length} màu chủ đạo từ logo.`, 2400);
        }
      };
    };
    reader.readAsDataURL(file);
  }

  uploadBtn.addEventListener("click", () => fileInput.click());
  previewImg.addEventListener("click", () => fileInput.click());

  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    if (file) handleFile(file);
  });

  removeBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    uploadedLogo = null;
    fileInput.value = "";
    previewWrap.hidden = true;
    uploadBtn.hidden = false;
    applyOverlayToGeneratedImage();
  });

  // Exposed so a full form reset (new concept) also drops the uploaded
  // logo, instead of carrying it into a brief it no longer belongs to.
  fileInput.clearUploadedLogo = () => {
    uploadedLogo = null;
    fileInput.value = "";
    previewWrap.hidden = true;
    uploadBtn.hidden = false;
    applyOverlayToGeneratedImage();
  };

  // Exposed so generateImage() can show/hide the overlay once a new banner
  // finishes rendering, without this function needing to know about it.
  fileInput.applyLogoOverlay = applyOverlayToGeneratedImage;
}

/* ==========================================================================
   CHIP SELECTORS
   Generic single/multi-select pill groups (size, layout, audience, goal,
   cta, styleTags, logoPosition) so the customer picks instead of typing.
   Each group is a <div class="chip-group" data-chip-group="fieldId"> full
   of <button class="chip-option" data-value="..."> chips, syncing straight
   into the existing hidden <input id="fieldId"> — so collectBrief() and
   buildPrompt() need no separate code path for chip-driven vs typed
   fields. One shared handler keeps this cheap to run and cheap to extend.
   ========================================================================== */
function setupChipGroups() {
  document.querySelectorAll(".chip-group[data-chip-group]").forEach((group) => {
    const name = group.dataset.chipGroup;
    const hiddenInput = document.getElementById(name);
    if (!hiddenInput) return;

    const mode = group.dataset.mode || "single";
    // "+ Khác" trigger (if this group has one) stays fixed at the end of the
    // group; custom chips the customer types get inserted just before it.
    const trigger = group.querySelector(".chip-custom[data-custom-trigger]");

    // "Đặt logo góc nào" uses its own .chip-corner markup (small squares,
    // no text) instead of the default .chip-option pill — include it here
    // too, or these buttons never get a click handler, never gain the
    // .active state, and never write into the hidden #logoPosition field.
    const presetChips = () =>
      Array.from(group.querySelectorAll(".chip-option:not(.chip-custom), .chip-corner"));

    const syncField = () => {
      const activeValues = presetChips()
        .filter((chip) => chip.classList.contains("active"))
        .map((chip) => chip.dataset.value)
        .filter((value) => value !== "");
      hiddenInput.value = activeValues.join(", ");
      hiddenInput.dispatchEvent(new Event("input", { bubbles: true }));
    };

    const selectSingle = (chip) => {
      presetChips().forEach((other) => other.classList.toggle("active", other === chip));
    };

    const wireChip = (chip) => {
      chip.addEventListener("click", () => {
        if (mode === "single") {
          selectSingle(chip);
        } else {
          chip.classList.toggle("active");
        }
        syncField();
      });
    };

    // Turns a typed value into a real chip (pill with a × to remove),
    // inserted right before the "+ Khác" trigger so it reads like any
    // other option and participates in the same single/multi select logic.
    const addCustomChip = (value) => {
      if (mode === "single") {
        presetChips().forEach((chip) => chip.classList.remove("active"));
      }
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip-option chip-custom-value active";
      chip.dataset.value = value;
      chip.innerHTML = `<span class="chip-custom-text"></span><span class="chip-remove" aria-label="Xoá">×</span>`;
      chip.querySelector(".chip-custom-text").textContent = value;
      chip.addEventListener("click", (event) => {
        if (event.target.closest(".chip-remove")) {
          chip.remove();
          syncField();
          return;
        }
        if (mode === "single") {
          selectSingle(chip);
        } else {
          chip.classList.toggle("active");
        }
        syncField();
      });
      trigger.insertAdjacentElement("beforebegin", chip);
      syncField();
    };

    // Swaps the "+ Khác" button for a small inline text input; committing
    // (Enter or blur) turns non-empty text into a chip and restores the
    // button, so the group never needs a separate textarea for one-offs.
    const wireCustomTrigger = () => {
      trigger.addEventListener("click", () => {
        const input = document.createElement("input");
        input.type = "text";
        input.className = "chip-custom-input";
        input.placeholder = trigger.dataset.placeholder || "Nhập nội dung...";
        trigger.replaceWith(input);
        input.focus();

        let committed = false;
        const commit = () => {
          if (committed) return;
          committed = true;
          const value = input.value.trim();
          input.replaceWith(trigger);
          if (value) addCustomChip(value);
        };

        input.addEventListener("keydown", (event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
          } else if (event.key === "Escape") {
            committed = true;
            input.replaceWith(trigger);
          }
        });
        input.addEventListener("blur", commit);
      });
    };

    // Exposed so resetBannerFormForNewConcept() can put each group back to
    // its default chip (first chip for single-select, none for
    // multi-select) instead of leaving a stale pick behind.
    group.resetChipGroup = () => {
      group.querySelectorAll(".chip-custom-value").forEach((chip) => chip.remove());
      presetChips().forEach((chip, index) => {
        chip.classList.toggle("active", mode === "single" && index === 0);
      });
      syncField();
    };

    if (group.dataset.wired) return;
    group.dataset.wired = "true";

    presetChips().forEach(wireChip);
    if (trigger) wireCustomTrigger();

    group.resetChipGroup();
  });
}

/* Wires up the brief form's buttons (Generate / Generate Image / Copy) once.
   Shared by the standalone banner.html page and the homepage popup — both
   render a form with the same field ids, so the same listeners work for
   either, driven by whatever activeBannerType currently is. */
function wireBannerFormControls() {
  const form = document.getElementById("bannerForm");
  if (!form) return;

  setupChipGroups();
  setupColorPicker();
  setupLogoUpload();
  setupLogoPlacementControls();
  setupPromptModes();

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    generatePrompt();
  });

  const generateButton = document.getElementById("generateBtn");
  const generateImageButton = document.getElementById("generateImageBtn");
  const copyButton = document.getElementById("copyBtn");
  const previewCopyButton = document.getElementById("previewCopyBtn");

  if (generateButton) {
    generateButton.addEventListener("click", generatePrompt);
  }

  if (generateImageButton) {
    generateImageButton.addEventListener("click", generateImage);
  }

  if (copyButton) {
    copyButton.addEventListener("click", copyPrompt);
  }

  if (previewCopyButton) {
    previewCopyButton.addEventListener("click", copyPrompt);
  }
}


function prefillBannerFormFromCreativeBrief() {
  const brief = getCreativeBrief();
  if (!brief) return;

  // The Creative Starter form (top of the homepage) still separates message /
  // audience / goal — fold them into the single "message" field the brief
  // form now uses, so a customer coming from that starter loses no context.
  const combinedMessage = [
    brief.message,
    brief.audience ? `Đối tượng: ${brief.audience}` : "",
    brief.goal ? `Mục tiêu: ${brief.goal}` : ""
  ].filter(Boolean).join("\n");

  const fields = {
    brand: brief.brand,
    product: brief.product,
    message: combinedMessage,
    additional: brief.additional
  };

  Object.entries(fields).forEach(([id, value]) => {
    const element = document.getElementById(id);
    if (element && value) {
      element.value = value;
    }
  });
}

function buildBlankPromptTemplate(type) {
  return buildPrompt(type, { ...DEFAULTS }, false);
}

/* A banner card always starts a fresh concept. Stored Creative Starter data is
   kept for its own workflow, but is not copied into a newly opened concept. */
function resetBannerFormForNewConcept() {
  const form = document.getElementById("bannerForm");
  if (form) form.reset();

  ["brand", "product", "message", "additional", "colors"].forEach((id) => {
    const field = document.getElementById(id);
    if (field) field.value = "";
  });

  document.querySelectorAll(".chip-group[data-chip-group]").forEach((group) => {
    if (group.resetChipGroup) group.resetChipGroup();
  });

  const logoScaleInput = document.getElementById("logoScale");
  if (logoScaleInput) {
    logoScaleInput.value = DEFAULTS.logoScale;
    const scaleLabel = document.getElementById("logoScaleValue");
    if (scaleLabel) scaleLabel.textContent = `${DEFAULTS.logoScale}%`;
  }

  const colorChipList = document.getElementById("colorChipList");
  if (colorChipList?.clearColorChips) colorChipList.clearColorChips();

  const logoFileInput = document.getElementById("logoFileInput");
  if (logoFileInput?.clearUploadedLogo) logoFileInput.clearUploadedLogo();

  const creativeNote = document.getElementById("creativeInputNote");
  if (creativeNote) creativeNote.hidden = true;

  const output = document.getElementById("promptOutput");
  if (output) {
    const templatePrompt = buildBlankPromptTemplate(getActiveBannerType());
    output.textContent = templatePrompt;
    output.dataset.templatePrompt = templatePrompt;
    delete output.dataset.fullPrompt;
  }

  setActivePromptMode("full");
  document.querySelectorAll(".prompt-mode-tab").forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.promptMode === "full");
  });
}

function setupDetailPage() {
  setupPromptModes();
  const type = getCurrentType();
  if (!type) return;

  activeBannerType = type;
  setTypeBadge(type);
  wireBannerFormControls();

  const backButton = document.getElementById("backBtn");
  if (backButton) {
    backButton.addEventListener("click", () => {
      window.location.href = "index.html";
    });
  }

  resetBannerFormForNewConcept();
}

/* ==========================================================================
   HOMEPAGE POPUP (quick brief without leaving the page)
   Clicking a banner card opens the same brief form + prompt preview in a
   modal instead of navigating to banner.html. The <a href="banner.html?..">
   links stay in place as a fallback — middle-click / ctrl-click / right-click
   "open in new tab" still works normally and lands on the full page.
   ========================================================================== */

function setupBannerModal() {
  const overlay = document.getElementById("bannerModalOverlay");
  if (!overlay) return;

  wireBannerFormControls();

  const closeBtn = document.getElementById("modalCloseBtn");
  const cards = document.querySelectorAll(".banner-card[data-type]");
  const modalForm = document.getElementById("bannerForm");
  const generateButton = document.getElementById("generateBtn");
  let modalHasUnsavedWork = false;
  let modalPromptExported = false;

  const markModalAsChanged = () => {
    if (overlay.classList.contains("is-open")) modalHasUnsavedWork = true;
  };

  if (modalForm) {
    modalForm.addEventListener("input", markModalAsChanged);
    modalForm.addEventListener("change", markModalAsChanged);
  }

  if (generateButton) {
    generateButton.addEventListener("click", markModalAsChanged);
  }

  document.addEventListener("banner-prompt-exported", () => {
    if (overlay.classList.contains("is-open")) modalPromptExported = true;
  });

  function resetImagePreview() {
    const imageEl = document.getElementById("generatedImage");
    const openImageLink = document.getElementById("openImageLink");
    const status = document.getElementById("imageStatus");

    if (imageEl) {
      imageEl.hidden = true;
      imageEl.removeAttribute("src");
    }
    if (openImageLink) {
      openImageLink.hidden = true;
    }
    if (status) {
      status.textContent = "Nhấn Generate Image để tạo hình từ brief hiện tại.";
    }
  }

  function openModal(type) {
    if (!BANNER_LIBRARY[type]) return;

    activeBannerType = type;
    setTypeBadge(type);
    resetBannerFormForNewConcept();
    resetImagePreview();
    modalHasUnsavedWork = false;
    modalPromptExported = false;

    overlay.classList.add("is-open");
    overlay.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
  }

  function closeModal() {
    overlay.classList.remove("is-open");
    overlay.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");
  }

  function requestCloseModal() {
    if (modalHasUnsavedWork && !modalPromptExported) {
      const confirmed = window.confirm(
        "Bạn có chắc chắn muốn thoát khỏi prompt mẫu? Nội dung chưa lưu hoặc chưa sao chép sẽ bị mất."
      );
      if (!confirmed) return;
    }

    closeModal();
  }

  cards.forEach((card) => {
    card.addEventListener("click", (event) => {
      // Let modifier-key clicks and middle-clicks behave normally so
      // "open in new tab" still works — only intercept a plain left click.
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.button === 1) {
        return;
      }

      const type = card.dataset.type;
      if (!type) return;

      event.preventDefault();
      openModal(type);
    });
  });

  if (closeBtn) {
    closeBtn.addEventListener("click", requestCloseModal);
  }

  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) {
      requestCloseModal();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && overlay.classList.contains("is-open")) {
      requestCloseModal();
    }
  });
}

function collectBrief() {
  return {
    brand: fieldValue("brand", DEFAULTS.brand),
    product: fieldValue("product", DEFAULTS.product),
    size: fieldValue("size", DEFAULTS.size),
    message: fieldValue("message", DEFAULTS.message),
    colors: fieldValue("colors", DEFAULTS.colors),
    additional: fieldValue("additional", DEFAULTS.additional),
    layout: fieldValue("layout", DEFAULTS.layout),
    audience: fieldValue("audience", DEFAULTS.audience),
    goal: fieldValue("goal", DEFAULTS.goal),
    cta: fieldValue("cta", DEFAULTS.cta),
    styleTags: fieldValue("styleTags", DEFAULTS.styleTags),
    logoPosition: fieldValue("logoPosition", DEFAULTS.logoPosition),
    logoScale: fieldValue("logoScale", DEFAULTS.logoScale)
  };
}

/* Folds the "Đối tượng" / "Mục tiêu" chip picks into the campaign message,
   the same shape the message field already used when audience/goal were
   free-typed — so buildPrompt() needs only one combined string. */
function combinedCampaignMessage(brief) {
  const lines = [brief.message || DEFAULTS.message];
  if (brief.audience) lines.push(`Đối tượng: ${brief.audience}`);
  if (brief.goal) lines.push(`Mục tiêu: ${brief.goal}`);
  return lines.join("\n");
}

function buildPrompt(type, brief, includeCreativeInput = true) {
  const typeInfo = BANNER_LIBRARY[type];
  const creativeInput = includeCreativeInput ? getStoredCreativeInput() : "";

  const creativeInputSection = creativeInput
    ? `

CUSTOM CREATIVE INPUT (FROM AI CREATIVE STARTER)
This is the customer's own creative input. Treat it as a primary creative
direction alongside the Master Creative Framework and the banner-specific
art direction below. Where it conflicts with defaults, this input wins.
${creativeInput}`
    : "";

  // "additional" carries any genuinely free-form notes; style tags, CTA and
  // color chips (all picked, not typed) are appended as extra lines so
  // nothing gets lost even though most of this is no longer free text.
  const notesAndStyle = [
    brief.additional,
    brief.styleTags ? `Phong cách mong muốn: ${brief.styleTags}` : "",
    brief.cta ? `CTA: "${brief.cta}"` : "",
    brief.colors ? `Màu sắc mong muốn: ${brief.colors}` : ""
  ].filter(Boolean).join("\n") || "Không có ghi chú thêm — hãy tự do sáng tạo phong cách phù hợp nhất với brand và sản phẩm.";

  const layoutInstruction = brief.layout && LAYOUT_INSTRUCTIONS[brief.layout];

  return `AI BANNER PRODUCTION PROMPT 10/10

BRAND
${brief.brand}

PRODUCT
${brief.product}

CANVAS SIZE
${brief.size}

CAMPAIGN MESSAGE (bao gồm đối tượng khách hàng & mục tiêu banner)
${combinedCampaignMessage(brief)}

BANNER TYPE
${typeInfo.name}
${creativeInputSection}

STYLE, COLOR & ADDITIONAL NOTES
${notesAndStyle}

CORE OBJECTIVE
Create one premium banner key visual that is distinctive, conversion-focused, and immediately understandable at first glance.

THINKING FRAMEWORK
1. Analyze brand personality, target audience, campaign goal, and product character from the campaign message above.
2. Build one strong BIG IDEA that can be seen instantly.
3. Choose composition based on concept, not template.
4. Keep storytelling clear and commercially realistic.

ART DIRECTION BY BANNER TYPE
${typeInfo.prompt}

VISUAL CONCEPT
Build a refined, modern, premium banner scene with a strong hero focus, controlled styling, and clear communication intent.

COMPOSITION
${layoutInstruction ? `Ưu tiên bố cục do khách hàng chọn: ${layoutInstruction}. ` : ""}Use a concept-driven layout. Balance hero object, support elements, typography zones, and negative space intelligently. Avoid default left-text right-product layouts unless strategically justified.

LIGHTING
Use cinematic controlled lighting to create depth, texture, and premium material realism.

CAMERA ANGLE
Select the most compelling perspective to maximize desirability and readability.

DEPTH
Create deliberate foreground, middle ground, and background layers with scale and occlusion.

TYPOGRAPHY
Use typography that supports hierarchy and never blocks hero product details.

VISUAL HIERARCHY
Hero Visual -> Main Message -> Supporting Information/USP -> CTA.

TECHNICAL OUTPUT REQUIREMENTS
1. Resolution must strictly match ${brief.size}.
2. Keep key visual elements inside center 80 percent safe area.
3. Commercial ad quality, high detail, realistic textures, clean edges.
4. No watermark, no random logo, no gibberish text artifacts.
5. Keep composition crop-safe for multi-platform adaptation.

TEXT POLICY
Use Mode A by default: no text rendered into the image, reserve clean text zones for post-production.
If text rendering is required, apply Mode B:
1. Headline max 12 words.
2. CTA max 3 words.
3. Language: Vietnamese.
4. Typography must remain fully legible.

NEGATIVE CONSTRAINTS
Avoid: blurry image, low resolution, overexposed highlights, muddy shadows, distorted product shape, duplicated products, broken perspective, excessive glow, heavy particle clutter, chaotic background, unreadable typography, watermark, irrelevant objects.

PLATFORM VARIANTS
Preserve the same concept while staying crop-safe for:
1. 1200 x 628
2. 1080 x 1080
3. 1080 x 1350

FINAL DESIGN INSTRUCTION
Design a premium ${typeInfo.name} banner for ${brief.brand}, featuring ${brief.product}, communicating ${brief.message}. Style & notes: ${notesAndStyle}. Deliver a production-ready agency-grade key visual.

MASTER CREATIVE FRAMEWORK
${MASTER_PROMPT}`;
}

function generatePrompt() {
  const type = getActiveBannerType();

  if (!type) {
    return;
  }

  const brief = collectBrief();

  saveCreativeBrief({
    ...(getCreativeBrief() || {}),
    ...brief,
    updatedAt: Date.now()
  });

  const output = document.getElementById("promptOutput");
  if (output) {
    const fullPrompt = buildPrompt(type, brief);
    output.dataset.fullPrompt = fullPrompt;
    output.textContent = fullPrompt;
    setActivePromptMode("full");
    document.querySelectorAll(".prompt-mode-tab").forEach((tab) => {
      tab.classList.toggle("active", tab.dataset.promptMode === "full");
    });
  }

  setCreativeInputNote();

  const toast = document.getElementById("toast");
  showToastOn(toast, "Prompt generated successfully.", 1800);
}

// Appended to the AI image prompt when a logo has been uploaded, so the
// generated banner leaves that corner empty instead of the AI attempting
// (and near-guaranteed to fail at) drawing the brand's actual logo.
function logoSpaceClause(position = DEFAULTS.logoPosition) {
  if (!uploadedLogo) return "";
  const corner = LOGO_CORNER_LABELS[position] || LOGO_CORNER_LABELS[DEFAULTS.logoPosition];
  return ` Leave the ${corner} clean and empty, no text, no icon, no logo drawn there — a real brand logo will be placed there afterward.`;
}

function buildImagePrompt(type, brief) {
  const typeInfo = BANNER_LIBRARY[type];
  const styleNotes = [brief.additional, brief.styleTags, brief.colors ? `colors: ${brief.colors}` : ""].filter(Boolean).join(", ");
  const layoutNote = brief.layout && LAYOUT_INSTRUCTIONS[brief.layout] ? `, ${LAYOUT_INSTRUCTIONS[brief.layout]}` : "";
  const goalNote = brief.goal ? `, mục tiêu ${brief.goal}` : "";

  return `Premium ${typeInfo.name} advertising banner, creative direction for ${brief.brand}, featuring ${brief.product}, message: ${brief.message}${goalNote}${layoutNote}${styleNotes ? `, style: ${styleNotes}` : ""}, cinematic lighting, realistic materials, strong visual hierarchy, commercial quality, no text overlays, no watermark, high detail.${logoSpaceClause(brief.logoPosition)}`;
}

function buildFallbackImagePrompts(type, brief) {
  const typeInfo = BANNER_LIBRARY[type];
  const styleNotes = [brief.additional, brief.styleTags, brief.colors].filter(Boolean).join(", ");
  const layoutNote = brief.layout && LAYOUT_INSTRUCTIONS[brief.layout] ? `, ${LAYOUT_INSTRUCTIONS[brief.layout]}` : "";

  return [
    `${brief.brand} ${typeInfo.name} banner, ${brief.product}${layoutNote}${styleNotes ? `, ${styleNotes}` : ""}, premium ad image, no text, no watermark${logoSpaceClause(brief.logoPosition)}`,
    `${typeInfo.name} product advertising banner, cinematic lighting, premium composition, commercial quality${logoSpaceClause(brief.logoPosition)}`
  ];
}

function preloadImage(url, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const timer = window.setTimeout(() => {
      reject(new Error("Image generation timeout"));
    }, timeoutMs);

    image.onload = () => {
      window.clearTimeout(timer);
      resolve();
    };

    image.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error("Image load failed"));
    };

    image.src = url;
  });
}

async function generateImage() {
  const type = getActiveBannerType();
  if (!type) return;

  const output = document.getElementById("promptOutput");
  if (!output || !output.dataset.fullPrompt) {
    showToastOn(document.getElementById("toast"), "Hãy tạo prompt trước khi tạo hình.", 2400);
    return;
  }

  const brief = collectBrief();

  const imageButton = document.getElementById("generateImageBtn");
  const status = document.getElementById("imageStatus");
  const imageEl = document.getElementById("generatedImage");
  const openImageLink = document.getElementById("openImageLink");
  const logoOverlay = document.getElementById("logoOverlayImg");
  const downloadWithLogoBtn = document.getElementById("downloadWithLogoBtn");

  if (!imageButton || !status || !imageEl || !openImageLink) return;

  const oldLabel = imageButton.textContent;
  imageButton.disabled = true;
  imageButton.textContent = "Generating...";
  status.textContent = "Dang tao hinh... vui long doi 5-20 giay.";
  imageEl.hidden = true;
  openImageLink.hidden = true;
  if (logoOverlay) logoOverlay.hidden = true;
  if (downloadWithLogoBtn) downloadWithLogoBtn.hidden = true;

  try {
    const promptCandidates = [buildImagePrompt(type, brief), ...buildFallbackImagePrompts(type, brief)];
    let imageUrl = "";
    let loaded = false;

    for (let index = 0; index < promptCandidates.length; index += 1) {
      const seed = Date.now() + index;
      const candidateUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(promptCandidates[index])}?width=1536&height=896&seed=${seed}&model=flux&nologo=true`;

      try {
        await preloadImage(candidateUrl, 25000);
        imageUrl = candidateUrl;
        loaded = true;
        break;
      } catch (error) {
        // Try the next, shorter prompt candidate.
      }
    }

    if (!loaded) {
      throw new Error("Image generation failed after retries");
    }

    imageEl.src = imageUrl;
    imageEl.hidden = false;
    openImageLink.href = imageUrl;
    openImageLink.hidden = false;
    status.textContent = "Da tao hinh xong. Ban co the mo full image hoac tao lai de ra version khac.";

    // Layer the customer's real logo on top of the freshly generated banner
    // (the prompt already asked the AI to leave that corner empty for it).
    const logoFileInput = document.getElementById("logoFileInput");
    if (logoFileInput?.applyLogoOverlay) logoFileInput.applyLogoOverlay();
    if (downloadWithLogoBtn) downloadWithLogoBtn.onclick = () => downloadImageWithLogo(imageUrl);

    showToastOn(document.getElementById("toast"), "Image generated successfully.", 2000);
  } catch (error) {
    status.textContent = "Tao hinh that bai. Thu bam lai, doi prompt, hoac kiem tra ket noi mang.";

    showToastOn(document.getElementById("toast"), "Image generation failed.", 2400);
  } finally {
    imageButton.disabled = false;
    imageButton.textContent = oldLabel;
  }
}

/* Best-effort merge of the generated banner + the real logo into one
   downloadable file, drawn on a canvas at the banner's full resolution.
   image.pollinations.ai may or may not send CORS headers permitting canvas
   export — when it doesn't, the merge throws and we fall back to telling
   the person the on-screen preview (which always shows the overlay
   correctly) is their best option instead of silently failing. */
async function downloadImageWithLogo(imageUrl) {
  const toast = document.getElementById("toast");
  if (!uploadedLogo) return;

  try {
    const banner = new Image();
    banner.crossOrigin = "anonymous";
    await new Promise((resolve, reject) => {
      banner.onload = resolve;
      banner.onerror = () => reject(new Error("Banner image load failed"));
      banner.src = imageUrl;
    });

    const logo = new Image();
    await new Promise((resolve, reject) => {
      logo.onload = resolve;
      logo.onerror = () => reject(new Error("Logo image load failed"));
      logo.src = uploadedLogo.dataUrl;
    });

    const canvas = document.createElement("canvas");
    canvas.width = banner.naturalWidth;
    canvas.height = banner.naturalHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(banner, 0, 0);

    const position = fieldValue("logoPosition", DEFAULTS.logoPosition);
    const scalePercent = Number(fieldValue("logoScale", DEFAULTS.logoScale)) || Number(DEFAULTS.logoScale);
    const logoWidth = canvas.width * (scalePercent / 100);
    const logoHeight = logoWidth * (logo.naturalHeight / logo.naturalWidth);
    const paddingX = canvas.width * 0.04;
    const paddingY = canvas.height * 0.05;

    const positions = {
      "bottom-left": [paddingX, canvas.height - logoHeight - paddingY],
      "bottom-right": [canvas.width - logoWidth - paddingX, canvas.height - logoHeight - paddingY],
      "top-left": [paddingX, paddingY],
      "top-right": [canvas.width - logoWidth - paddingX, paddingY]
    };
    const [logoX, logoY] = positions[position] || positions["bottom-left"];
    ctx.drawImage(logo, logoX, logoY, logoWidth, logoHeight);

    const dataUrl = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = "banner-with-logo.png";
    link.click();
  } catch (error) {
    showToastOn(
      toast,
      "Không thể ghép file để tải xuống (giới hạn CORS của dịch vụ tạo ảnh). Bản xem trước ở trên đã có logo — bạn có thể chụp màn hình phần đó.",
      3600
    );
  }
}

async function copyPrompt() {
  const output = document.getElementById("promptOutput");
  if (!output) return;

  const toast = document.getElementById("toast");
  if (!output.dataset.fullPrompt) {
    showToastOn(toast, "Hãy tạo prompt trước khi sao chép.", 2200);
    return;
  }

  try {
    await copyTextToClipboard(output.textContent);
    document.dispatchEvent(new CustomEvent("banner-prompt-exported"));
    showToastOn(toast, "Prompt copied to clipboard.", 2200);
  } catch (error) {
    showToastOn(toast, "Copy failed. Please select the text and copy manually.", 2600);
  }
}

function setupBrandLogoNavigation() {
  const brandBlock = document.querySelector(".brand-block");
  if (!brandBlock) return;

  brandBlock.classList.add("brand-block-clickable");
  brandBlock.setAttribute("role", "button");
  brandBlock.setAttribute("tabindex", "0");
  brandBlock.setAttribute("aria-label", "Về trang chính");

  const goHome = () => {
    window.location.href = "index.html";
  };

  brandBlock.addEventListener("click", goHome);
  brandBlock.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      goHome();
    }
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  const page = document.body.dataset.page;

  setupBrandLogoNavigation();
  setupCreativeStarter();

  if (page === "banner-detail") {
    const loaded = await loadBannerLibrary();

    if (!loaded) {
      const output = document.getElementById("promptOutput");
      if (output) {
        output.textContent =
          "Không thể tải dữ liệu banner (banner-data.json). Hãy chắc chắn bạn đang mở trang qua Live Server (vd: 127.0.0.1:5500) chứ không mở trực tiếp file HTML, và file banner-data.json nằm cùng thư mục với index.html.";
      }
      return;
    }

    setupDetailPage();
  } else if (page === "home") {
    const loaded = await loadBannerLibrary();
    await loadRecommendationLibrary();

    // Keep the existing homepage popup untouched.
    if (loaded) {
      setupBannerModal();
    } else {
      // The banner cards still retain their normal href fallback.
      console.error("banner-data.json failed to load; banner cards will use normal page navigation instead of the popup.");
    }

    const storedBrief = getCreativeBrief();
    const storedRecommendation = getBannerRecommendation();
    if (hasCurrentCreativeAnalysis(storedBrief) && storedRecommendation && loaded) {
      renderBannerRecommendations(storedRecommendation);
    }

    const storedDirection = getCreativeDirection();
    if (hasCurrentCreativeAnalysis(storedBrief) && storedDirection) {
      renderCreativeDirection(storedDirection);
    }

    setupWorkspaceTools();
    setupAdvancedActions();
  }
});