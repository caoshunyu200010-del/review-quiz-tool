const questions = window.QUIZ_DATA.questions;
const storageKey = "review-quiz-tool-v1";

const state = {
  subject: "all",
  section: "all",
  mode: "order",
  listMode: "all",
  currentIndex: 0,
  selected: "",
  pool: [],
  records: loadRecords(),
};

const els = {
  totalCount: document.querySelector("#total-count"),
  subjectFilter: document.querySelector("#subject-filter"),
  sectionFilter: document.querySelector("#section-filter"),
  modeOrder: document.querySelector("#mode-order"),
  modeRandom: document.querySelector("#mode-random"),
  modeWrong: document.querySelector("#mode-wrong"),
  answeredCount: document.querySelector("#answered-count"),
  correctCount: document.querySelector("#correct-count"),
  wrongCount: document.querySelector("#wrong-count"),
  accuracyCount: document.querySelector("#accuracy-count"),
  restartBtn: document.querySelector("#restart-btn"),
  clearBtn: document.querySelector("#clear-btn"),
  crumb: document.querySelector("#crumb"),
  progressText: document.querySelector("#progress-text"),
  progressFill: document.querySelector("#progress-fill"),
  questionType: document.querySelector("#question-type"),
  questionNumber: document.querySelector("#question-number"),
  questionTitle: document.querySelector("#question-title"),
  options: document.querySelector("#options"),
  textAnswerWrap: document.querySelector("#text-answer-wrap"),
  textAnswer: document.querySelector("#text-answer"),
  submitBtn: document.querySelector("#submit-btn"),
  showBtn: document.querySelector("#show-btn"),
  prevBtn: document.querySelector("#prev-btn"),
  nextBtn: document.querySelector("#next-btn"),
  feedback: document.querySelector("#feedback"),
  questionList: document.querySelector("#question-list"),
  listAll: document.querySelector("#list-all"),
  listUnanswered: document.querySelector("#list-unanswered"),
  listWrong: document.querySelector("#list-wrong"),
};

function loadRecords() {
  try {
    return JSON.parse(localStorage.getItem(storageKey)) || {};
  } catch {
    return {};
  }
}

function saveRecords() {
  localStorage.setItem(storageKey, JSON.stringify(state.records));
}

