/**
 * JURY SCORING SYSTEM
 * Динамічна форма журі з сліпим оцінюванням
 */

// ==================== STATE ====================
let currentUser = null;
let currentCompetitionId = null;
let currentCriteria = [];
let currentParticipants = [];
let currentParticipantId = null;
let isJury = false;
let isMethodist = false;
let isOrganizer = false;

// ==================== INITIALIZATION ====================
document.addEventListener("DOMContentLoaded", async () => {
  await initializePage();
});

async function initializePage() {
  try {
    // Перевірка авторизації
    currentUser = await checkAuth();
    if (!currentUser) {
      window.location.href = "login.html";
      return;
    }

    // Перевірка ролі (тільки вчителі та методисти)
    if (!["вчитель", "методист"].includes(currentUser.role)) {
      showToast("Доступ лише для вчителів та методистів", "error");
      setTimeout(() => {
        window.location.href = "index.html";
      }, 2000);
      return;
    }

    isMethodist = currentUser.role === "методист";

    // Завантаження компонентів
    await loadHeaderFooter();

    // Завантаження конкурсів
    await loadCompetitions();

    // Налаштування обробників
    setupEventListeners();
  } catch (error) {
    console.error("Помилка ініціалізації:", error);
    showToast("Помилка завантаження сторінки", "error");
  }
}

async function checkAuth() {
  try {
    const response = await fetch("/api/me", {
      credentials: "include",
    });
    if (response.ok) {
      const data = await response.json();
      return data.user || data;
    }
  } catch (error) {
    console.error("Auth check error:", error);
  }
  return null;
}

// ==================== LOAD COMPETITIONS ====================
async function loadCompetitions() {
  const select = document.getElementById("competition-select");

  try {
    const response = await fetch("/api/competitions");
    if (!response.ok) throw new Error("Помилка завантаження");

    const data = await response.json();
    const competitions = data.competitions || data;

    // Фільтруємо конкурси, де користувач може бути суддею
    select.innerHTML = '<option value="">-- Оберіть конкурс --</option>';

    competitions.forEach((comp) => {
      const option = document.createElement("option");
      option.value = comp.id;
      option.textContent = `${comp.title} (${comp.status || "активний"})`;
      select.appendChild(option);
    });
  } catch (error) {
    console.error("Помилка завантаження конкурсів:", error);
    select.innerHTML = '<option value="">Помилка завантаження</option>';
  }
}

// ==================== EVENT LISTENERS ====================
function setupEventListeners() {
  // Вибір конкурсу
  document
    .getElementById("competition-select")
    .addEventListener("change", handleCompetitionSelect);

  // Управління критеріями
  document
    .getElementById("toggle-criteria-form")
    ?.addEventListener("click", toggleCriteriaForm);
  document
    .getElementById("add-criteria-btn")
    ?.addEventListener("click", addCriteriaField);
  document
    .getElementById("criteria-form")
    ?.addEventListener("submit", saveCriteria);
  document
    .getElementById("cancel-criteria-btn")
    ?.addEventListener("click", cancelCriteriaEdit);

  // Оцінювання
  document
    .getElementById("back-to-list")
    ?.addEventListener("click", backToParticipantsList);
  document
    .getElementById("scoring-form")
    ?.addEventListener("submit", submitScores);

  // Результати
  document
    .getElementById("toggle-results")
    ?.addEventListener("click", toggleResults);
}

// ==================== COMPETITION SELECTION ====================
async function handleCompetitionSelect(e) {
  currentCompetitionId = e.target.value;

  if (!currentCompetitionId) {
    hideAllSections();
    return;
  }

  // Перевірка чи користувач є членом журі
  await checkJuryAccess();

  if (!isJury && !isMethodist && !isOrganizer) {
    updateJuryStatus(
      "Ви не є членом журі цього конкурсу. Зверніться до організатора.",
      "error"
    );
    hideAllSections();
    return;
  }

  updateJuryStatus("Ви маєте доступ до оцінювання цього конкурсу", "success");

  // Завантаження даних
  await loadCriteria();
  await loadParticipants();

  // Показуємо секції
  document.getElementById("criteria-management").classList.remove("hidden");
  document.getElementById("participants-section").classList.remove("hidden");
  document.getElementById("results-section").classList.remove("hidden");
}

