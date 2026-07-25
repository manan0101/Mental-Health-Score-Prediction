"use strict";

/* ==========================================================================
   MindPulse — script.js
   Modular vanilla JS: config, validation, API call, UI rendering, and
   small UX enhancements (ripple, toasts, nav, scroll reveal).
   ========================================================================== */

/* ---------------------------------------------------------------------- */
/* Config                                                                  */
/* ---------------------------------------------------------------------- */

const API_URL = "http://127.0.0.1:2201/predict";

// Score bands used to color and label the result. Highest matching band wins.
const SCORE_BANDS = [
  { min: 75, key: "good", label: "Good", desc: "Your habits look well balanced. Keep protecting your sleep and downtime — whatever you're doing is working." },
  { min: 50, key: "moderate", label: "Moderate", desc: "There's room to breathe easier. Small shifts in screen time or sleep could meaningfully lift this score." },
  { min: 25, key: "poor", label: "Poor", desc: "Several signals point to strain. Consider trimming late-night usage and adding a bit more rest or movement." },
  { min: 0, key: "critical", label: "Critical", desc: "These signals suggest real pressure. Talking to someone you trust or a counselor can help more than any app." },
];

/* ---------------------------------------------------------------------- */
/* Element references                                                      */
/* ---------------------------------------------------------------------- */

const form = document.getElementById("predictForm");
const submitBtn = document.getElementById("submitBtn");
const resetBtn = document.getElementById("resetBtn");
const loadingText = document.getElementById("loadingText");

const countrySelect = document.getElementById("country");
const countryOtherWrap = document.getElementById("countryOtherWrap");
const countryOtherInput = document.getElementById("countryOther");

const resultCard = document.getElementById("resultCard");
const resultScoreEl = document.getElementById("resultScore");
const resultLabelEl = document.getElementById("resultLabel");
const resultDescEl = document.getElementById("resultDesc");
const resultIconEl = document.getElementById("resultIcon");
const progressFill = document.getElementById("progressFill");
const progressBar = document.getElementById("progressBar");
const closeResultBtn = document.getElementById("closeResult");
const tryAgainBtn = document.getElementById("tryAgainBtn");

const toastStack = document.getElementById("toastStack");

const navToggle = document.getElementById("navToggle");
const navLinks = document.getElementById("navLinks");

/* ---------------------------------------------------------------------- */
/* Validation                                                              */
/* ---------------------------------------------------------------------- */

// Declarative rules per field name. Each returns an error string, or "" if valid.
const VALIDATORS = {
  age: (v) => (v === "" || v < 10 || v > 100) ? "Enter an age between 10 and 100." : "",
  gender: (v) => (v === "") ? "Please select a gender." : "",
  country: (v) => (v === "") ? "Please select a country." : "",
  countryOther: (v, formEl) => {
    const needsIt = formEl.country.value === "Other";
    if (needsIt && v.trim() === "") return "Please type your country.";
    return "";
  },
  acedemic_level: (v) => (v === "") ? "Please select an academic level." : "",
  most_used_platform: (v) => (v === "") ? "Please select a platform." : "",
  purpose_of_use: (v) => (v === "") ? "Please select a purpose." : "",
  avg_daily_usage_hours: (v) => (v === "" || v < 0 || v > 24) ? "Enter a value between 0 and 24 hours." : "",
  daily_unlocks: (v) => (v === "" || v < 0 || v > 500) ? "Enter a realistic number of unlocks." : "",
  study_hours: (v) => (v === "" || v < 0 || v > 24) ? "Enter a value between 0 and 24 hours." : "",
  physical_activity_hours: (v) => (v === "" || v < 0 || v > 24) ? "Enter a value between 0 and 24 hours." : "",
  sleep_hours_per_night: (v) => (v === "" || v < 0 || v > 24) ? "Enter a value between 0 and 24 hours." : "",
  stress_level: (v) => (v === "") ? "Please select a stress level." : "",
};

/**
 * Validates a single field by name, updates its error message + styling.
 * Returns true if valid.
 */
function validateField(name) {
  const el = form.elements[name];
  if (!el) return true;

  // Skip the hidden "other country" field entirely when not applicable.
  if (name === "countryOther" && countryOtherWrap.hidden) {
    setFieldError(name, "");
    return true;
  }

  const validator = VALIDATORS[name];
  if (!validator) return true;

  const message = validator(el.value, form);
  setFieldError(name, message);
  return message === "";
}

function setFieldError(name, message) {
  const errorEl = document.getElementById(`err-${name}`);
  const fieldEl = document.getElementById(name)?.closest(".field");
  if (errorEl) errorEl.textContent = message;
  if (fieldEl) fieldEl.classList.toggle("has-error", Boolean(message));
}

