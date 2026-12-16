import { db, auth } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  collection, doc, addDoc, setDoc, updateDoc, deleteDoc, getDoc,
  onSnapshot, query, where, orderBy, limit, serverTimestamp, Timestamp, writeBatch
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const COUPLE_ID = "classen-purple-couple";
const ALLOWED = ["m.classen@gmail.com", "d.classen@gmail.com"];

const CATEGORIES = [
  "Financial Freedom","Business & Investments","Dream Home","Education & Career",
  "Family & Marriage","Travel & Lifestyle","Personal Development","Other Dreams"
];
const DREAM_CATEGORIES = ["Dream Home","Business Idea","Travel Destination","Lifestyle","Family","Other"];
const DISCUSSION_CATEGORIES = ["Money","Home","Family","Business","Travel","Lifestyle","Personal Growth","Other"];

const state = {
  user: null,
  profileName: "Us",
  profileKey: "us",
  goals: [],
  plans: [],
  contributions: [],
  dreams: [],
  discussions: [],
  tasks: [],
  letters: [],
  timeline: [],
  activeTab: "goals",
  unsubs: [],
  goalMilestoneDraft: [],
  replyingDiscussionId: null,
  goalsLoaded: false,
  loaded: { goals:false, plans:false, contributions:false, dreams:false, discussions:false, tasks:false, letters:false, timeline:false }
};

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, m => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[m]));
const fmtDate = (v) => {
  if (!v) return "";
  const d = v?.toDate ? v.toDate() : (v instanceof Date ? v : new Date(v));
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day:"numeric", month:"short", year:"numeric" });
};
const fmtDateTime = (v) => {
  if (!v) return "";
  const d = v?.toDate ? v.toDate() : (v instanceof Date ? v : new Date(v));
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-GB", { day:"numeric", month:"short", year:"numeric", hour:"2-digit", minute:"2-digit" });
};
const toDateInput = (v) => {
  if (!v) return "";
  const d = v?.toDate ? v.toDate() : new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2,"0");
  return d.getFullYear() + "-" + pad(d.getMonth()+1) + "-" + pad(d.getDate());
};
const todayISO = () => toDateInput(new Date());
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const money = (n, currency) => {
  const cur = ((currency || "UGX") + "").toUpperCase();
  const amount = Math.round(num(n));
  return cur + " " + amount.toLocaleString("en-US");
};
const personLabel = (key) => key === "baby" ? "Baby ❤️" : key === "hubby" ? "Hubby 💜" : "Both";
const ownerKey = (email) => {
  const e = (email||"").toLowerCase();
  if (e === "m.classen@gmail.com") return "baby";
  if (e === "d.classen@gmail.com") return "hubby";
  return "us";
};
const ownerName = (key) => key === "baby" ? "Baby ❤️" : key === "hubby" ? "Hubby 💜" : "Us";
const statusBadge = (status) => {
  const map = {
    in_progress: ["In progress","primary"],
    completed: ["Completed","success"],
    paused: ["Paused","warn"],
    open: ["Open","primary"],
    overdue: ["Overdue","danger"],
    awaiting_response: ["Awaiting Response","warn"],
    agreed: ["Agreed","success"],
    converted_to_goal: ["Converted to Goal","primary"],
  };
  const pair = map[status] || [String(status||"").replace(/_/g," "), "primary"];
  return '<span class="of-badge ' + pair[1] + '">' + esc(pair[0]) + '</span>';
};
const priorityBadge = (p) => {
  const v = (p||"medium").toLowerCase();
  const cls = v === "high" ? "danger" : v === "low" ? "warn" : "primary";
  return '<span class="of-badge ' + cls + '">' + esc(v.charAt(0).toUpperCase()+v.slice(1)) + ' priority</span>';
};

function showNotice(msg, type, ms) {
  if (type === undefined) type = "info";
  if (ms === undefined) ms = 3200;
  const el = $("ofNotice");
  if (!el) return;
  el.textContent = msg;
  el.className = "of-notice " + type;
  clearTimeout(showNotice._t);
  if (ms > 0) showNotice._t = setTimeout(() => { el.classList.add("hidden"); }, ms);
}
function hideNotice() { const el=$("ofNotice"); if(el) el.classList.add("hidden"); }

function openModal(title, bodyHTML, actionsHTML) {
  const modal = $("ofModal");
  const titleEl = $("ofModalTitle");
  const bodyEl = $("ofModalBody");
  const actionsEl = $("ofModalActions");

  if (!modal || !titleEl || !bodyEl || !actionsEl) {
    console.error("Our Future modal HTML is missing required elements.");
    showNotice("The add form could not open because the modal elements are missing from our-future.html.", "error", 6000);
    return;
  }

  titleEl.textContent = title;
  bodyEl.innerHTML = bodyHTML;
  actionsEl.innerHTML = actionsHTML || "";

  // The HTML starts with class="hidden". Remove it before showing the modal.
  modal.classList.remove("hidden");
  modal.classList.add("show");
  modal.setAttribute("aria-hidden", "false");
  document.body.classList.add("of-modal-open");
}

function closeModal() {
  const modal = $("ofModal");
  if (!modal) return;
  modal.classList.remove("show");
  modal.classList.add("hidden");
  modal.setAttribute("aria-hidden", "true");
  if ($("ofModalBody")) $("ofModalBody").innerHTML = "";
  if ($("ofModalActions")) $("ofModalActions").innerHTML = "";
  document.body.classList.remove("of-modal-open");
}
function confirmAction(message, title) {
  if (typeof window.cpConfirm === "function") {
    return window.cpConfirm({ title: title || "Please confirm", message, confirmText:"Delete", cancelText:"Cancel", danger:true, icon:"!" });
  }
  return Promise.resolve(window.confirm(message));
}

function col(name) { return collection(db, "ourFuture", COUPLE_ID, name); }
function ref(name, id) { return doc(db, "ourFuture", COUPLE_ID, name, id); }

async function addTimeline(type, title, detail) {
  try {
    await addDoc(col("timeline"), {
      type, title, detail: detail || "",
      coupleId: COUPLE_ID,
      createdAt: serverTimestamp(),
      createdBy: state.user.email,
      createdByName: state.profileName,
    });
  } catch (e) { console.warn("Timeline add failed", e); }
}

function asDate(v) {
  if (!v) return null;
  if (v?.toDate) return v.toDate();
  if (v instanceof Date) return v;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}
function isOverdue(task) {
  if (!task || task.completed || task.status === "completed") return false;
  const d = asDate(task.deadline);
  if (!d) return false;
  const today = new Date(); today.setHours(0,0,0,0);
  const dd = new Date(d); dd.setHours(0,0,0,0);
  return dd < today;
}
function goalProgress(goal) {
  const milestones = Array.isArray(goal.milestones) ? goal.milestones : [];
  if (milestones.length) {
    const done = milestones.filter(m => m.done).length;
        return Math.round((done / milestones.length) * 100);
  }
  return Math.max(0, Math.min(100, num(goal.progress)));
}
function currencyFor() {
  return ((state.plans[0]?.currency || state.contributions[0]?.currency || (state.goals.find(g=>g.currency)||{}).currency || "UGX") + "").toUpperCase();
}

function render() {
  renderHero();
  const active = state.activeTab;
  if (active === "goals") renderGoals();
  if (active === "finance") renderFinance();
  if (active === "dreams") renderDreams();
  if (active === "discussions") renderDiscussions();
  if (active === "plans") renderTasks();
  if (active === "timeline") renderTimeline();
  if (active === "letters") renderLetters();
}

function renderHero() {
  const cur = currencyFor();
  const totalSaved = state.contributions.reduce((s,c)=>s+num(c.amount),0);
  const openTasks = state.tasks.filter(t => !t.completed && t.status !== "completed").length;
  $("statGoals").textContent = String(state.goals.length);
  $("statSaved").textContent = money(totalSaved, cur);
  $("statDreams").textContent = String(state.dreams.length);
  $("statTasks").textContent = String(openTasks);
}

