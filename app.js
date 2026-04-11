const navTriggers = document.querySelectorAll("[data-page]");
const pages = document.querySelectorAll(".page");
const navButtons = document.querySelectorAll(".nav-group .nav-link");

function easeOutCubic(progress) {
  return 1 - Math.pow(1 - progress, 3);
}

function animateCounts(scope) {
  const counters = scope.querySelectorAll("[data-count]");
  counters.forEach((counter) => {
    const target = Number(counter.dataset.count);
    const duration = 760;
    const start = performance.now();

    function tick(now) {
      const progress = Math.min((now - start) / duration, 1);
      counter.textContent = Math.round(target * easeOutCubic(progress));
      if (progress < 1) requestAnimationFrame(tick);
    }

    counter.textContent = "0";
    requestAnimationFrame(tick);
  });
}

function animateRings(scope) {
  const rings = scope.querySelectorAll("[data-ring]");
  rings.forEach((ring) => {
    const target = Number(ring.dataset.ring);
    const duration = 820;
    const start = performance.now();

    function tick(now) {
      const progress = Math.min((now - start) / duration, 1);
      const value = target * easeOutCubic(progress);
      ring.style.setProperty("--ring-value", `${(value / 100) * 360}deg`);
      if (progress < 1) requestAnimationFrame(tick);
    }

    ring.style.setProperty("--ring-value", "0deg");
    requestAnimationFrame(tick);
  });
}

function animatePageStats(page) {
  animateCounts(page);
  animateRings(page);
}

function showPage(pageId) {
  const pageAliases = {
    landing: "home",
    dashboard: "profile",
    settings: "profile",
  };
  pageId = pageAliases[pageId] || pageId;
  const activePage = document.getElementById(pageId);

  pages.forEach((page) => {
    page.classList.toggle("active", page.id === pageId);
  });

  navButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.page === pageId);
  });

  window.history.replaceState(null, "", `#${pageId}`);
  window.scrollTo({ top: 0, behavior: "smooth" });

  if (activePage) {
    animatePageStats(activePage);
  }
}

navTriggers.forEach((trigger) => {
  trigger.addEventListener("click", (event) => {
    const pageId = trigger.dataset.page;
    if (!pageId) return;
    event.preventDefault();
    showPage(pageId);
  });
});

const initialPage = window.location.hash.replace("#", "");
if (initialPage && document.getElementById(initialPage)) {
  showPage(initialPage);
} else {
  const firstPage = document.querySelector(".page.active");
  if (firstPage) animatePageStats(firstPage);
}

const statusItems = document.querySelectorAll(".status-strip span");
let statusIndex = 0;

setInterval(() => {
  if (!statusItems.length) return;
  statusItems[statusIndex].classList.remove("active");
  statusIndex = (statusIndex + 1) % statusItems.length;
  statusItems[statusIndex].classList.add("active");
}, 2200);

const networkNodes = document.querySelectorAll(".network-graph .node");
const profileCard = document.querySelector(".profile-card");

const profiles = {
  Priya: {
    name: "Priya Raman",
    role: "APM - Stripe",
    background: "University PM club",
    interests: "Fintech, AI tooling",
    connect: "Intro request - LinkedIn",
  },
  Recruiter: {
    name: "Jordan Ellis",
    role: "University Recruiter - OpenAI",
    background: "AI product events",
    interests: "Research tooling, early talent",
    connect: "Premium unlock required",
  },
  Alumni: {
    name: "Mateo Alvarez",
    role: "Product Analyst - Ramp",
    background: "Same major and campus org",
    interests: "Data products, experimentation",
    connect: "Warm alumni note",
  },
  Mentor: {
    name: "Nia Brooks",
    role: "Senior PM - Notion",
    background: "Shared design systems interest",
    interests: "Product craft, collaboration",
    connect: "Premium mentor request",
  },
  Peer: {
    name: "Sam Taylor",
    role: "PM Fellow - StudyLoop",
    background: "Similar EdTech projects",
    interests: "Growth, student tools",
    connect: "Practice partner invite",
  },
  Maya: {
    name: "Maya Chen",
    role: "Student - Product and analytics",
    background: "InterviewSim profile owner",
    interests: "AI products, fintech, EdTech",
    connect: "Your career map center",
  },
};

function renderProfile(label) {
  const profile = profiles[label];
  if (!profile || !profileCard) return;

  profileCard.innerHTML = `
    <span class="premium-badge">Premium insight</span>
    <h3>${profile.name}</h3>
    <p>${profile.role}</p>
    <div class="profile-row"><span>Shared background</span><b>${profile.background}</b></div>
    <div class="profile-row"><span>Interests</span><b>${profile.interests}</b></div>
    <div class="profile-row"><span>Connect</span><b>${profile.connect}</b></div>
    <button class="secondary-btn full">Draft outreach</button>
  `;
}

networkNodes.forEach((node) => {
  node.addEventListener("click", () => renderProfile(node.textContent.trim()));
});
