
import { auth, db } from "./firebase.js";

import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
  doc,
  getDoc,
  collection,
  query,
  where,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const allowedProfiles = {
  "m.classen@gmail.com": { name: "Baby ❤️" },
  "d.classen@gmail.com": { name: "Hubby 💜" }
};

const CHAT_ID = "classen-purple-private";
let unreadChatUnsubscribe = null;
let initialUnreadLoaded = false;
let lastUnreadCount = 0;
const homeMessageSound = new Audio("sounds/message.mp3");
homeMessageSound.preload = "auto";

function playHomeMessageSound() {
  try {
    homeMessageSound.currentTime = 0;
    const p = homeMessageSound.play();
    if (p && typeof p.catch === "function") p.catch(() => {});
  } catch (_) {}
}

function ensureChatBadges() {
  const chatCard = document.querySelector('.home-card[href="chat.html"]');
  if (chatCard && !chatCard.querySelector(".home-chat-badge")) {
    const badge = document.createElement("span");
    badge.className = "home-chat-badge hidden";
    badge.textContent = "0";
    chatCard.style.position = "relative";
    chatCard.appendChild(badge);
  }
  const bottomChat = document.querySelector('.bottom-link[href="chat.html"]');
  if (bottomChat && !bottomChat.querySelector(".home-chat-badge")) {
    const badge = document.createElement("span");
    badge.className = "home-chat-badge home-chat-badge-nav hidden";
    badge.textContent = "0";
    bottomChat.style.position = "relative";
    bottomChat.appendChild(badge);
  }
}

function setUnreadBadge(count) {
  ensureChatBadges();
  document.querySelectorAll(".home-chat-badge").forEach((badge) => {
    badge.textContent = String(count);
    badge.classList.toggle("hidden", count <= 0);
  });
}

function startUnreadChatListener(user) {
  unreadChatUnsubscribe?.();
  initialUnreadLoaded = false;
  lastUnreadCount = 0;
  const messagesRef = collection(db, "chats", CHAT_ID, "messages");
  const q = query(messagesRef, where("senderUID", "!=", user.uid));
  unreadChatUnsubscribe = onSnapshot(q, (snapshot) => {
    let unread = 0;
    snapshot.docs.forEach((d) => {
      const msg = d.data();
      if (msg.status !== "read") unread += 1;
    });
    setUnreadBadge(unread);
    if (initialUnreadLoaded && unread > lastUnreadCount) playHomeMessageSound();
    initialUnreadLoaded = true;
    lastUnreadCount = unread;
  }, (error) => {
    console.warn("Home unread chat listener error:", error);
  });
}

// Relationship start date
const relationshipStart = new Date(2026, 5, 26);

function updateCounter() {
  const today = new Date();

  const start = new Date(
    relationshipStart.getFullYear(),
    relationshipStart.getMonth(),
    relationshipStart.getDate()
  );

  const current = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );

  const days = Math.max(
    0,
    Math.floor((current - start) / 86400000)
  );

  document.getElementById("relationshipDays").textContent =
    days.toLocaleString();

  updateAnniversaryCounter(current);
}

function updateAnniversaryCounter(currentDate) {
  const target = new Date(2027, 0, 11); // 11 Jan 2027 (200 days from 26 Jun 2026 = 199-day offset)
  const current = new Date(
    currentDate.getFullYear(),
    currentDate.getMonth(),
    currentDate.getDate()
  );
  const diff = Math.floor((target - current) / 86400000);
  const valueEl = document.getElementById("daysToAnniversary");
  const labelEl = document.getElementById("daysToAnniversaryLabel");
  const wrap = document.getElementById("anniversaryCounter");
  if (!valueEl || !labelEl) return;

  if (diff > 0) {
    valueEl.textContent = diff.toLocaleString();
    labelEl.textContent = diff === 1 ? "day to go" : "days to go";
    wrap?.classList.remove("is-today", "is-past");
  } else if (diff === 0) {
    valueEl.textContent = "0";
    labelEl.textContent = "it's today 🎉";
    wrap?.classList.add("is-today");
    wrap?.classList.remove("is-past");
  } else {
    valueEl.textContent = Math.abs(diff).toLocaleString();
    labelEl.textContent = Math.abs(diff) === 1 ? "day since" : "days since";
    wrap?.classList.add("is-past");
    wrap?.classList.remove("is-today");
  }
}

function ordinalDay(day) {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  switch (day % 10) {
    case 1: return `${day}st`;
    case 2: return `${day}nd`;
    case 3: return `${day}rd`;
    default: return `${day}th`;
  }
}

function formatDisplayDate(date) {
  const d = date instanceof Date ? date : new Date(date);
  const month = d.toLocaleDateString("en-GB", { month: "long" });
  return `${ordinalDay(d.getDate())} ${month}, ${d.getFullYear()}`;
}