/* ------------------ GOALS ------------------ */
function renderGoals() {
  const root = $("goalsList");
  if (!root) return;
  const statusEl = $("goalFilterStatus");
  const catEl = $("goalFilterCategory");
  const status = statusEl ? statusEl.value : "all";
  const cat = catEl ? catEl.value : "all";
  let items = [...state.goals];
  if (status !== "all") items = items.filter(g => (g.status||"in_progress") === status);
  if (cat !== "all") items = items.filter(g => g.category === cat);
  items.sort((a,b) => (b.updatedAt?.seconds||b.createdAt?.seconds||0) - (a.updatedAt?.seconds||a.createdAt?.seconds||0));
  if (!items.length) {
    root.innerHTML = state.goalsLoaded
      ? '<div class="of-empty"><span class="of-empty-icon">🎯</span><h4>No goals yet</h4><p>Add your first shared goal and start building your future together.</p></div>'
      : '<div class="of-empty"><span class="of-empty-icon">🎯</span><h4>Could not load goals yet</h4><p>Check your connection, login, and Firestore rules for <code>ourFuture</code>.</p></div>';
    return;
  }
  root.innerHTML = items.map(g => {
    const p = goalProgress(g);
    const ms = Array.isArray(g.milestones) ? g.milestones : [];
    const msDone = ms.filter(m=>m.done).length;
    const fin = num(g.financialTarget) > 0 ? '<span>💰 ' + esc(money(g.financialTarget, g.currency || "UGX")) + '</span>' : '';
    const target = g.targetDate ? '<span>🗓️ Target: ' + esc(fmtDate(g.targetDate)) + '</span>' : '';
    const msMeta = ms.length ? '<span>✅ ' + msDone + '/' + ms.length + ' milestones</span>' : '';
    const msHtml = ms.length ? (
      '<div class="of-milestones"><h4>Milestones</h4>' +
      ms.map(m => '<label class="of-milestone ' + (m.done ? "done":"") + '">' +
        '<input type="checkbox" data-action="toggle-milestone" data-goal-id="' + esc(g.id) + '" data-ms-id="' + esc(m.id) + '" ' + (m.done?"checked":"") + '>' +
        '<span>' + esc(m.title || "Milestone") + '</span></label>').join("") +
      '</div>'
    ) : '';
    return '<article class="of-card" data-goal-id="' + esc(g.id) + '">' +
      '<div class="of-card-top"><div style="min-width:0"><h3 class="of-card-title">' + esc(g.title || "Untitled goal") + '</h3></div>' + statusBadge(g.status || "in_progress") + '</div>' +
      '<div class="of-badges"><span class="of-badge">' + esc(g.category || "Other Dreams") + '</span>' + priorityBadge(g.priority) + '<span class="of-badge">' + esc(personLabel(g.responsibility || "both")) + '</span></div>' +
      (g.description ? '<p class="of-card-desc">' + esc(g.description) + '</p>' : '') +
      '<div class="of-meta">' + target + fin + msMeta + '</div>' +
      '<div class="of-progress-row"><div class="of-progress"><div class="of-progress-bar" style="width:' + p + '%"></div></div><span class="of-progress-pct">' + p + '%</span></div>' +
      msHtml +
      '<div class="of-meta" style="margin-top:10px"><span>By ' + esc(ownerName(ownerKey(g.createdBy))) + '</span>' + (g.updatedAt ? '<span>Updated ' + esc(fmtDate(g.updatedAt)) + '</span>' : '') + '</div>' +
      '<div class="of-card-actions">' +
        '<button class="of-btn-secondary of-btn-sm" data-action="edit-goal" data-id="' + esc(g.id) + '">Edit</button>' +
        '<button class="of-btn-secondary of-btn-sm" data-action="goal-status" data-id="' + esc(g.id) + '" data-status="' + (g.status==='completed'?'in_progress':'completed') + '">' + (g.status==='completed'?'Mark in progress':'Mark completed') + '</button>' +
        '<button class="of-btn-ghost of-btn-sm" data-action="goal-status" data-id="' + esc(g.id) + '" data-status="' + (g.status==='paused'?'in_progress':'paused') + '">' + (g.status==='paused'?'Resume':'Pause') + '</button>' +
        '<button class="of-btn-danger of-btn-sm" data-action="delete-goal" data-id="' + esc(g.id) + '">Delete</button>' +
      '</div>' +
    '</article>';
  }).join("");
}

function goalForm(goal) {
  const g = goal || {};
  state.goalMilestoneDraft = Array.isArray(g.milestones) ? g.milestones.map(m => ({id:m.id||uid(), title:m.title||"", done:!!m.done})) : [];
  const cats = CATEGORIES.map(c => '<option ' + (g.category===c?"selected":"") + '>' + esc(c) + '</option>').join("");
  return '' +
    '<div class="of-field"><label>Goal title *</label><input class="of-input" id="goalTitle" maxlength="90" value="' + esc(g.title||"") + '" placeholder="e.g. Save for our land"></div>' +
    '<div class="of-field"><label>Description</label><textarea class="of-textarea" id="goalDesc" maxlength="800" placeholder="What is this goal and why does it matter?">' + esc(g.description||"") + '</textarea></div>' +
    '<div class="of-field-row">' +
      '<div class="of-field"><label>Category</label><select class="of-input" id="goalCategory">' + cats + '</select></div>' +
      '<div class="of-field"><label>Priority</label><select class="of-input" id="goalPriority">' +
        '<option value="high" ' + (g.priority==="high"?"selected":"") + '>High</option>' +
        '<option value="medium" ' + (!g.priority||g.priority==="medium"?"selected":"") + '>Medium</option>' +
        '<option value="low" ' + (g.priority==="low"?"selected":"") + '>Low</option>' +
      '</select></div>' +
    '</div>' +
    '<div class="of-field-row">' +
      '<div class="of-field"><label>Target date</label><input class="of-input" id="goalTargetDate" type="date" value="' + esc(toDateInput(g.targetDate)) + '"></div>' +
      '<div class="of-field"><label>Status</label><select class="of-input" id="goalStatus">' +
        '<option value="in_progress" ' + (!g.status||g.status==="in_progress"?"selected":"") + '>In progress</option>' +
        '<option value="paused" ' + (g.status==="paused"?"selected":"") + '>Paused</option>' +
        '<option value="completed" ' + (g.status==="completed"?"selected":"") + '>Completed</option>' +
      '</select></div>' +
    '</div>' +
    '<div class="of-field-row">' +
      '<div class="of-field"><label>Financial target (optional)</label><input class="of-input" id="goalFinancialTarget" type="number" min="0" step="1000" value="' + esc(g.financialTarget ?? "") + '" placeholder="0"></div>' +
      '<div class="of-field"><label>Currency</label><input class="of-input" id="goalCurrency" value="' + esc((g.currency||"UGX").toUpperCase()) + '" maxlength="10" placeholder="UGX"></div>' +
    '</div>' +
    '<div class="of-field"><label>Responsible</label><select class="of-input" id="goalResponsibility">' +
      '<option value="both" ' + (!g.responsibility||g.responsibility==="both"?"selected":"") + '>Both of us</option>' +
      '<option value="baby" ' + (g.responsibility==="baby"?"selected":"") + '>Baby ❤️</option>' +
      '<option value="hubby" ' + (g.responsibility==="hubby"?"selected":"") + '>Hubby 💜</option>' +
    '</select></div>' +
    '<div class="of-field"><label>Manual progress % (used when there are no milestones)</label><input class="of-input" id="goalProgress" type="number" min="0" max="100" value="' + esc(g.progress ?? 0) + '"></div>' +
    '<div class="of-field"><label>Milestones</label><div id="goalMilestonesWrap"></div>' +
      '<div style="display:flex;gap:8px;margin-top:8px;"><input class="of-input" id="goalMilestoneInput" placeholder="Add a milestone" maxlength="90"><button type="button" class="of-btn-secondary" id="goalAddMilestoneBtn">Add</button></div>' +
      '<div class="of-help">Milestones automatically calculate progress when present.</div>' +
    '</div>';
}
function renderMilestoneDraft() {
  const wrap = $("goalMilestonesWrap");
  if (!wrap) return;
  if (!state.goalMilestoneDraft.length) { wrap.innerHTML = '<div class="of-muted">No milestones yet.</div>'; return; }
  wrap.innerHTML = state.goalMilestoneDraft.map(m =>
    '<div class="of-milestone">' +
      '<input type="checkbox" disabled ' + (m.done?"checked":"") + '>' +
      '<span style="flex:1">' + esc(m.title) + '</span>' +
      '<button type="button" class="of-icon-btn" data-remove-milestone="' + esc(m.id) + '" aria-label="Remove">×</button>' +
    '</div>'
  ).join("");
  wrap.querySelectorAll("[data-remove-milestone]").forEach(btn => {
    btn.addEventListener("click", () => {
      state.goalMilestoneDraft = state.goalMilestoneDraft.filter(x => x.id !== btn.dataset.removeMilestone);
      renderMilestoneDraft();
    });
  });
}
async function openGoalModal(goal) {
  openModal(goal ? "Edit goal" : "Add a shared goal", goalForm(goal),
    '<button class="of-btn-ghost" id="cancelGoalBtn">Cancel</button>' +
    '<button class="of-btn-primary" id="saveGoalBtn">' + (goal?"Save changes":"Save goal") + '</button>');
  renderMilestoneDraft();
  $("cancelGoalBtn").onclick = closeModal;
  $("goalAddMilestoneBtn").onclick = () => {
    const input = $("goalMilestoneInput");
    const title = input.value.trim();
    if (!title) return;
    state.goalMilestoneDraft.push({ id: uid(), title, done: false });
    input.value = "";
    renderMilestoneDraft();
    input.focus();
  };
  $("goalMilestoneInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); $("goalAddMilestoneBtn").click(); }
  });
  $("saveGoalBtn").onclick = async () => {
    const title = $("goalTitle").value.trim();
    if (!title) { showNotice("Please enter a goal title.", "error"); return; }
    const payload = {
      title,
      description: $("goalDesc").value.trim(),
      category: $("goalCategory").value,
      priority: $("goalPriority").value,
      targetDate: $("goalTargetDate").value || null,
      status: $("goalStatus").value,
      financialTarget: num($("goalFinancialTarget").value),
      currency: ($("goalCurrency").value.trim() || "UGX").toUpperCase(),
      responsibility: $("goalResponsibility").value,
      progress: Math.max(0, Math.min(100, num($("goalProgress").value))),
      milestones: state.goalMilestoneDraft.map(m => ({ id: m.id, title: m.title, done: !!m.done })),
      coupleId: COUPLE_ID,
      updatedAt: serverTimestamp(),
      updatedBy: state.user.email,
      updatedByName: state.profileName,
    };
    $("saveGoalBtn").disabled = true;
    try {
      if (goal) {
        await updateDoc(ref("goals", goal.id), payload);
        await addTimeline("goal_updated", "Goal updated: " + title, "Updated by " + state.profileName + ".");
        showNotice("Goal updated.", "success");
              } else {
        payload.createdAt = serverTimestamp();
        payload.createdBy = state.user.email;
        payload.createdByName = state.profileName;
        await addDoc(col("goals"), payload);
        await addTimeline("goal_created", "New goal: " + title, state.profileName + " created this goal.");
        showNotice("Goal saved.", "success");
      }
      closeModal();
    } catch (e) {
      console.error(e);
      showNotice("Could not save goal. Check your connection and Firestore access.", "error", 5000);
      $("saveGoalBtn").disabled = false;
    }
  };
}