async function checkJuryAccess() {
  try {
    const response = await fetch(
      `/api/jury/check/${currentCompetitionId}/${currentUser.id}`
    );
    const data = await response.json();

    isJury = data.isJury;
    isMethodist = data.isMethodist;
    isOrganizer = data.isOrganizer;
  } catch (error) {
    console.error("Помилка перевірки доступу:", error);
    isJury = false;
  }
}

function updateJuryStatus(message, type = "info") {
  const statusEl = document.getElementById("jury-status");
  const textEl = document.getElementById("jury-status-text");

  statusEl.classList.remove("hidden", "error", "success");
  if (type === "error") statusEl.classList.add("error");
  if (type === "success") statusEl.classList.add("success");

  textEl.textContent = message;
}

function hideAllSections() {
  document.getElementById("criteria-management").classList.add("hidden");
  document.getElementById("participants-section").classList.add("hidden");
  document.getElementById("scoring-section").classList.add("hidden");
  document.getElementById("results-section").classList.add("hidden");
}

// ==================== CRITERIA MANAGEMENT ====================
async function loadCriteria() {
  try {
    const response = await fetch(
      `/api/competitions/${currentCompetitionId}/criteria`
    );
    const data = await response.json();

    currentCriteria = data.criteria || [];
    displayCriteria();
  } catch (error) {
    console.error("Помилка завантаження критеріїв:", error);
  }
}

function displayCriteria() {
  const container = document.getElementById("criteria-display");

  if (currentCriteria.length === 0) {
    container.innerHTML =
      '<p class="no-criteria-message">Критерії ще не налаштовані. Додайте критерії для оцінювання.</p>';
    return;
  }

  container.innerHTML = currentCriteria
    .map(
      (c, i) => `
    <div class="criteria-card">
      <div class="criteria-card-number">${i + 1}</div>
      <div class="criteria-card-info">
        <div class="criteria-card-name">${escapeHtml(c.name)}</div>
        ${c.description ? `<div class="criteria-card-description">${escapeHtml(c.description)}</div>` : ""}
      </div>
      <div class="criteria-card-max">макс. ${c.max_score}</div>
    </div>
  `
    )
    .join("");
}

function toggleCriteriaForm() {
  const formContainer = document.getElementById("criteria-form-container");
  const display = document.getElementById("criteria-display");
  const isHidden = formContainer.classList.contains("hidden");

  if (isHidden) {
    formContainer.classList.remove("hidden");
    display.classList.add("hidden");
    populateCriteriaForm();
  } else {
    formContainer.classList.add("hidden");
    display.classList.remove("hidden");
  }
}

function populateCriteriaForm() {
  const list = document.getElementById("criteria-list");

  if (currentCriteria.length === 0) {
    list.innerHTML = "";
    addCriteriaField();
    return;
  }

  list.innerHTML = currentCriteria.map((c, i) => createCriteriaFieldHtml(i, c)).join("");
  updateCriteriaNumbers();
}

function addCriteriaField() {
  const list = document.getElementById("criteria-list");
  const index = list.children.length;

  const html = createCriteriaFieldHtml(index);
  list.insertAdjacentHTML("beforeend", html);
  updateCriteriaNumbers();
}

function createCriteriaFieldHtml(index, data = {}) {
  return `
    <div class="criteria-item" data-index="${index}">
      <div class="criteria-item-header">
        <div class="criteria-item-number">${index + 1}</div>
        <button type="button" class="criteria-remove-btn" onclick="removeCriteriaField(this)">
          <i class="fas fa-times"></i>
        </button>
      </div>
      <div class="criteria-fields">
        <div class="form-group full-width">
          <label>Назва критерію *</label>
          <input type="text" class="form-input criteria-name" 
                 value="${escapeHtml(data.name || "")}" 
                 placeholder="напр. Креативність" required>
          <input type="hidden" class="criteria-id" value="${data.id || ""}">
        </div>
        <div class="form-group full-width">
          <label>Опис (необов'язково)</label>
          <input type="text" class="form-input criteria-description" 
                 value="${escapeHtml(data.description || "")}"
                 placeholder="Коротка підказка для судді">
        </div>
        <div class="form-group">
          <label>Максимальний бал *</label>
          <input type="number" class="form-input criteria-max-score" 
                 value="${data.max_score || 10}" 
                 min="1" max="100" required>
        </div>
        <div class="form-group">
          <label>Вага критерію</label>
          <input type="number" class="form-input criteria-weight" 
                 value="${data.weight || 1}" 
                 min="0.1" max="10" step="0.1">
        </div>
      </div>
    </div>
  `;
}