/** Validates every field in the form. Returns true only if all pass. */
function validateAll() {
  const names = Object.keys(VALIDATORS);
  let allValid = true;
  for (const name of names) {
    const isValid = validateField(name);
    if (!isValid) allValid = false;
  }
  return allValid;
}

/* ---------------------------------------------------------------------- */
/* Conditional "Other" country field                                       */
/* ---------------------------------------------------------------------- */

countrySelect.addEventListener("change", () => {
  const isOther = countrySelect.value === "Other";
  countryOtherWrap.hidden = !isOther;
  if (!isOther) countryOtherInput.value = "";
  setFieldError("country", "");
});

/* ---------------------------------------------------------------------- */
/* Live validation on blur/change                                          */
/* ---------------------------------------------------------------------- */

Object.keys(VALIDATORS).forEach((name) => {
  const el = form.elements[name];
  if (!el) return;
  el.addEventListener("blur", () => validateField(name));
  el.addEventListener("change", () => validateField(name));
});

/* ---------------------------------------------------------------------- */
/* Build payload matching the StudentData backend model exactly            */
/* ---------------------------------------------------------------------- */

function buildPayload() {
  const data = new FormData(form);
  const resolvedCountry = data.get("country") === "Other"
    ? countryOtherInput.value.trim()
    : data.get("country");

  return {
    age: Number(data.get("age")),
    gender: data.get("gender"),
    country: resolvedCountry,
    acedemic_level: data.get("acedemic_level"),
    most_used_platform: data.get("most_used_platform"),
    purpose_of_use: data.get("purpose_of_use"),
    avg_daily_usage_hours: Number(data.get("avg_daily_usage_hours")),
    daily_unlocks: Number(data.get("daily_unlocks")),
    study_hours: Number(data.get("study_hours")),
    physical_activity_hours: Number(data.get("physical_activity_hours")),
    sleep_hours_per_night: Number(data.get("sleep_hours_per_night")),
    stress_level: data.get("stress_level"),
  };
}

/* ---------------------------------------------------------------------- */
/* Loading state                                                           */
/* ---------------------------------------------------------------------- */

function setLoading(isLoading) {
  submitBtn.disabled = isLoading;
  submitBtn.classList.toggle("is-loading", isLoading);
  loadingText.hidden = !isLoading;
}

/* ---------------------------------------------------------------------- */
/* API call                                                                 */
/* ---------------------------------------------------------------------- */

async function requestPrediction(payload) {
  let response;
  try {
    response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch (networkError) {
    // fetch() throws only on network-level failures (server down, CORS, offline)
    throw new ApiError(
      "Can't reach the server",
      "Make sure the FastAPI backend is running on http://127.0.0.1:2300."
    );
  }

  if (response.status === 422) {
    const details = await safeJson(response);
    throw new ApiError(
      "Some values were rejected",
      formatValidationDetail(details) || "The server couldn't validate one or more fields."
    );
  }

  if (!response.ok) {
    throw new ApiError(
      `Server error (${response.status})`,
      "Something went wrong on the backend. Please try again in a moment."
    );
  }

  const result = await safeJson(response);
  if (!result || typeof result.predicted_mental_health_score !== "number") {
    throw new ApiError(
      "Unexpected response",
      "The server responded, but not in the expected format."
    );
  }

  return result.predicted_mental_health_score;
}

class ApiError extends Error {
  constructor(title, detail) {
    super(title);
    this.title = title;
    this.detail = detail;
  }
}

async function safeJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function formatValidationDetail(details) {
  if (!details || !Array.isArray(details.detail)) return "";
  return details.detail
    .map((d) => `${(d.loc || []).slice(-1)[0] || "field"}: ${d.msg}`)
    .join(" · ");
}

/* ---------------------------------------------------------------------- */
/* Result rendering                                                        */
/* ---------------------------------------------------------------------- */

function getBand(score) {
  return SCORE_BANDS.find((band) => score >= band.min) || SCORE_BANDS[SCORE_BANDS.length - 1];
}

function toDisplayScore(score) {
  const numericScore = Number(score);
  if (!Number.isFinite(numericScore)) return 0;

  const normalizedScore = numericScore <= 10 ? numericScore * 10 : numericScore;
  return Math.max(0, Math.min(100, Math.round(normalizedScore)));
}

const RESULT_ICONS = {
  good: "fa-face-smile-beam",
  moderate: "fa-face-meh",
  poor: "fa-face-frown",
  critical: "fa-triangle-exclamation",
};

function renderResult(score) {
  const clamped = toDisplayScore(score);
  const band = getBand(clamped);

  resultCard.hidden = false;
  resultCard.className = `glass-card result-card is-${band.key}`;

  resultLabelEl.textContent = band.label;
  resultDescEl.textContent = band.desc;
  resultIconEl.innerHTML = `<i class="fa-solid ${RESULT_ICONS[band.key]}"></i>`;
  progressBar.setAttribute("aria-valuenow", String(clamped));

  // Animate the number count-up.
  animateNumber(resultScoreEl, 0, clamped, 900);

  // Animate the progress bar fill on the next frame so the transition fires.
  progressFill.style.width = "0%";
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      progressFill.style.width = `${clamped}%`;
    });
  });

  resultCard.scrollIntoView({ behavior: "smooth", block: "center" });
}