async function toggleGoalMilestone(goalId, milestoneId, done) {
  const goal = state.goals.find(g => g.id === goalId);
  if (!goal) return;
  const milestones = (Array.isArray(goal.milestones) ? goal.milestones : []).map(m => m.id === milestoneId ? { ...m, done } : m);
  const allDone = milestones.length > 0 && milestones.every(m => m.done);
  try {
    await updateDoc(ref("goals", goalId), {
      milestones,
      progress: milestones.length ? Math.round((milestones.filter(m=>m.done).length / milestones.length) * 100) : goal.progress,
      status: allDone ? "completed" : (goal.status === "completed" ? "in_progress" : goal.status),
      updatedAt: serverTimestamp(),
      updatedBy: state.user.email,
      updatedByName: state.profileName,
    });
    if (allDone && goal.status !== "completed") {
      await addTimeline("goal_completed", "Goal completed: " + (goal.title || "Goal"), state.profileName + " completed all milestones.");
    }
  } catch (e) {
    console.error(e);
    showNotice("Could not update milestone.", "error");
  }
}

async function setGoalStatus(goalId, status) {
  const goal = state.goals.find(g => g.id === goalId);
  if (!goal) return;
  try {
    await updateDoc(ref("goals", goalId), {
      status,
      updatedAt: serverTimestamp(),
      updatedBy: state.user.email,
      updatedByName: state.profileName,
      completedAt: status === "completed" ? serverTimestamp() : null,
      completedBy: status === "completed" ? state.user.email : null,
    });
    if (status === "completed") await addTimeline("goal_completed", "Goal completed: " + (goal.title || "Goal"), state.profileName + " marked it complete.");
    else await addTimeline("goal_updated", "Goal status updated: " + (goal.title || "Goal"), "Status: " + status.replace(/_/g," ") + ".");
  } catch (e) {
    console.error(e);
    showNotice("Could not update goal status.", "error");
  }
}

async function deleteGoal(goalId) {
  const goal = state.goals.find(g => g.id === goalId);
  if (!goal) return;
  const ok = await confirmAction('Delete "' + (goal.title || "this goal") + '"? This cannot be undone.', "Delete goal");
  if (!ok) return;
  try {
    await deleteDoc(ref("goals", goalId));
    await addTimeline("goal_deleted", "Goal removed: " + (goal.title || "Goal"), "Removed by " + state.profileName + ".");
    showNotice("Goal deleted.", "success");
  } catch (e) {
    console.error(e);
    showNotice("Could not delete goal.", "error");
  }
}

/* ------------------ FINANCE ------------------ */
function renderFinance() {
  const cur = currencyFor();
  const baby = state.contributions.filter(c => c.contributor === "baby").reduce((s,c)=>s+num(c.amount),0);
  const hubby = state.contributions.filter(c => c.contributor === "hubby").reduce((s,c)=>s+num(c.amount),0);
  const actual = baby + hubby;
  const plannedTotal = state.plans.reduce((s,p)=>s+num(p.targetAmount),0);
  $("finBabyTotal").textContent = money(baby, cur);
  $("finHubbyTotal").textContent = money(hubby, cur);
  $("finActualTotal").textContent = money(actual, cur);
  const pct = plannedTotal > 0 ? Math.max(0, Math.min(100, Math.round((actual / plannedTotal) * 100))) : 0;
  $("finOverallBar").style.width = pct + "%";
  $("finOverallMeta").textContent = plannedTotal > 0 ? (pct + "% of " + money(plannedTotal, cur) + " planned target (actual saved so far)") : "No savings target yet";

  const plansRoot = $("plansList");
  if (!state.plans.length) {
    plansRoot.innerHTML = '<div class="of-empty"><span class="of-empty-icon">💰</span><h4>No money plans yet</h4><p>Add savings targets, monthly plans, budgets, or investment goals.</p></div>';
  } else {
    const plans = [...state.plans].sort((a,b)=> (b.updatedAt?.seconds||0)-(a.updatedAt?.seconds||0));
    plansRoot.innerHTML = plans.map(p => {
      const planContribs = state.contributions.filter(c => c.planId === p.id).reduce((s,c)=>s+num(c.amount),0);
      const target = num(p.targetAmount);
      const pct2 = target > 0 ? Math.max(0, Math.min(100, Math.round((planContribs / target) * 100))) : 0;
      return '<article class="of-card">' +
        '<div class="of-card-top"><div style="min-width:0"><h3 class="of-card-title">' + esc(p.title || "Plan") + '</h3></div><span class="of-badge primary">' + esc(p.planType || "Plan") + '</span></div>' +
        (p.description ? '<p class="of-card-desc">' + esc(p.description) + '</p>' : '') +
        '<div class="of-badges">' + (p.monthlyPlan ? '<span class="of-badge">Monthly: ' + esc(money(p.monthlyPlan, p.currency||cur)) + '</span>' : '') + '<span class="of-badge">' + esc(personLabel(p.owner || "both")) + '</span></div>' +
        '<div class="of-meta"><span>Target: ' + esc(money(target, p.currency||cur)) + '</span><span>Actual: ' + esc(money(planContribs, p.currency||cur)) + '</span></div>' +
        '<div class="of-progress-row"><div class="of-progress"><div class="of-progress-bar" style="width:' + pct2 + '%"></div></div><span class="of-progress-pct">' + pct2 + '%</span></div>' +
        '<div class="of-meta"><span>Planned amount is a target — not counted as saved.</span></div>' +
        '<div class="of-card-actions">' +
          '<button class="of-btn-secondary of-btn-sm" data-action="edit-plan" data-id="' + esc(p.id) + '">Edit</button>' +
          '<button class="of-btn-danger of-btn-sm" data-action="delete-plan" data-id="' + esc(p.id) + '">Delete</button>' +
        '</div>' +
      '</article>';
    }).join("");
  }

  const contribRoot = $("contributionsList");
  if (!state.contributions.length) {
    contribRoot.innerHTML = '<div class="of-empty"><span class="of-empty-icon">🌱</span><h4>No contributions yet</h4><p>Record actual money saved by Baby or Hubby.</p></div>';
  } else {
    const items = [...state.contributions].sort((a,b)=> (b.date?.seconds||b.createdAt?.seconds||0)-(a.date?.seconds||a.createdAt?.seconds||0));
    contribRoot.innerHTML = items.map(c => {
      const plan = state.plans.find(p => p.id === c.planId);
      return '<div class="of-card of-contrib">' +
        '<div class="of-contrib-main">' +
          '<div class="of-contrib-amount">' + esc(money(c.amount, c.currency||cur)) + '</div>' +
          '<div class="of-contrib-meta">' + esc(ownerName(c.contributor)) + ' • ' + esc(fmtDate(c.date || c.createdAt)) + (plan ? ' • ' + esc(plan.title) : '') + (c.note ? ' • ' + esc(c.note) : '') + '</div>' +
        '</div>' +
        '<div class="of-contrib-actions">' +
          '<button class="of-icon-btn" data-action="edit-contribution" data-id="' + esc(c.id) + '" aria-label="Edit">✎</button>' +
          '<button class="of-icon-btn" data-action="delete-contribution" data-id="' + esc(c.id) + '" aria-label="Delete">×</button>' +
        '</div>' +
      '</div>';
    }).join("");
  }
}
function planForm(plan) {
  const p = plan || {};
  const cur = (p.currency || currencyFor() || "UGX").toUpperCase();
  const typeOpts = ["Savings target","Monthly savings plan","Investment idea","Business capital","Budget plan","Financial milestone"].map(t =>
    '<option ' + (p.planType===t?"selected":"") + '>' + esc(t) + '</option>').join("");
  return '' +
    '<div class="of-field"><label>Plan title *</label><input class="of-input" id="planTitle" maxlength="90" value="' + esc(p.title||"") + '" placeholder="e.g. Emergency fund"></div>' +
    '<div class="of-field-row">' +
      '<div class="of-field"><label>Type</label><select class="of-input" id="planType">' + typeOpts + '</select></div>' +
      '<div class="of-field"><label>Owner</label><select class="of-input" id="planOwner">' +
        '<option value="both" ' + (!p.owner||p.owner==="both"?"selected":"") + '>Both</option>' +
        '<option value="baby" ' + (p.owner==="baby"?"selected":"") + '>Baby ❤️</option>' +
        '<option value="hubby" ' + (p.owner==="hubby"?"selected":"") + '>Hubby 💜</option>' +
      '</select></div>' +
    '</div>' +
    '<div class="of-field-row">' +
      '<div class="of-field"><label>Target amount</label><input class="of-input" id="planTarget" type="number" min="0" step="1000" value="' + esc(p.targetAmount ?? "") + '"></div>' +
      '<div class="of-field"><label>Currency</label><input class="of-input" id="planCurrency" maxlength="10" value="' + esc(cur) + '"></div>' +
    '</div>' +
    '<div class="of-field"><label>Monthly plan amount (optional)</label><input class="of-input" id="planMonthly" type="number" min="0" step="1000" value="' + esc(p.monthlyPlan ?? "") + '"></div>' +
    '<div class="of-field"><label>Notes / details</label><textarea class="of-textarea" id="planDesc" maxlength="800" placeholder="Budget details, investment idea, or plan notes.">' + esc(p.description||"") + '</textarea></div>' +
    '<div class="of-help">This is a plan/target. It does not count as actual money saved until you add a contribution.</div>';
}