function sameLocalDay(a, b) {
  return a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate();
}

let dateTicker = null;
let dateMidnightTimer = null;
let lastRenderedDateKey = "";

function animateDateTo(el, targetDate) {
  const target = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate());
  const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finalText = formatDisplayDate(target);

  if (dateTicker) {
    clearInterval(dateTicker);
    dateTicker = null;
  }

  if (prefersReduced) {
    el.textContent = finalText;
    el.classList.remove("is-rolling");
    return;
  }

  // Speed up from the start of the year to today's date.
  const start = new Date(target.getFullYear(), 0, 1);
  const totalDays = Math.max(1, Math.round((target - start) / 86400000));
  const duration = 1800;
  const startTime = performance.now();
  el.classList.add("is-rolling");
  el.textContent = formatDisplayDate(start);

  dateTicker = setInterval(() => {
    const elapsed = performance.now() - startTime;
    const t = Math.min(1, elapsed / duration);
    // Ease-in: starts slow, speeds up toward the current date.
    const eased = t * t * t;
    const dayOffset = Math.min(totalDays, Math.floor(totalDays * eased));
    const current = new Date(start.getFullYear(), 0, 1 + dayOffset);
    if (current > target) current.setTime(target.getTime());
    el.textContent = formatDisplayDate(current);

    if (t >= 1) {
      clearInterval(dateTicker);
      dateTicker = null;
      el.textContent = finalText;
      el.classList.remove("is-rolling");
      el.classList.remove("is-pop");
      void el.offsetWidth; // restart pop animation
      el.classList.add("is-pop");
    }
  }, 24);
}

function scheduleDateRefresh() {
  if (dateMidnightTimer) {
    clearTimeout(dateMidnightTimer);
    dateMidnightTimer = null;
  }
  const now = new Date();
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 2);
  const ms = Math.max(1000, nextMidnight.getTime() - now.getTime());
  dateMidnightTimer = setTimeout(() => {
    updateTodayDate({ animate: false });
    updateCounter();
    scheduleDateRefresh();
  }, ms);
}

function updateTodayDate(options = {}) {
  const el = document.getElementById("todayDate");
  if (!el) return;
  const now = new Date();
  const key = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  if (key === lastRenderedDateKey && !options.force) return;
  lastRenderedDateKey = key;

  const shouldAnimate = options.animate !== false && !el.dataset.animated;
  if (shouldAnimate) {
    el.dataset.animated = "1";
    animateDateTo(el, now);
  } else {
    if (dateTicker) { clearInterval(dateTicker); dateTicker = null; }
    el.classList.remove("is-rolling");
    el.textContent = formatDisplayDate(now);
  }
  scheduleDateRefresh();
}

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.replace("index.html");
    return;
  }

  const email = (user.email || "").toLowerCase();
  const profile = allowedProfiles[email];

  if (!profile) {
    await signOut(auth);
    window.location.replace("index.html");
    return;
  }

  const nameElement = document.getElementById("userName");
  nameElement.textContent = profile.name;

  try {
    const profileSnapshot = await getDoc(
      doc(db, "users", user.uid)
    );

    if (profileSnapshot.exists()) {
      const savedName = profileSnapshot.data().displayName;

      if (savedName) {
        nameElement.textContent = savedName;
      }
    }
  } catch (error) {
    console.error("Profile loading error:", error);
  }

  updateCounter();
  updateTodayDate();
  startUnreadChatListener(user);
  initLoveNote();
  initHomeDelight();
});

const LOVE_NOTES = [
  "You are my favorite place to be. 💜",
  "Every little moment with you matters.",
  "We make ordinary days feel special.",
  "One smile from you changes my whole mood.",
  "Still choosing you, always. ❤️",
  "You + me = my favorite story.",
  "Thank you for being my safe place.",
  "Our love makes this app feel like home."
];

function initLoveNote() {
  const text = document.getElementById("loveNoteText");
  const btn = document.getElementById("nextLoveNote");
  if (!text) return;
  const pick = () => LOVE_NOTES[Math.floor(Math.random() * LOVE_NOTES.length)];
  text.textContent = pick();
  btn?.addEventListener("click", () => {
    text.textContent = pick();
    if (typeof window.cpConfetti === "function") window.cpConfetti(10);
  });
}

function initHomeDelight() {
  const heart = document.querySelector(".counter-heart, .header-decoration, .brand-icon");
  heart?.addEventListener("click", (e) => {
    if (typeof window.cpBurstHearts === "function") window.cpBurstHearts(e.clientX, e.clientY);
  });
  const title = document.querySelector(".welcome-area h1");
  title?.addEventListener("click", (e) => {
    if (typeof window.cpBurstHearts === "function") window.cpBurstHearts(e.clientX, e.clientY);
  });
}