function removeCriteriaField(btn) {
  const item = btn.closest(".criteria-item");
  const list = document.getElementById("criteria-list");

  if (list.children.length > 1) {
    item.remove();
    updateCriteriaNumbers();
  } else {
    showToast("Потрібен хоча б один критерій", "error");
  }
}

function updateCriteriaNumbers() {
  const items = document.querySelectorAll(".criteria-item");
  items.forEach((item, i) => {
    item.dataset.index = i;
    item.querySelector(".criteria-item-number").textContent = i + 1;
  });
}

async function saveCriteria(e) {
  e.preventDefault();

  const items = document.querySelectorAll(".criteria-item");
  const criteria = [];

  items.forEach((item) => {
    const name = item.querySelector(".criteria-name").value.trim();
    const description = item.querySelector(".criteria-description").value.trim();
    const maxScore = parseFloat(item.querySelector(".criteria-max-score").value);
    const weight = parseFloat(item.querySelector(".criteria-weight").value) || 1;
    const id = item.querySelector(".criteria-id").value;

    if (name) {
      criteria.push({
        id: id ? parseInt(id) : null,
        name,
        description,
        max_score: maxScore,
        weight,
      });
    }
  });

  if (criteria.length === 0) {
    showToast("Додайте хоча б один критерій", "error");
    return;
  }

  try {
    const response = await fetch(
      `/api/competitions/${currentCompetitionId}/criteria`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          criteria,
          userId: currentUser.id,
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Помилка збереження");
    }

    currentCriteria = data.criteria;
    displayCriteria();
    cancelCriteriaEdit();
    showToast("Критерії успішно збережено", "success");
  } catch (error) {
    console.error("Помилка збереження критеріїв:", error);
    showToast(error.message, "error");
  }
}

function cancelCriteriaEdit() {
  document.getElementById("criteria-form-container").classList.add("hidden");
  document.getElementById("criteria-display").classList.remove("hidden");
}

// ==================== PARTICIPANTS (BLIND EVALUATION) ====================
async function loadParticipants() {
  const container = document.getElementById("participants-list");
  container.innerHTML = '<p class="loading-message">Завантаження...</p>';

  try {
    const response = await fetch(
      `/api/competitions/${currentCompetitionId}/blind-participants?juryId=${currentUser.id}`
    );
    const data = await response.json();

    currentParticipants = data.participants || [];
    displayParticipants();
  } catch (error) {
    console.error("Помилка завантаження учасників:", error);
    container.innerHTML =
      '<p class="loading-message">Помилка завантаження учасників</p>';
  }
}

function displayParticipants() {
  const container = document.getElementById("participants-list");
  const scoredCount = document.getElementById("scored-count");
  const totalCount = document.getElementById("total-count");

  if (currentParticipants.length === 0) {
    container.innerHTML =
      '<p class="loading-message">Учасників поки немає</p>';
    scoredCount.textContent = "0";
    totalCount.textContent = "0";
    return;
  }

  const scored = currentParticipants.filter(
    (p) =>
      parseInt(p.scores_count) > 0 &&
      parseInt(p.scores_count) >= parseInt(p.total_criteria)
  ).length;

  scoredCount.textContent = scored;
  totalCount.textContent = currentParticipants.length;

  container.innerHTML = currentParticipants
    .map((p) => {
      const isScored =
        parseInt(p.scores_count) > 0 &&
        parseInt(p.scores_count) >= parseInt(p.total_criteria);
      return `
      <div class="participant-card ${isScored ? "scored" : ""}" 
           onclick="selectParticipant(${p.participant_id})"
           data-participant-id="${p.participant_id}">
        <div class="participant-icon">
          <i class="fas ${isScored ? "fa-check" : "fa-file-alt"}"></i>
        </div>
        <div class="participant-info">
          <div class="participant-title">${escapeHtml(p.work_title)}</div>
          <div class="participant-meta">
            ${p.document_name ? `Документ: ${escapeHtml(p.document_name)}` : "Без прикріпленого документу"}
          </div>
        </div>
        <div class="participant-status">
          <span class="status-badge ${isScored ? "complete" : "pending"}">
            ${isScored ? "Оцінено" : "Очікує"}
          </span>
        </div>
      </div>
    `;
    })
    .join("");
}