async function openPlanModal(plan) {
  openModal(plan ? "Edit money plan" : "Add money plan", planForm(plan),
    '<button class="of-btn-ghost" id="cancelPlanBtn">Cancel</button>' +
    '<button class="of-btn-primary" id="savePlanBtn">' + (plan?"Save changes":"Save plan") + '</button>');
  $("cancelPlanBtn").onclick = closeModal;
  $("savePlanBtn").onclick = async () => {
    const title = $("planTitle").value.trim();
    if (!title) { showNotice("Please enter a plan title.", "error"); return; }
    const payload = {
      title,
      planType: $("planType").value,
      owner: $("planOwner").value,
      targetAmount: num($("planTarget").value),
      currency: ($("planCurrency").value.trim() || "UGX").toUpperCase(),
      monthlyPlan: num($("planMonthly").value),
      description: $("planDesc").value.trim(),
      coupleId: COUPLE_ID,
      updatedAt: serverTimestamp(),
      updatedBy: state.user.email,
      updatedByName: state.profileName,
    };
    $("savePlanBtn").disabled = true;
    try {
      if (plan) {
        await updateDoc(ref("financePlans", plan.id), payload);
        showNotice("Plan updated.", "success");
      } else {
        payload.createdAt = serverTimestamp();
        payload.createdBy = state.user.email;
        payload.createdByName = state.profileName;
        await addDoc(col("financePlans"), payload);
        await addTimeline("finance_plan", "Financial plan added: " + title, state.profileName + " added a money plan.");
        showNotice("Plan saved.", "success");
      }
      closeModal();
    } catch (e) {
      console.error(e);
      showNotice("Could not save plan.", "error", 5000);
      $("savePlanBtn").disabled = false;
    }
  };
}

function contributionForm(item) {
  const c = item || {};
  const cur = (c.currency || currencyFor() || "UGX").toUpperCase();
  const planOpts = '<option value="">No linked plan</option>' + state.plans.map(p => '<option value="' + esc(p.id) + '" ' + (c.planId===p.id?"selected":"") + '>' + esc(p.title) + '</option>').join("");
  return '' +
    '<div class="of-field-row">' +
      '<div class="of-field"><label>Amount *</label><input class="of-input" id="contribAmount" type="number" min="0" step="1000" value="' + esc(c.amount ?? "") + '"></div>' +
      '<div class="of-field"><label>Currency</label><input class="of-input" id="contribCurrency" maxlength="10" value="' + esc(cur) + '"></div>' +
    '</div>' +
    '<div class="of-field-row">' +
      '<div class="of-field"><label>Contributor</label><select class="of-input" id="contribBy">' +
        '<option value="baby" ' + (c.contributor==="baby" || (!c.contributor && state.profileKey==="baby") ? "selected":"") + '>Baby ❤️</option>' +
        '<option value="hubby" ' + (c.contributor==="hubby" || (!c.contributor && state.profileKey==="hubby") ? "selected":"") + '>Hubby 💜</option>' +
      '</select></div>' +
      '<div class="of-field"><label>Date</label><input class="of-input" id="contribDate" type="date" value="' + esc(toDateInput(c.date) || todayISO()) + '"></div>' +
    '</div>' +
    '<div class="of-field"><label>Link to plan (optional)</label><select class="of-input" id="contribPlan">' + planOpts + '</select></div>' +
    '<div class="of-field"><label>Note</label><input class="of-input" id="contribNote" maxlength="120" value="' + esc(c.note||"") + '" placeholder="e.g. January savings"></div>' +
    '<div class="of-help">This records actual money contributed/saved.</div>';
}

async function openContributionModal(item) {
  openModal(item ? "Edit contribution" : "Add actual contribution", contributionForm(item),
    '<button class="of-btn-ghost" id="cancelContribBtn">Cancel</button>' +
    '<button class="of-btn-primary" id="saveContribBtn">' + (item?"Save changes":"Save contribution") + '</button>');
  $("cancelContribBtn").onclick = closeModal;
  $("saveContribBtn").onclick = async () => {
    const amount = num($("contribAmount").value);
    if (!(amount > 0)) { showNotice("Enter a contribution amount greater than 0.", "error"); return; }
    const dateStr = $("contribDate").value;
    const payload = {
      amount,
      currency: ($("contribCurrency").value.trim() || "UGX").toUpperCase(),
      contributor: $("contribBy").value,
      date: dateStr ? Timestamp.fromDate(new Date(dateStr + "T00:00:00")) : serverTimestamp(),
      planId: $("contribPlan").value || null,
      note: $("contribNote").value.trim(),
      coupleId: COUPLE_ID,
      updatedAt: serverTimestamp(),
      updatedBy: state.user.email,
      updatedByName: state.profileName,
    };
    $("saveContribBtn").disabled = true;
    try {
      if (item) {
        await updateDoc(ref("financeContributions", item.id), payload);
        showNotice("Contribution updated.", "success");
      } else {
        payload.createdAt = serverTimestamp();
        payload.createdBy = state.user.email;
        payload.createdByName = state.profileName;
        await addDoc(col("financeContributions"), payload);
        await addTimeline("contribution", "Contribution added: " + money(amount, payload.currency), ownerName(payload.contributor) + " added an actual contribution.");
        showNotice("Contribution saved.", "success");
      }
      closeModal();
    } catch (e) {
      console.error(e);
      showNotice("Could not save contribution.", "error", 5000);
      $("saveContribBtn").disabled = false;
    }
  };
}

async function deletePlan(id) {
  const p = state.plans.find(x=>x.id===id);
  const ok = await confirmAction('Delete "' + ((p&&p.title)||"this plan") + '"? Contributions will remain.', "Delete plan");
  if (!ok) return;
  try { await deleteDoc(ref("financePlans", id)); showNotice("Plan deleted.", "success"); }
  catch (e) { console.error(e); showNotice("Could not delete plan.", "error"); }
}
async function deleteContribution(id) {
  const c = state.contributions.find(x=>x.id===id);
  const ok = await confirmAction("Delete this contribution record?", "Delete contribution");
  if (!ok) return;
  try { await deleteDoc(ref("financeContributions", id)); showNotice("Contribution deleted.", "success"); }
  catch (e) { console.error(e); showNotice("Could not delete contribution.", "error"); }
}
/* ------------------ DREAMS ------------------ */
function renderDreams() {
  const cat = $("dreamFilterCategory").value;
  let items = [...state.dreams];
  if (cat !== "all") items = items.filter(d => d.category === cat);
  items.sort((a,b)=> (b.updatedAt?.seconds||b.createdAt?.seconds||0)-(a.updatedAt?.seconds||a.createdAt?.seconds||0));
  const root = $("dreamsList");
  if (!items.length) {
    root.innerHTML = '<div class="of-empty" style="grid-column:1/-1"><span class="of-empty-icon">🌙</span><h4>No dreams yet</h4><p>Save dream homes, trips, business ideas, and the life you want to build.</p></div>';
    return;
  }
  root.innerHTML = items.map(d => {
    const img = d.imageUrl ? '<img class="of-dream-img" src="' + esc(d.imageUrl) + '" alt="' + esc(d.title||"Dream image") + '" loading="lazy">' : '<div class="of-dream-placeholder">✨</div>';
    return '<article class="of-dream-card">' +
      img +
      '<div class="of-dream-body">' +
        '<span class="of-badge primary">' + esc(d.category || "Other") + '</span>' +
        '<h4>' + esc(d.title || "Dream") + '</h4>' +
        (d.description ? '<p>' + esc(d.description) + '</p>' : '') +
        '<div class="of-meta"><span>By ' + esc(ownerName(ownerKey(d.createdBy))) + '</span></div>' +
        '<div class="of-dream-actions">' +
          '<button class="of-btn-secondary of-btn-sm" data-action="edit-dream" data-id="' + esc(d.id) + '">Edit</button>' +
          '<button class="of-btn-danger of-btn-sm" data-action="delete-dream" data-id="' + esc(d.id) + '">Delete</button>' +
        '</div>' +
      '</div>' +
    '</article>';
  }).join("");
}

function dreamForm(dream) {
  const d = dream || {};
  const cats = DREAM_CATEGORIES.map(c => '<option ' + (d.category===c?"selected":"") + '>' + esc(c) + '</option>').join("");
  return '' +
    '<div class="of-field"><label>Dream title *</label><input class="of-input" id="dreamTitle" maxlength="90" value="' + esc(d.title||"") + '" placeholder="e.g. Our home with a garden"></div>' +
    '<div class="of-field"><label>Category</label><select class="of-input" id="dreamCategory">' + cats + '</select></div>' +
    '<div class="of-field"><label>Description</label><textarea class="of-textarea" id="dreamDesc" maxlength="800" placeholder="Describe this dream...">' + esc(d.description||"") + '</textarea></div>' +
    '<div class="of-field"><label>Image (optional)</label><input class="of-input" id="dreamImage" type="file" accept="image/*"><div class="of-help">Images are uploaded to Cloudinary (same setup as gallery) when available. You can also save a dream without an image.</div></div>' +
    (d.imageUrl ? '<div class="of-field"><label>Current image</label><img src="' + esc(d.imageUrl) + '" alt="Dream image" style="width:100%;border-radius:14px;border:1px solid var(--border);max-height:180px;object-fit:cover;"></div>' : '');
}

async function uploadDreamImage(file) {
  // Uses Cloudinary config aligned with gallery.js
  const cloudName = "acr8nu5e";
  const preset = "classen_purple";
  const folder = "classen-purple/our-future";
  if (!file) return null;
  const endpoint = "https://api.cloudinary.com/v1_1/" + cloudName + "/image/upload";
  const fd = new FormData();
  fd.append("file", file);
  fd.append("upload_preset", preset);
  fd.append("folder", folder);
  const res = await fetch(endpoint, { method: "POST", body: fd });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.secure_url) {
    throw new Error((json.error && json.error.message) || "Image upload failed.");
  }
  return { url: json.secure_url, publicId: json.public_id || "" };
}