function uniqueBy(items, keyFn) {
  const seen = new Set();
  return items.filter((item) => {
    const key = keyFn(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function initFilters() {
  const subjects = uniqueBy(
    questions.map((q) => ({ key: q.subject, title: q.subjectTitle })),
    (item) => item.key,
  );
  els.subjectFilter.innerHTML = [
    `<option value="all">全部科目</option>`,
    ...subjects.map((s) => `<option value="${s.key}">${s.title}</option>`),
  ].join("");
  refreshSectionFilter();
}

function refreshSectionFilter() {
  const source = questions.filter((q) => state.subject === "all" || q.subject === state.subject);
  const sections = uniqueBy(
    source.map((q) => ({ key: q.section, title: q.section })),
    (item) => item.key,
  );
  els.sectionFilter.innerHTML = [
    `<option value="all">全部题型</option>`,
    ...sections.map((s) => `<option value="${escapeAttr(s.key)}">${s.title}</option>`),
  ].join("");
  if (!sections.some((s) => s.key === state.section)) {
    state.section = "all";
  }
  els.sectionFilter.value = state.section;
}

function escapeAttr(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll('"', "&quot;");
}

function filteredQuestions() {
  return questions.filter((q) => {
    const subjectMatch = state.subject === "all" || q.subject === state.subject;
    const sectionMatch = state.section === "all" || q.section === state.section;
    const wrongMatch = state.mode !== "wrong" || state.records[q.id]?.wrong;
    return subjectMatch && sectionMatch && wrongMatch;
  });
}

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function rebuildPool(keepCurrent = false) {
  const currentId = state.pool[state.currentIndex]?.id;
  const base = filteredQuestions();
  state.pool = state.mode === "random" ? shuffle(base) : base;
  if (keepCurrent && currentId) {
    const nextIndex = state.pool.findIndex((q) => q.id === currentId);
    state.currentIndex = Math.max(0, nextIndex);
  } else {
    state.currentIndex = 0;
  }
  state.selected = "";
  render();
}

function currentQuestion() {
  return state.pool[state.currentIndex];
}

function questionKindLabel(q) {
  if (!q) return "题型";
  if (q.kind === "choice") return "单项选择";
  if (q.kind === "judge") return "判断改错";
  if (q.kind === "blank") return "填空";
  return q.section.replace(/^[一二三四五六七八九十]+、/, "");
}

function normalizeAnswer(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, "")
    .replace(/[。．.]+$/g, "")
    .toLowerCase();
}

function isAutoGradable(q) {
  return q.kind === "choice" || q.kind === "judge" || q.kind === "blank";
}

function checkTextAnswer(q, value) {
  const answer = normalizeAnswer(q.answer);
  const given = normalizeAnswer(value);
  if (!given) return false;
  if (q.kind === "blank") return answer === given;
  if (q.kind === "judge") {
    const expected = answer.startsWith("√") || answer.startsWith("对") ? "true" : "false";
    const normalizedGiven = ["√", "对", "正确", "true"].includes(given)
      ? "true"
      : ["×", "错", "错误", "false"].includes(given)
        ? "false"
        : given;
    return expected === normalizedGiven;
  }
  return answer === given;
}

function setRecord(q, patch) {
  const previous = state.records[q.id] || {};
  state.records[q.id] = {
    ...previous,
    ...patch,
    answered: patch.answered ?? true,
    updatedAt: Date.now(),
  };
  saveRecords();
}

function render() {
  els.totalCount.textContent = `共 ${questions.length} 题`;
  renderModeButtons();
  renderStats();
  renderQuestion();
  renderList();
}

function renderModeButtons() {
  [
    [els.modeOrder, "order"],
    [els.modeRandom, "random"],
    [els.modeWrong, "wrong"],
  ].forEach(([button, mode]) => button.classList.toggle("active", state.mode === mode));
  [
    [els.listAll, "all"],
    [els.listUnanswered, "unanswered"],
    [els.listWrong, "wrong"],
  ].forEach(([button, mode]) => button.classList.toggle("active", state.listMode === mode));
}

function renderStats() {
  const visibleIds = new Set(filteredQuestions().map((q) => q.id));
  const visibleRecords = Object.entries(state.records)
    .filter(([id]) => visibleIds.has(id))
    .map(([, record]) => record);
  const answered = visibleRecords.filter((record) => record.answered).length;
  const correct = visibleRecords.filter((record) => record.correct).length;
  const wrong = visibleRecords.filter((record) => record.wrong).length;
  const accuracy = answered ? Math.round((correct / answered) * 100) : 0;
  els.answeredCount.textContent = String(answered);
  els.correctCount.textContent = String(correct);
  els.wrongCount.textContent = String(wrong);
  els.accuracyCount.textContent = `${accuracy}%`;
}

function renderQuestion() {
  const q = currentQuestion();
  const total = state.pool.length;
  els.progressText.textContent = total ? `${state.currentIndex + 1} / ${total}` : "0 / 0";
  els.progressFill.style.width = total ? `${((state.currentIndex + 1) / total) * 100}%` : "0%";

  if (!q) {
    els.crumb.textContent = "当前范围没有题目";
    els.questionType.textContent = "空";
    els.questionNumber.textContent = "第 0 题";
    els.questionTitle.textContent = state.mode === "wrong" ? "当前筛选范围暂无错题。" : "当前筛选范围暂无题目。";
    els.options.innerHTML = "";
    els.textAnswerWrap.hidden = true;
    els.feedback.hidden = true;
    els.submitBtn.disabled = true;
    els.showBtn.disabled = true;
    return;
  }

  els.submitBtn.disabled = false;
  els.showBtn.disabled = false;
  els.crumb.textContent = `${q.subjectTitle} / ${q.section}`;
  els.questionType.textContent = questionKindLabel(q);
  els.questionNumber.textContent = `第 ${q.number} 题`;
  els.questionTitle.textContent = q.question;
  els.textAnswer.value = "";
  els.feedback.hidden = true;
  els.feedback.className = "feedback";

  if (q.kind === "choice") {
    els.textAnswerWrap.hidden = true;
    els.options.innerHTML = q.options
      .map(
        (option) => `
          <button class="option" type="button" data-option="${option.key}">
            <span class="option-key">${option.key}</span>
            <span class="option-text">${option.text}</span>
          </button>
        `,
      )
      .join("");
  } else {
    els.options.innerHTML = "";
    els.textAnswerWrap.hidden = false;
    els.textAnswer.placeholder =
      q.kind === "judge" ? "输入 √ / ×，或写下改错内容。" : "写下答案后提交，也可以直接看参考答案。";
  }

  const record = state.records[q.id];
  if (record?.revealed) {
    showFeedback(record.correct ? "good" : record.wrong ? "bad" : "", answerHtml(q, record.given), false);
    markRenderedChoice(q, record.given);
  }
}

function answerHtml(q, given = "") {
  const givenLine = given ? `<div>你的答案：${escapeHtml(given)}</div>` : "";
  return `${givenLine}<div class="answer-line">参考答案：${escapeHtml(q.answer || "无")}</div>`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\n", "<br>");
}

function showFeedback(kind, html, includeSelfCheck) {
  els.feedback.hidden = false;
  els.feedback.className = `feedback ${kind || ""}`.trim();
  els.feedback.innerHTML = html;
  if (includeSelfCheck) {
    const controls = document.createElement("div");
    controls.className = "self-check";
    controls.innerHTML = `
      <button class="mark-correct" type="button">我答对了</button>
      <button class="mark-wrong" type="button">我答错了</button>
    `;
    controls.querySelector(".mark-correct").addEventListener("click", () => markSelf(true));
    controls.querySelector(".mark-wrong").addEventListener("click", () => markSelf(false));
    els.feedback.append(controls);
  }
}

function markRenderedChoice(q, given) {
  if (q.kind !== "choice") return;
  els.options.querySelectorAll(".option").forEach((button) => {
    const key = button.dataset.option;
    button.classList.toggle("selected", key === given);
    button.classList.toggle("correct", key === q.answer);
    button.classList.toggle("wrong", Boolean(given && key === given && key !== q.answer));
  });
}

function submitCurrent() {
  const q = currentQuestion();
  if (!q) return;

  if (q.kind === "choice") {
    if (!state.selected) {
      showFeedback("", "先选一个选项再提交。", false);
      return;
    }
    const correct = state.selected === q.answer;
    setRecord(q, {
      given: state.selected,
      correct,
      wrong: !correct,
      revealed: true,
    });
    markRenderedChoice(q, state.selected);
    showFeedback(correct ? "good" : "bad", answerHtml(q, state.selected), false);
  } else if (isAutoGradable(q)) {
    const given = els.textAnswer.value.trim();
    const correct = checkTextAnswer(q, given);
    setRecord(q, {
      given,
      correct,
      wrong: !correct,
      revealed: true,
    });
    showFeedback(correct ? "good" : "bad", answerHtml(q, given), false);
  } else {
    const given = els.textAnswer.value.trim();
    setRecord(q, {
      given,
      correct: false,
      wrong: false,
      revealed: true,
    });
    showFeedback("", answerHtml(q, given), true);
  }
  renderStats();
  renderList();
}

function revealCurrent() {
  const q = currentQuestion();
  if (!q) return;
  const given = q.kind === "choice" ? state.selected : els.textAnswer.value.trim();
  setRecord(q, {
    given,
    correct: false,
    wrong: false,
    revealed: true,
  });
  markRenderedChoice(q, given);
  showFeedback("", answerHtml(q, given), q.kind === "written");
  renderStats();
  renderList();
}

function markSelf(correct) {
  const q = currentQuestion();
  if (!q) return;
  const given = state.records[q.id]?.given || els.textAnswer.value.trim();
  setRecord(q, {
    given,
    correct,
    wrong: !correct,
    revealed: true,
  });
  showFeedback(correct ? "good" : "bad", answerHtml(q, given), false);
  renderStats();
  renderList();
}

function renderList() {
  const q = currentQuestion();
  let list = state.pool;
  if (state.listMode === "unanswered") {
    list = list.filter((item) => !state.records[item.id]?.answered);
  } else if (state.listMode === "wrong") {
    list = list.filter((item) => state.records[item.id]?.wrong);
  }

  if (!list.length) {
    els.questionList.innerHTML = `<div class="empty-state">这个列表现在是空的。</div>`;
    return;
  }

  els.questionList.innerHTML = list
    .map((item) => {
      const realIndex = state.pool.findIndex((poolItem) => poolItem.id === item.id);
      const record = state.records[item.id] || {};
      const classes = [
        "question-chip",
        q?.id === item.id ? "current" : "",
        record.answered ? "done" : "",
        record.wrong ? "wrong" : "",
      ]
        .filter(Boolean)
        .join(" ");
      return `<button class="${classes}" type="button" data-index="${realIndex}">${item.number}</button>`;
    })
    .join("");
}

function move(delta) {
  if (!state.pool.length) return;
  state.currentIndex = Math.min(Math.max(state.currentIndex + delta, 0), state.pool.length - 1);
  state.selected = "";
  render();
}

function setMode(mode) {
  state.mode = mode;
  rebuildPool(false);
}

els.subjectFilter.addEventListener("change", (event) => {
  state.subject = event.target.value;
  refreshSectionFilter();
  rebuildPool(false);
});

els.sectionFilter.addEventListener("change", (event) => {
  state.section = event.target.value;
  rebuildPool(false);
});

els.modeOrder.addEventListener("click", () => setMode("order"));
els.modeRandom.addEventListener("click", () => setMode("random"));
els.modeWrong.addEventListener("click", () => setMode("wrong"));

els.options.addEventListener("click", (event) => {
  const button = event.target.closest(".option");
  if (!button) return;
  state.selected = button.dataset.option;
  els.options.querySelectorAll(".option").forEach((option) => option.classList.remove("selected"));
  button.classList.add("selected");
});

els.submitBtn.addEventListener("click", submitCurrent);
els.showBtn.addEventListener("click", revealCurrent);
els.prevBtn.addEventListener("click", () => move(-1));
els.nextBtn.addEventListener("click", () => move(1));

els.restartBtn.addEventListener("click", () => rebuildPool(false));
els.clearBtn.addEventListener("click", () => {
  if (!confirm("确定清空所有答题记录和错题标记吗？")) return;
  state.records = {};
  saveRecords();
  rebuildPool(true);
});

els.listAll.addEventListener("click", () => {
  state.listMode = "all";
  render();
});
els.listUnanswered.addEventListener("click", () => {
  state.listMode = "unanswered";
  render();
});
els.listWrong.addEventListener("click", () => {
  state.listMode = "wrong";
  render();
});

els.questionList.addEventListener("click", (event) => {
  const button = event.target.closest(".question-chip");
  if (!button) return;
  state.currentIndex = Number(button.dataset.index);
  state.selected = "";
  render();
});

document.addEventListener("keydown", (event) => {
  if (event.target.matches("textarea, select")) return;
  if (event.key === "ArrowLeft") move(-1);
  if (event.key === "ArrowRight") move(1);
  if (/^[a-dA-D]$/.test(event.key)) {
    const q = currentQuestion();
    if (q?.kind !== "choice") return;
    state.selected = event.key.toUpperCase();
    markRenderedChoice(q, state.selected);
  }
  if (event.key === "Enter") submitCurrent();
});

initFilters();
rebuildPool(false);