async function selectParticipant(participantId) {
  if (currentCriteria.length === 0) {
    showToast("Спочатку налаштуйте критерії оцінювання", "error");
    return;
  }

  currentParticipantId = participantId;

  const participant = currentParticipants.find(
    (p) => p.participant_id === participantId
  );

  // Оновлюємо заголовок
  document.getElementById("current-work-title").textContent =
    participant.work_title;

  // Показуємо деталі роботи (без імені учасника!)
  displayWorkDetails(participant);

  // Завантажуємо існуючі оцінки
  await loadExistingScores();

  // Показуємо форму оцінювання
  buildScoringForm();

  // Переключаємо секції
  document.getElementById("participants-section").classList.add("hidden");
  document.getElementById("scoring-section").classList.remove("hidden");
}

function displayWorkDetails(participant) {
  const container = document.getElementById("work-details");

  let html = `
    <div class="work-details-item">
      <span class="work-details-label">ID роботи:</span>
      <span class="work-details-value">#${participant.participation_id}</span>
    </div>
  `;

  if (participant.document_name) {
    html += `
      <div class="work-details-item">
        <span class="work-details-label">Документ:</span>
        <span class="work-details-value">${escapeHtml(participant.document_name)}</span>
      </div>
    `;
  }

  if (participant.work_description) {
    html += `
      <div class="work-details-item">
        <span class="work-details-label">Опис:</span>
        <span class="work-details-value">${escapeHtml(participant.work_description)}</span>
      </div>
    `;
  }

  container.innerHTML = html;
}

async function loadExistingScores() {
  try {
    const response = await fetch(
      `/api/jury/scores/${currentCompetitionId}/${currentParticipantId}/${currentUser.id}`
    );
    const data = await response.json();

    // Зберігаємо існуючі оцінки для заповнення форми
    window.existingScores = {};
    (data.scores || []).forEach((s) => {
      window.existingScores[s.criteria_id] = s.score;
    });
  } catch (error) {
    console.error("Помилка завантаження оцінок:", error);
    window.existingScores = {};
  }
}

function buildScoringForm() {
  const container = document.getElementById("scoring-criteria");

  container.innerHTML = currentCriteria
    .map((c) => {
      const existingScore = window.existingScores?.[c.id] || 0;
      return `
      <div class="scoring-item" data-criteria-id="${c.id}">
        <div class="scoring-item-header">
          <div class="scoring-item-info">
            <div class="scoring-item-name">${escapeHtml(c.name)}</div>
            ${c.description ? `<div class="scoring-item-description">${escapeHtml(c.description)}</div>` : ""}
          </div>
          <div class="scoring-item-max">макс. ${c.max_score}</div>
        </div>
        <div class="scoring-input-group">
          <input type="range" class="score-slider" 
                 min="0" max="${c.max_score}" step="0.5"
                 value="${existingScore}"
                 oninput="syncScoreInput(this)">
          <input type="number" class="score-input" 
                 min="0" max="${c.max_score}" step="0.5"
                 value="${existingScore}"
                 data-max="${c.max_score}"
                 oninput="syncScoreSlider(this)">
        </div>
      </div>
    `;
    })
    .join("");
}

function syncScoreInput(slider) {
  const container = slider.closest(".scoring-input-group");
  const input = container.querySelector(".score-input");
  input.value = slider.value;
  validateScoreInput(input);
}