async function openDreamModal(dream) {
  openModal(dream ? "Edit dream" : "Add a dream", dreamForm(dream),
    '<button class="of-btn-ghost" id="cancelDreamBtn">Cancel</button>' +
    '<button class="of-btn-primary" id="saveDreamBtn">' + (dream?"Save changes":"Save dream") + '</button>');
  $("cancelDreamBtn").onclick = closeModal;
  $("saveDreamBtn").onclick = async () => {
    const title = $("dreamTitle").value.trim();
    if (!title) { showNotice("Please enter a dream title.", "error"); return; }
    const file = $("dreamImage").files && $("dreamImage").files[0];
    if (file && file.size > 10 * 1024 * 1024) { showNotice("Image is too large (max 10MB).", "error"); return; }
    $("saveDreamBtn").disabled = true;
    $("saveDreamBtn").textContent = file ? "Uploading..." : "Saving...";
    try {
      let imageUrl = dream?.imageUrl || "";
      let imagePublicId = dream?.imagePublicId || "";
      if (file) {
        const uploaded = await uploadDreamImage(file);
        imageUrl = uploaded.url;
        imagePublicId = uploaded.publicId;
      }
      const payload = {
        title,
        category: $("dreamCategory").value,
        description: $("dreamDesc").value.trim(),
        imageUrl,
        imagePublicId,
        coupleId: COUPLE_ID,
        updatedAt: serverTimestamp(),
        updatedBy: state.user.email,
        updatedByName: state.profileName,
      };
      if (dream) {
        await updateDoc(ref("dreams", dream.id), payload);
        showNotice("Dream updated.", "success");
      } else {
        payload.createdAt = serverTimestamp();
        payload.createdBy = state.user.email;
        payload.createdByName = state.profileName;
        await addDoc(col("dreams"), payload);
        await addTimeline("dream_added", "Dream added: " + title, state.profileName + " added a dream to the vision board.");
        showNotice("Dream saved.", "success");
      }
      closeModal();
    } catch (e) {
      console.error(e);
      showNotice("Could not save dream. " + (e.message || ""), "error", 5000);
      $("saveDreamBtn").disabled = false;
      $("saveDreamBtn").textContent = dream ? "Save changes" : "Save dream";
    }
  };
}

async function deleteDream(id) {
  const d = state.dreams.find(x=>x.id===id);
  const ok = await confirmAction('Delete "' + ((d&&d.title)||"this dream") + '"?', "Delete dream");
  if (!ok) return;
  try { await deleteDoc(ref("dreams", id)); showNotice("Dream deleted.", "success"); }
  catch (e) { console.error(e); showNotice("Could not delete dream.", "error"); }
}

/* ------------------ DISCUSSIONS ------------------ */
function renderDiscussions() {
  const items = [...state.discussions].sort((a,b)=> (b.updatedAt?.seconds||b.createdAt?.seconds||0)-(a.updatedAt?.seconds||a.createdAt?.seconds||0));
  const root = $("discussionsList");
  if (!items.length) {
    root.innerHTML = '<div class="of-empty"><span class="of-empty-icon">💬</span><h4>No discussions yet</h4><p>Start a conversation about something you want to decide together.</p></div>';
    return;
  }
  root.innerHTML = items.map(d => {
    const replies = Array.isArray(d.replies) ? d.replies : [];
    const repliesHtml = replies.length ? ('<div class="of-discussion-thread">' + replies.map(r =>
      '<div class="of-reply">' +
        '<div class="of-reply-head"><span class="of-reply-author">' + esc(ownerName(r.authorKey || ownerKey(r.authorEmail))) + '</span><span>' + esc(fmtDateTime(r.createdAt)) + '</span></div>' +
        '<p class="of-reply-text">' + esc(r.text || "") + '</p>' +
      '</div>'
    ).join("") + '</div>') : '';
    const decisionHtml = d.decision ? '<div class="of-decision"><div class="of-decision-label">Agreed decision</div><p>' + esc(d.decision) + '</p></div>' : '';
    return '<article class="of-card">' +
      '<div class="of-card-top"><div style="min-width:0"><h3 class="of-card-title">' + esc(d.title || "Discussion") + '</h3></div>' + statusBadge(d.status || "open") + '</div>' +
      '<div class="of-badges"><span class="of-badge">' + esc(d.category || "Other") + '</span><span class="of-badge">' + esc(ownerName(ownerKey(d.createdBy))) + '</span></div>' +
      (d.body ? '<p class="of-card-desc">' + esc(d.body) + '</p>' : '') +
      decisionHtml +
      repliesHtml +
      '<div class="of-discussion-compose">' +
        '<input class="of-input" id="reply-input-' + esc(d.id) + '" placeholder="Write a reply..." maxlength="500">' +
        '<button class="of-btn-secondary" data-action="reply-discussion" data-id="' + esc(d.id) + '">Reply</button>' +
      '</div>' +
      '<div class="of-card-actions">' +
        '<button class="of-btn-secondary of-btn-sm" data-action="edit-discussion" data-id="' + esc(d.id) + '">Edit</button>' +
        '<button class="of-btn-secondary of-btn-sm" data-action="decision-discussion" data-id="' + esc(d.id) + '">Set decision</button>' +
        '<button class="of-btn-ghost of-btn-sm" data-action="status-discussion" data-id="' + esc(d.id) + '" data-status="agreed">Mark agreed</button>' +
        '<button class="of-btn-ghost of-btn-sm" data-action="status-discussion" data-id="' + esc(d.id) + '" data-status="awaiting_response">Awaiting response</button>' +
        '<button class="of-btn-primary of-btn-sm" data-action="convert-discussion" data-id="' + esc(d.id) + '">Convert to goal</button>' +
        '<button class="of-btn-danger of-btn-sm" data-action="delete-discussion" data-id="' + esc(d.id) + '">Delete</button>' +
      '</div>' +
    '</article>';
  }).join("");
}

function discussionForm(disc) {
  const d = disc || {};
  const cats = DISCUSSION_CATEGORIES.map(c => '<option ' + (d.category===c?"selected":"") + '>' + esc(c) + '</option>').join("");
  return '' +
    '<div class="of-field"><label>Discussion title *</label><input class="of-input" id="discTitle" maxlength="100" value="' + esc(d.title||"") + '" placeholder="What do we need to decide?"></div>' +
    '<div class="of-field"><label>Category</label><select class="of-input" id="discCategory">' + cats + '</select></div>' +
    '<div class="of-field"><label>Your thoughts</label><textarea class="of-textarea" id="discBody" maxlength="2000" placeholder="Share your thoughts...">' + esc(d.body||"") + '</textarea></div>' +
    '<div class="of-field"><label>Status</label><select class="of-input" id="discStatus">' +
      '<option value="open" ' + (!d.status||d.status==="open"?"selected":"") + '>Open Discussion</option>' +
      '<option value="awaiting_response" ' + (d.status==="awaiting_response"?"selected":"") + '>Awaiting Response</option>' +
      '<option value="agreed" ' + (d.status==="agreed"?"selected":"") + '>Agreed</option>' +
      '<option value="converted_to_goal" ' + (d.status==="converted_to_goal"?"selected":"") + '>Converted to Goal</option>' +
    '</select></div>';
}

async function openDiscussionModal(disc) {
  openModal(disc ? "Edit discussion" : "Start a discussion", discussionForm(disc),
    '<button class="of-btn-ghost" id="cancelDiscBtn">Cancel</button>' +
    '<button class="of-btn-primary" id="saveDiscBtn">' + (disc?"Save changes":"Start discussion") + '</button>');
  $("cancelDiscBtn").onclick = closeModal;
  $("saveDiscBtn").onclick = async () => {
    const title = $("discTitle").value.trim();
    if (!title) { showNotice("Please enter a discussion title.", "error"); return; }
    const payload = {
      title,
      category: $("discCategory").value,
      body: $("discBody").value.trim(),
      status: $("discStatus").value,
      coupleId: COUPLE_ID,
      updatedAt: serverTimestamp(),
      updatedBy: state.user.email,
      updatedByName: state.profileName,
    };
    $("saveDiscBtn").disabled = true;
    try {
      if (disc) {
        await updateDoc(ref("discussions", disc.id), payload);
        showNotice("Discussion updated.", "success");
      } else {
        payload.createdAt = serverTimestamp();
        payload.createdBy = state.user.email;
        payload.createdByName = state.profileName;
        payload.replies = [];
        payload.decision = "";
        await addDoc(col("discussions"), payload);
        await addTimeline("discussion", "Discussion started: " + title, state.profileName + " started a discussion.");
        showNotice("Discussion started.", "success");
      }
      closeModal();
    } catch (e) {
      console.error(e);
      showNotice("Could not save discussion.", "error", 5000);
      $("saveDiscBtn").disabled = false;
    }
  };
}

async function replyToDiscussion(id) {
  const input = $("reply-input-" + id);
  if (!input) return;
  const text = input.value.trim();
  if (!text) return;
  const disc = state.discussions.find(d => d.id === id);
  if (!disc) return;
  const replies = Array.isArray(disc.replies) ? disc.replies.slice() : [];
  replies.push({
    id: uid(),
    text,
    authorEmail: state.user.email,
    authorKey: state.profileKey,
    authorName: state.profileName,
        createdAt: new Date().toISOString(),
  });
  try {
    await updateDoc(ref("discussions", id), {
      replies,
      status: disc.status === "converted_to_goal" ? disc.status : "awaiting_response",
      updatedAt: serverTimestamp(),
      updatedBy: state.user.email,
      updatedByName: state.profileName,
    });
    input.value = "";
  } catch (e) {
    console.error(e);
    showNotice("Could not send reply.", "error");
  }
}

async function setDiscussionStatus(id, status) {
  try {
    await updateDoc(ref("discussions", id), {
      status,
      updatedAt: serverTimestamp(),
      updatedBy: state.user.email,
      updatedByName: state.profileName,
    });
    showNotice("Discussion updated.", "success");
  } catch (e) {
    console.error(e);
    showNotice("Could not update discussion.", "error");
  }
}