function animateNumber(el, from, to, duration) {
  const start = performance.now();
  function tick(now) {
    const progress = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
    const value = Math.round(from + (to - from) * eased);
    el.textContent = value;
    if (progress < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

function hideResult() {
  resultCard.hidden = true;
}

/* ---------------------------------------------------------------------- */
/* Toast notifications                                                     */
/* ---------------------------------------------------------------------- */

function showToast({ type = "error", title, message }) {
  const toast = document.createElement("div");
  toast.className = `toast toast--${type}`;
  const icon = type === "error" ? "fa-circle-exclamation" : "fa-circle-check";

  toast.innerHTML = `
    <span class="toast__icon"><i class="fa-solid ${icon}"></i></span>
    <div class="toast__body">
      <strong>${escapeHtml(title)}</strong>
      <p>${escapeHtml(message)}</p>
    </div>
    <button class="toast__close" aria-label="Dismiss notification"><i class="fa-solid fa-xmark"></i></button>
  `;

  toastStack.appendChild(toast);

  const remove = () => {
    toast.classList.add("is-leaving");
    setTimeout(() => toast.remove(), 280);
  };

  toast.querySelector(".toast__close").addEventListener("click", remove);
  setTimeout(remove, 6000);
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

/* ---------------------------------------------------------------------- */
/* Form submit                                                             */
/* ---------------------------------------------------------------------- */

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!validateAll()) {
    showToast({
      type: "error",
      title: "Check the highlighted fields",
      message: "A few answers are missing or out of range.",
    });
    form.querySelector(".has-error input, .has-error select")?.focus();
    return;
  }

  const payload = buildPayload();
  setLoading(true);
  hideResult();

  try {
    const score = await requestPrediction(payload);
    renderResult(score);
  } catch (err) {
    if (err instanceof ApiError) {
      showToast({ type: "error", title: err.title, message: err.detail });
    } else {
      showToast({
        type: "error",
        title: "Unexpected error",
        message: "Something went wrong while analyzing your answers.",
      });
    }
  } finally {
    setLoading(false);
  }
});

/* ---------------------------------------------------------------------- */
/* Reset / close / try again                                               */
/* ---------------------------------------------------------------------- */

resetBtn.addEventListener("click", () => {
  window.setTimeout(() => {
    Object.keys(VALIDATORS).forEach((name) => setFieldError(name, ""));
    countryOtherWrap.hidden = true;
    hideResult();
  }, 0);
});

closeResultBtn.addEventListener("click", hideResult);

tryAgainBtn.addEventListener("click", () => {
  hideResult();
  form.reset();
  countryOtherWrap.hidden = true;
  Object.keys(VALIDATORS).forEach((name) => setFieldError(name, ""));
  form.scrollIntoView({ behavior: "smooth", block: "start" });
  form.querySelector("input, select")?.focus();
});

/* ---------------------------------------------------------------------- */
/* Button ripple effect (delegated to all .btn elements)                   */
/* ---------------------------------------------------------------------- */

document.addEventListener("click", (event) => {
  const btn = event.target.closest(".btn");
  if (!btn) return;

  const rect = btn.getBoundingClientRect();
  const ripple = document.createElement("span");
  const size = Math.max(rect.width, rect.height);

  ripple.className = "btn__ripple";
  ripple.style.width = ripple.style.height = `${size}px`;
  ripple.style.left = `${event.clientX - rect.left - size / 2}px`;
  ripple.style.top = `${event.clientY - rect.top - size / 2}px`;

  btn.appendChild(ripple);
  ripple.addEventListener("animationend", () => ripple.remove());
});

/* ---------------------------------------------------------------------- */
/* Responsive navbar                                                       */
/* ---------------------------------------------------------------------- */

navToggle.addEventListener("click", () => {
  const isOpen = navLinks.classList.toggle("is-open");
  navToggle.classList.toggle("is-open", isOpen);
  navToggle.setAttribute("aria-expanded", String(isOpen));
});

navLinks.querySelectorAll(".nav__link").forEach((link) => {
  link.addEventListener("click", () => {
    navLinks.classList.remove("is-open");
    navToggle.classList.remove("is-open");
    navToggle.setAttribute("aria-expanded", "false");
  });
});

/* ---------------------------------------------------------------------- */
/* Scroll-reveal for fade-in elements                                      */
/* ---------------------------------------------------------------------- */

const revealObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("in-view");
        revealObserver.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.15 }
);

document.querySelectorAll(".fade-in").forEach((el) => revealObserver.observe(el));