function syncScoreSlider(input) {
  const container = input.closest(".scoring-input-group");
  const slider = container.querySelector(".score-slider");
  slider.value = input.value;
  validateScoreInput(input);
}

function validateScoreInput(input) {
  const max = parseFloat(input.dataset.max);
  const value = parseFloat(input.value);

  if (isNaN(value) || value < 0 || value > max) {
    input.classList.add("invalid");
    return false;
  } else {
    input.classList.remove("invalid");
    return true;
  }
}

function backToParticipantsList() {
  document.getElementById("scoring-section").classList.add("hidden");
  document.getElementById("participants-section").classList.remove("hidden");
  currentParticipantId = null;
}

async function submitScores(e) {
  e.preventDefault();

  const scoringItems = document.querySelectorAll(".scoring-item");
  const scores = [];
  let hasInvalid = false;

  scoringItems.forEach((item) => {
    const criteriaId = parseInt(item.dataset.criteriaId);
    const input = item.querySelector(".score-input");
    const score = parseFloat(input.value);

    if (!validateScoreInput(input)) {
      hasInvalid = true;
    }

    scores.push({ criteriaId, score });
  });

  if (hasInvalid) {
    showToast("Перевірте правильність введених балів", "error");
    return;
  }

  const comment = document.getElementById("jury-comment").value.trim();

  try {
    const response = await fetch("/api/jury/scores", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        competitionId: currentCompetitionId,
        participantId: currentParticipantId,
        juryId: currentUser.id,
        scores,
        comment,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Помилка збереження");
    }

    showToast("Оцінки успішно збережено!", "success");

    // Оновлюємо список учасників
    await loadParticipants();
    backToParticipantsList();
  } catch (error) {
    console.error("Помилка збереження оцінок:", error);
    showToast(error.message, "error");
  }
}

// ==================== RESULTS ====================
async function toggleResults() {
  const container = document.getElementById("results-container");
  const isHidden = container.classList.contains("hidden");

  if (isHidden) {
    await loadResults();
    container.classList.remove("hidden");
  } else {
    container.classList.add("hidden");
  }
}

async function loadResults() {
  const tbody = document.getElementById("results-tbody");
  tbody.innerHTML = '<tr><td colspan="4">Завантаження...</td></tr>';

  try {
    const response = await fetch(
      `/api/competitions/${currentCompetitionId}/jury-results`
    );
    const data = await response.json();

    const results = data.results || [];

    if (results.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="4">Результатів поки немає</td></tr>';
      return;
    }

    tbody.innerHTML = results
      .map((r, i) => {
        const placeClass = i < 3 ? `place-${i + 1}` : "";
        return `
        <tr>
          <td class="${placeClass}">${i + 1}</td>
          <td>${escapeHtml(r.first_name || "")} ${escapeHtml(r.last_name || "")}</td>
          <td><strong>${parseFloat(r.weighted_avg_score || 0).toFixed(2)}</strong></td>
          <td>${r.jury_count || 0}</td>
        </tr>
      `;
      })
      .join("");
  } catch (error) {
    console.error("Помилка завантаження результатів:", error);
    tbody.innerHTML =
      '<tr><td colspan="4">Помилка завантаження</td></tr>';
  }
}

// ==================== UTILITIES ====================
function escapeHtml(text) {
  if (!text) return "";
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function showToast(message, type = "info") {
  const toast = document.getElementById("toast");
  const toastMessage = document.getElementById("toast-message");

  toast.classList.remove("hidden", "success", "error");
  if (type === "success") toast.classList.add("success");
  if (type === "error") toast.classList.add("error");

  toastMessage.textContent = message;

  setTimeout(() => {
    toast.classList.add("hidden");
  }, 3000);
}

async function loadHeaderFooter() {
  try {
    const headerEl = document.getElementById("header-placeholder");
    const footerEl = document.getElementById("footer-placeholder");

    if (headerEl && typeof createHeader === "function") {
      headerEl.innerHTML = await createHeader();
    }

    if (footerEl && typeof createFooter === "function") {
      footerEl.innerHTML = await createFooter();
    }
  } catch (error) {
    console.error("Помилка завантаження компонентів:", error);
  }
}