async function setDiscussionDecision(id) {
  const disc = state.discussions.find(d => d.id === id);
  if (!disc) return;

  openModal(
    "Record decision",
    '<div class="of-field"><label>Agreed decision</label><textarea class="of-textarea" id="discDecision" maxlength="1000" placeholder="What did we agree on?">' + esc(disc.decision || "") + '</textarea></div>',
    '<button class="of-btn-ghost" id="cancelDecisionBtn">Cancel</button><button class="of-btn-primary" id="saveDecisionBtn">Save decision</button>'
  );

  $("cancelDecisionBtn").onclick = closeModal;

  $("saveDecisionBtn").onclick = async () => {
    const decision = $("discDecision").value.trim();

    try {
      await updateDoc(ref("discussions", id), {
        decision,
        status: decision ? "agreed" : (disc.status || "open"),
        updatedAt: serverTimestamp(),
        updatedBy: state.user.email,
        updatedByName: state.profileName,
      });

      if (decision) {
        await addTimeline("decision", "Decision recorded: " + (disc.title || "Discussion"), decision.slice(0, 140));
      }

      closeModal();
      showNotice("Decision saved.", "success");
    } catch (e) {
      console.error(e);
      showNotice("Could not save decision.", "error");
    }
  };
}

async function convertDiscussionToGoal(id) {
  const disc = state.discussions.find(d => d.id === id);
  if (!disc) return;

  const ok = await (typeof window.cpConfirm === "function"
    ? window.cpConfirm({
        title:"Convert to goal",
        message:'Create a goal from "' + (disc.title || "this discussion") + '"?',
        confirmText:"Convert",
        cancelText:"Cancel",
        danger:false,
        icon:"🎯"
      })
    : Promise.resolve(window.confirm("Convert this discussion to a goal?")));

  if (!ok) return;

  try {
    await addDoc(col("goals"), {
      title: disc.title || "Goal from discussion",
      description: (disc.body || "") + (disc.decision ? "\n\nAgreed decision:\n" + disc.decision : ""),
      category: "Other Dreams",
      priority: "medium",
      targetDate: null,
      status: "in_progress",
      financialTarget: 0,
      currency: currencyFor(),
      responsibility: "both",
      progress: 0,
      milestones: [],
      sourceDiscussionId: id,
      coupleId: COUPLE_ID,
      createdAt: serverTimestamp(),
      createdBy: state.user.email,
      createdByName: state.profileName,
      updatedAt: serverTimestamp(),
      updatedBy: state.user.email,
      updatedByName: state.profileName,
    });

    await updateDoc(ref("discussions", id), {
      status: "converted_to_goal",
      updatedAt: serverTimestamp(),
      updatedBy: state.user.email,
      updatedByName: state.profileName,
    });

    await addTimeline(
      "converted_goal",
      "Discussion converted to goal: " + (disc.title || "Discussion"),
      state.profileName + " turned a discussion into an action goal."
    );

    showNotice("Converted to goal.", "success");
    setActiveTab("goals");
  } catch (e) {
    console.error(e);
    showNotice("Could not convert discussion.", "error", 5000);
  }
}

async function deleteDiscussion(id) {
  const disc = state.discussions.find(d => d.id === id);
  const ok = await confirmAction(
    'Delete "' + ((disc && disc.title) || "this discussion") + '"?',
    "Delete discussion"
  );

  if (!ok) return;

  try {
    await deleteDoc(ref("discussions", id));
    showNotice("Discussion deleted.", "success");
  } catch (e) {
    console.error(e);
    showNotice("Could not delete discussion.", "error");
  }
}

/* ------------------ TASKS / ACTION PLANS ------------------ */

function renderTasks() {
  const filter = $("taskFilterStatus").value;
  let items = [...state.tasks];

  items = items.map(t => ({ ...t, _overdue: isOverdue(t) }));

  if (filter === "open") items = items.filter(t => !t.completed && t.status !== "completed");
  if (filter === "completed") items = items.filter(t => t.completed || t.status === "completed");
  if (filter === "overdue") items = items.filter(t => t._overdue);

  items.sort((a,b) => {
    const ad = asDate(a.deadline)?.getTime() || 9e15;
    const bd = asDate(b.deadline)?.getTime() || 9e15;
    if (ad !== bd) return ad - bd;
    return (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0);
  });

  const root = $("tasksList");

  if (!items.length) {
    root.innerHTML = '<div class="of-empty"><span class="of-empty-icon">✅</span><h4>No tasks here</h4><p>Break goals into small steps and keep moving together.</p></div>';
    return;
  }

  root.innerHTML = items.map(t => {
    const overdue = t._overdue;
    const done = t.completed || t.status === "completed";
    const status = done ? "completed" : (overdue ? "overdue" : "in_progress");
    const goal = state.goals.find(g => g.id === t.goalId);

    return '<article class="of-card">' +
      '<div class="of-card-top"><div style="min-width:0"><h3 class="of-card-title">' + esc(t.title || "Task") + '</h3></div>' + statusBadge(status) + '</div>' +
      '<div class="of-badges">' + priorityBadge(t.priority) + '<span class="of-badge">' + esc(personLabel(t.responsible || "both")) + '</span>' + (goal ? '<span class="of-badge">Goal: ' + esc(goal.title) + '</span>' : '') + '</div>' +
      (t.description ? '<p class="of-card-desc">' + esc(t.description) + '</p>' : '') +
      '<div class="of-meta">' +
        (t.deadline ? '<span>🗓️ Due: ' + esc(fmtDate(t.deadline)) + '</span>' : '<span>🗓️ No deadline</span>') +
        (overdue ? '<span style="color:var(--danger);font-weight:700">Overdue</span>' : '') +
      '</div>' +
      '<div class="of-card-actions">' +
        '<button class="of-btn-secondary of-btn-sm" data-action="toggle-task" data-id="' + esc(t.id) + '">' + (done ? "Mark open" : "Mark done") + '</button>' +
        '<button class="of-btn-secondary of-btn-sm" data-action="edit-task" data-id="' + esc(t.id) + '">Edit</button>' +
        '<button class="of-btn-danger of-btn-sm" data-action="delete-task" data-id="' + esc(t.id) + '">Delete</button>' +
      '</div>' +
    '</article>';
  }).join("");
}

function taskForm(task) {
  const t = task || {};
  const goalOpts = '<option value="">No linked goal</option>' + state.goals.map(g =>
    '<option value="' + esc(g.id) + '" ' + (t.goalId === g.id ? "selected" : "") + '>' + esc(g.title) + '</option>'
  ).join("");

  return '' +
    '<div class="of-field"><label>Task title *</label><input class="of-input" id="taskTitle" maxlength="100" value="' + esc(t.title || "") + '" placeholder="e.g. Call the landlord"></div>' +
    '<div class="of-field"><label>Description</label><textarea class="of-textarea" id="taskDesc" maxlength="800" placeholder="Details...">' + esc(t.description || "") + '</textarea></div>' +
    '<div class="of-field-row">' +
      '<div class="of-field"><label>Responsible</label><select class="of-input" id="taskResponsible">' +
        '<option value="both" ' + (!t.responsible || t.responsible === "both" ? "selected" : "") + '>Both</option>' +
        '<option value="baby" ' + (t.responsible === "baby" ? "selected" : "") + '>Baby ❤️</option>' +
        '<option value="hubby" ' + (t.responsible === "hubby" ? "selected" : "") + '>Hubby 💜</option>' +
      '</select></div>' +
      '<div class="of-field"><label>Deadline</label><input class="of-input" id="taskDeadline" type="date" value="' + esc(toDateInput(t.deadline)) + '"></div>' +
    '</div>' +
    '<div class="of-field-row">' +
      '<div class="of-field"><label>Priority</label><select class="of-input" id="taskPriority">' +
        '<option value="high" ' + (t.priority === "high" ? "selected" : "") + '>High</option>' +
        '<option value="medium" ' + (!t.priority || t.priority === "medium" ? "selected" : "") + '>Medium</option>' +
        '<option value="low" ' + (t.priority === "low" ? "selected" : "") + '>Low</option>' +
      '</select></div>' +
      '<div class="of-field"><label>Linked goal</label><select class="of-input" id="taskGoal">' + goalOpts + '</select></div>' +
    '</div>' +
    '<label class="of-check"><input type="checkbox" id="taskDone" ' + ((t.completed || t.status === "completed") ? "checked" : "") + '> Mark as completed</label>';
}

async function openTaskModal(task) {
  openModal(
    task ? "Edit task" : "Add action task",
    taskForm(task),
    '<button class="of-btn-ghost" id="cancelTaskBtn">Cancel</button>' +
    '<button class="of-btn-primary" id="saveTaskBtn">' + (task ? "Save changes" : "Save task") + '</button>'
  );

  $("cancelTaskBtn").onclick = closeModal;

  $("saveTaskBtn").onclick = async () => {
    const title = $("taskTitle").value.trim();
    if (!title) {
      showNotice("Please enter a task title.", "error");
      return;
    }

    const done = $("taskDone").checked;

    const payload = {
      title,
      description: $("taskDesc").value.trim(),
      responsible: $("taskResponsible").value,
      deadline: $("taskDeadline").value || null,
      priority: $("taskPriority").value,
      goalId: $("taskGoal").value || null,
      completed: done,
      status: done ? "completed" : "open",
      coupleId: COUPLE_ID,
      updatedAt: serverTimestamp(),
      updatedBy: state.user.email,
      updatedByName: state.profileName,
      completedAt: done ? serverTimestamp() : null,
      completedBy: done ? state.user.email : null,
    };

    $("saveTaskBtn").disabled = true;

    try {
      if (task) {
        await updateDoc(ref("tasks", task.id), payload);
        showNotice("Task updated.", "success");
      } else {
        payload.createdAt = serverTimestamp();
        payload.createdBy = state.user.email;
        payload.createdByName = state.profileName;
        await addDoc(col("tasks"), payload);
        await addTimeline("task_added", "Task added: " + title, state.profileName + " added an action step.");
        showNotice("Task saved.", "success");
      }

      closeModal();
    } catch (e) {
      console.error(e);
      showNotice("Could not save task.", "error", 5000);
      $("saveTaskBtn").disabled = false;
    }
  };
}

async function toggleTask(id) {
  const t = state.tasks.find(x => x.id === id);
  if (!t) return;

  const done = !(t.completed || t.status === "completed");

  try {
    await updateDoc(ref("tasks", id), {
      completed: done,
      status: done ? "completed" : "open",
      updatedAt: serverTimestamp(),
      updatedBy: state.user.email,
      updatedByName: state.profileName,
      completedAt: done ? serverTimestamp() : null,
      completedBy: done ? state.user.email : null,
    });

    if (done) {
      await addTimeline("task_completed", "Task completed: " + (t.title || "Task"), state.profileName + " completed a task.");
    }
  } catch (e) {
    console.error(e);
    showNotice("Could not update task.", "error");
  }
}

async function deleteTask(id) {
  const t = state.tasks.find(x => x.id === id);
  const ok = await confirmAction('Delete "' + ((t && t.title) || "this task") + '"?', "Delete task");

  if (!ok) return;

  try {
    await deleteDoc(ref("tasks", id));
    showNotice("Task deleted.", "success");
  } catch (e) {
    console.error(e);
    showNotice("Could not delete task.", "error");
  }
}
/* ------------------ TIMELINE ------------------ */

function buildTimelineItems() {
  const items = [];

  state.timeline.forEach(t => items.push({
    date: asDate(t.createdAt) || new Date(),
    title: t.title || "Update",
    detail: t.detail || "",
    type: t.type || "update"
  }));

  state.goals.forEach(g => {
    if (g.status === "completed") {
      items.push({
        date: asDate(g.completedAt) || asDate(g.updatedAt) || asDate(g.createdAt) || new Date(),
        title: "Goal completed: " + (g.title || "Goal"),
        detail: g.category || "",
        type: "goal_completed_synth",
        _k: "gdone_" + g.id
      });
    }
  });

  const seen = new Set();

  return items.filter(it => {
    const k = (it._k || it.type) + "|" + it.title + "|" + (it.date ? it.date.toISOString().slice(0,16) : "");
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).sort((a,b) => b.date - a.date);
}

function renderTimeline() {
  const items = buildTimelineItems();
  const root = $("timelineList");

  if (!items.length) {
    root.innerHTML = '<div class="of-empty"><span class="of-empty-icon">🗓️</span><h4>No timeline moments yet</h4><p>Your goals, decisions, and milestones will appear here.</p></div>';
    return;
  }

  root.innerHTML = items.map(it =>
    '<div class="of-timeline-item">' +
      '<div class="of-timeline-dot"></div>' +
      '<div class="of-timeline-date">' + esc(fmtDate(it.date)) + '</div>' +
      '<div class="of-timeline-card"><h4>' + esc(it.title) + '</h4>' +
      (it.detail ? '<p>' + esc(it.detail) + '</p>' : '') +
      '</div>' +
    '</div>'
  ).join("");
}

/* ------------------ LETTERS ------------------ */

function letterStatus(letter) {
  const unlock = asDate(letter.unlockAt) || asDate(letter.unlockDate);
  if (!unlock) return { locked:false };

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const u = new Date(unlock.getFullYear(), unlock.getMonth(), unlock.getDate());

  return { locked: u > today, unlockDate: u };
}

function renderLetters() {
  const items = [...state.letters].sort((a,b) =>
    (asDate(a.unlockDate)?.getTime() || 9e15) - (asDate(b.unlockDate)?.getTime() || 9e15) ||
    (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)
  );

  const root = $("lettersList");

  if (!items.length) {
    root.innerHTML = '<div class="of-empty"><span class="of-empty-icon">💌</span><h4>No letters yet</h4><p>Write a message to your future selves and lock it until the right day.</p></div>';
    return;
  }

  root.innerHTML = items.map(l => {
    const st = letterStatus(l);
    const isAuthor = (l.createdBy || "").toLowerCase() === (state.user.email || "").toLowerCase();
    const isPrivate = l.visibility === "private";
    const author = ownerName(ownerKey(l.createdBy));

    let bodyHtml = "";

    if (st.locked) {
      bodyHtml = '<div class="of-letter-locked"><span class="lock-icon">🔒</span>This letter is sealed until <strong>' + esc(fmtDate(l.unlockDate)) + '</strong>.' +
        (isAuthor ? '<div style="margin-top:6px;font-size:10px;">You wrote this letter. It will open on the unlock date.</div>' : '') +
        '</div>';
    } else if (isPrivate && !isAuthor) {
      bodyHtml = '<div class="of-letter-locked"><span class="lock-icon">💜</span>This is a private letter from ' + esc(author) + '.<div style="margin-top:6px;font-size:10px;">Only the author can read it.</div></div>';
    } else {
      bodyHtml = '<div class="of-letter-body">' + esc(l.body || "") + '</div><div class="of-letter-author">— ' + esc(author) + '</div>';
    }

    return '<article class="of-card of-letter">' +
      '<div class="of-card-top"><div style="min-width:0"><h3 class="of-card-title">' + esc(l.title || "Letter") + '</h3></div>' +
        (st.locked ? '<span class="of-badge warn">Locked</span>' : '<span class="of-badge success">Unlocked</span>') +
      '</div>' +
      '<div class="of-badges"><span class="of-badge">' + esc(author) + '</span>' +
        (isPrivate ? '<span class="of-badge">Private</span>' : '<span class="of-badge">Shared</span>') +
      '</div>' +
      '<div class="of-meta"><span>🔓 Unlocks: ' + esc(fmtDate(l.unlockDate)) + '</span></div>' +
      bodyHtml +
      '<div class="of-card-actions">' +
        (isAuthor ? '<button class="of-btn-secondary of-btn-sm" data-action="edit-letter" data-id="' + esc(l.id) + '">Edit</button>' : '') +
        (isAuthor ? '<button class="of-btn-danger of-btn-sm" data-action="delete-letter" data-id="' + esc(l.id) + '">Delete</button>' : '') +
      '</div>' +
    '</article>';
  }).join("");
}

function letterForm(letter) {
  const l = letter || {};

  return '' +
    '<div class="of-field"><label>Letter title *</label><input class="of-input" id="letterTitle" maxlength="100" value="' + esc(l.title || "") + '" placeholder="Dear future us..."></div>' +
    '<div class="of-field"><label>Message *</label><textarea class="of-textarea" id="letterBody" maxlength="5000" style="min-height:140px" placeholder="Write your letter...">' + esc(l.body || "") + '</textarea></div>' +
    '<div class="of-field-row">' +
      '<div class="of-field"><label>Unlock date *</label><input class="of-input" id="letterUnlock" type="date" value="' + esc(toDateInput(l.unlockDate) || todayISO()) + '"></div>' +
      '<div class="of-field"><label>Visibility</label><select class="of-input" id="letterVisibility">' +
        '<option value="shared" ' + (!l.visibility || l.visibility === "shared" ? "selected" : "") + '>Shared (both can read after unlock)</option>' +
        '<option value="private" ' + (l.visibility === "private" ? "selected" : "") + '>Private (only me after unlock)</option>' +
      '</select></div>' +
    '</div>' +
    '<div class="of-help">Locked letters cannot be read before the unlock date. Choose a future date to seal it.</div>';
}

async function openLetterModal(letter) {
  openModal(
    letter ? "Edit letter" : "Write a letter",
    letterForm(letter),
    '<button class="of-btn-ghost" id="cancelLetterBtn">Cancel</button>' +
    '<button class="of-btn-primary" id="saveLetterBtn">' + (letter ? "Save changes" : "Seal letter") + '</button>'
  );

  $("cancelLetterBtn").onclick = closeModal;

  $("saveLetterBtn").onclick = async () => {
    const title = $("letterTitle").value.trim();
    const body = $("letterBody").value.trim();
    const unlock = $("letterUnlock").value;

    if (!title) {
      showNotice("Please enter a title.", "error");
      return;
    }

    if (!body) {
      showNotice("Please write your letter.", "error");
      return;
    }

    if (!unlock) {
      showNotice("Please choose an unlock date.", "error");
      return;
    }

    const unlockAt = Timestamp.fromDate(new Date(unlock + "T00:00:00"));

    const payload = {
      title,
      body,
      unlockDate: unlock,
      unlockAt,
      visibility: $("letterVisibility").value,
      coupleId: COUPLE_ID,
      updatedAt: serverTimestamp(),
      updatedBy: state.user.email,
      updatedByName: state.profileName,
    };

    $("saveLetterBtn").disabled = true;

    try {
      if (letter) {
        await updateDoc(ref("letters", letter.id), payload);
        showNotice("Letter updated.", "success");
      } else {
        payload.createdAt = serverTimestamp();
        payload.createdBy = state.user.email;
        payload.createdByName = state.profileName;
        payload.author = state.profileName;

        await addDoc(col("letters"), payload);

        await addTimeline(
          "letter",
          "Letter sealed: " + title,
          state.profileName + " wrote a letter to the future (unlocks " + fmtDate(unlock) + ")."
        );

        showNotice("Letter sealed.", "success");
      }

      closeModal();
    } catch (e) {
      console.error(e);
      showNotice("Could not save letter.", "error", 5000);
      $("saveLetterBtn").disabled = false;
    }
  };
}

async function deleteLetter(id) {
  const l = state.letters.find(x => x.id === id);
  if (!l) return;

  if ((l.createdBy || "").toLowerCase() !== (state.user.email || "").toLowerCase()) {
    showNotice("Only the author can delete this letter.", "error");
    return;
  }

  const ok = await confirmAction('Delete "' + (l.title || "this letter") + '"?', "Delete letter");
  if (!ok) return;

  try {
    await deleteDoc(ref("letters", id));
    showNotice("Letter deleted.", "success");
  } catch (e) {
    console.error(e);
    showNotice("Could not delete letter.", "error");
  }
}
/* ------------------ NAV / EVENTS / INIT ------------------ */

function setActiveTab(tab) {
  state.activeTab = tab;

  document.querySelectorAll(".of-tab").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.tab === tab);
  });

  document.querySelectorAll(".of-panel").forEach(p => {
    p.classList.toggle("active", p.id === "panel-" + tab);
  });

  render();
}

function bindEvents() {
  document.querySelectorAll(".of-tab").forEach(btn => {
    btn.addEventListener("click", () => setActiveTab(btn.dataset.tab));
  });

  $("btnAddGoal").addEventListener("click", () => openGoalModal(null));
  $("btnAddPlan").addEventListener("click", () => openPlanModal(null));
  $("btnAddContribution").addEventListener("click", () => openContributionModal(null));
  $("btnAddDream").addEventListener("click", () => openDreamModal(null));
  $("btnAddDiscussion").addEventListener("click", () => openDiscussionModal(null));
  $("btnAddTask").addEventListener("click", () => openTaskModal(null));
  $("btnAddLetter").addEventListener("click", () => openLetterModal(null));

  $("goalFilterStatus").addEventListener("change", renderGoals);
  $("goalFilterCategory").addEventListener("change", renderGoals);
  $("dreamFilterCategory").addEventListener("change", renderDreams);
  $("taskFilterStatus").addEventListener("change", renderTasks);

  $("ofModalClose").addEventListener("click", closeModal);

  $("ofModal").addEventListener("click", (e) => {
    if (e.target === $("ofModal")) closeModal();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && $("ofModal").classList.contains("show")) {
      closeModal();
    }
  });

  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;

    const action = btn.dataset.action;
    const id = btn.dataset.id;

    try {
      switch (action) {
        case "edit-goal": {
          const g = state.goals.find(x => x.id === id);
          if (g) openGoalModal(g);
          break;
        }

        case "delete-goal":
          await deleteGoal(id);
          break;

        case "goal-status":
          await setGoalStatus(id, btn.dataset.status);
          break;

        case "toggle-milestone":
          await toggleGoalMilestone(btn.dataset.goalId, btn.dataset.msId, btn.checked);
          break;

        case "edit-plan": {
          const p = state.plans.find(x => x.id === id);
          if (p) openPlanModal(p);
          break;
        }

        case "delete-plan":
          await deletePlan(id);
          break;

        case "edit-contribution": {
          const c = state.contributions.find(x => x.id === id);
          if (c) openContributionModal(c);
          break;
        }

        case "delete-contribution":
          await deleteContribution(id);
          break;

        case "edit-dream": {
          const d = state.dreams.find(x => x.id === id);
          if (d) openDreamModal(d);
          break;
        }

        case "delete-dream":
          await deleteDream(id);
          break;

        case "edit-discussion": {
          const d = state.discussions.find(x => x.id === id);
          if (d) openDiscussionModal(d);
          break;
        }

        case "delete-discussion":
          await deleteDiscussion(id);
          break;

        case "reply-discussion":
          await replyToDiscussion(id);
          break;

        case "status-discussion":
          await setDiscussionStatus(id, btn.dataset.status);
          break;

        case "decision-discussion":
          await setDiscussionDecision(id);
          break;

        case "convert-discussion":
          await convertDiscussionToGoal(id);
          break;

        case "edit-task": {
          const t = state.tasks.find(x => x.id === id);
          if (t) openTaskModal(t);
          break;
        }

        case "delete-task":
          await deleteTask(id);
          break;

        case "toggle-task":
          await toggleTask(id);
          break;

        case "edit-letter": {
          const l = state.letters.find(x => x.id === id);
          if (l) openLetterModal(l);
          break;
        }

        case "delete-letter":
          await deleteLetter(id);
          break;

        default:
          break;
      }
    } catch (err) {
      console.error("Action failed", action, err);
      showNotice("Something went wrong. Please try again.", "error");
    }
  });

  // Enter to send discussion reply
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;

    const input = e.target.closest("[id^='reply-input-']");
    if (!input) return;

    e.preventDefault();

    const id = input.id.replace("reply-input-", "");
    replyToDiscussion(id);
  });
}

function subscribeAll() {
  // Goals
  state.unsubs.push(
    onSnapshot(
      query(col("goals"), orderBy("createdAt", "desc")),
      (snap) => {
        state.goals = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        state.goalsLoaded = true;
        state.loaded.goals = true;
        render();
      },
      (err) => {
        console.error("goals listener", err);
        state.goalsLoaded = true;
        state.loaded.goals = true;
        showNotice(
          "Could not load goals. " + (err && err.message ? err.message : "Check Firestore rules/connection."),
          "error",
          7000
        );
        renderGoals();
      }
    )
  );

  // Finance plans
  state.unsubs.push(
    onSnapshot(
      query(col("financePlans"), orderBy("createdAt", "desc")),
      (snap) => {
        state.plans = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        state.loaded.plans = true;
        render();
      },
      (err) => {
        console.error("plans listener", err);
        state.loaded.plans = true;
        showNotice("Could not load finance plans. " + (err?.message || ""), "error", 5000);
        render();
      }
    )
  );

  // Contributions
  state.unsubs.push(
    onSnapshot(
      query(col("financeContributions"), orderBy("createdAt", "desc")),
      (snap) => {
        state.contributions = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        state.loaded.contributions = true;
        render();
      },
      (err) => {
        console.error("contributions listener", err);
        state.loaded.contributions = true;
        showNotice("Could not load contributions. " + (err?.message || ""), "error", 5000);
        render();
      }
    )
  );

  // Dreams
  state.unsubs.push(
    onSnapshot(
      query(col("dreams"), orderBy("createdAt", "desc")),
      (snap) => {
        state.dreams = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        state.loaded.dreams = true;
        render();
      },
      (err) => {
        console.error("dreams listener", err);
        state.loaded.dreams = true;
        showNotice("Could not load dreams. " + (err?.message || ""), "error", 5000);
        render();
      }
    )
  );

  // Discussions
  state.unsubs.push(
    onSnapshot(
      query(col("discussions"), orderBy("createdAt", "desc")),
      (snap) => {
        state.discussions = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        state.loaded.discussions = true;
        render();
      },
      (err) => {
        console.error("discussions listener", err);
        state.loaded.discussions = true;
        showNotice("Could not load discussions. " + (err?.message || ""), "error", 5000);
        render();
      }
    )
  );

  // Tasks
  state.unsubs.push(
    onSnapshot(
      query(col("tasks"), orderBy("createdAt", "desc")),
      (snap) => {
        state.tasks = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        state.loaded.tasks = true;
        render();
      },
      (err) => {
        console.error("tasks listener", err);
        state.loaded.tasks = true;
        showNotice("Could not load tasks. " + (err?.message || ""), "error", 5000);
        render();
      }
    )
  );

  // Letters
  state.unsubs.push(
    onSnapshot(
      query(col("letters"), orderBy("createdAt", "desc")),
      (snap) => {
        state.letters = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        state.loaded.letters = true;
        render();
      },
      (err) => {
        console.error("letters listener", err);
        state.loaded.letters = true;
        showNotice("Could not load letters. " + (err?.message || ""), "error", 5000);
        render();
      }
    )
  );

  // Timeline
  state.unsubs.push(
    onSnapshot(
      query(col("timeline"), orderBy("createdAt", "desc"), limit(80)),
      (snap) => {
        state.timeline = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        state.loaded.timeline = true;

        if (state.activeTab === "timeline") {
          renderTimeline();
        }
      },
      (err) => {
        console.error("timeline listener", err);
        state.loaded.timeline = true;
        showNotice("Could not load timeline. " + (err?.message || ""), "error", 5000);

        if (state.activeTab === "timeline") {
          renderTimeline();
        }
      }
    )
  );
}

function clearSubs() {
  state.unsubs.forEach(u => {
    try { u(); } catch {}
  });

  state.unsubs = [];
}

async function bootstrap() {
  bindEvents();
  setActiveTab("goals");
  renderHero();

  if (location.protocol === "file:") {
    showNotice(
      "Our Future needs to be opened on http://localhost (not file://) so it can load Firebase and sync.",
      "error",
      0
    );
  }

  onAuthStateChanged(auth, async (user) => {
    clearSubs();

    if (!user) {
      window.location.href = "index.html";
      return;
    }

    const email = (user.email || "").toLowerCase();

    if (!ALLOWED.includes(email)) {
      showNotice("This account is not part of this Classen Purple space.", "error", 6000);
      setTimeout(() => {
        window.location.href = "index.html";
      }, 1200);
      return;
    }

    state.user = user;
    state.profileKey = ownerKey(email);
    state.profileName = ownerName(state.profileKey);

    try {
      const userDoc = await getDoc(doc(db, "users", user.uid));

      if (userDoc.exists()) {
        const d = userDoc.data();

        if (d.displayName) {
          state.profileName = d.displayName +
            (state.profileKey === "baby" ? " ❤️" : state.profileKey === "hubby" ? " 💜" : "");
        }
      }
    } catch (e) {
      // Ignore missing optional user profile.
    }

    hideNotice();
    subscribeAll();
  });
}

bootstrap();