// ============================================================================
// app.js — CSSS Session Auth, Login Gate, Member Portal, and Admin CRUD
// ============================================================================

const SESSION_KEY = "club_session";
const ADMIN_DEMO_ID = "admin";
const ADMIN_DEMO_PIN = "1234";

// In-memory arrays for quick filtering and rendering   


let currentMembers = [];
let currentEvents = [];
let currentAnnouncements = [];
let currentActivities = [];
let activeAnnouncementFilter = "All";

// ----------------------------------------------------------------------------
// Session & Role Access Helpers
// ----------------------------------------------------------------------------

// Read the current logged-in session ({ role, name, ... }) or null
function getSession() {
    try {
        const raw = localStorage.getItem(SESSION_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
}

// Save the logged-in user session
function saveSession(sessionData) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(sessionData));
}

// Clear session and return to the Login Screen on index.html
function logout() {
    localStorage.removeItem(SESSION_KEY);
    window.location.href = "index.html";
}

// Enforce strict role access on member.html and admin.html
function checkPageAccess(requiredRole) {
    const session = getSession();
    if (!session || session.role !== requiredRole) {
        window.location.replace("index.html");
        return null;
    }
    return session;
}

// ----------------------------------------------------------------------------
// Shared Formatting, Feedback, & Data Loaders
// ----------------------------------------------------------------------------

// Escape user-provided text before inserting into HTML templates
function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

// Show a success or error banner in any page container
function showBanner(elementId, message, type = "success") {
    const banner = document.getElementById(elementId);
    if (!banner) return;

    if (!message) {
        banner.textContent = "";
        banner.className = "feedback-banner hidden";
        return;
    }

    banner.textContent = message;
    banner.className = `feedback-banner ${type}`;
}

// Map record status or category names to Oxford Dark Slate badge classes
function getBadgeClass(label) {
    if (label === "Completed") return "badge-active";
    if (label === "Urgent") return "badge-urgent";
    if (label === "Ongoing") return "badge-pinned";
    return "badge-notice";
}

// Update the storage mode indicator in the page footer/header
function updateStorageModeLabel() {
    const labelEl = document.getElementById("storage-mode-label");
    if (!labelEl) return;
    labelEl.textContent = isSupabaseConfigured()
        ? "Supabase PostgreSQL (Live)"
        : "Supabase Not Configured (Set keys in db.js)";
}

// Sort announcements: pinned first, then Urgent, then newest ID first
function sortAnnouncements(list) {
    return [...list].sort((a, b) => {
        if (Boolean(a.is_pinned) !== Boolean(b.is_pinned)) {
            return a.is_pinned ? -1 : 1;
        }
        if (a.category !== b.category) {
            return a.category === "Urgent" ? -1 : 1;
        }
        return Number(b.id) - Number(a.id);
    });
}

async function loadMembers() {
    currentMembers = await getAll("members");
    return currentMembers;
}

async function loadEvents() {
    currentEvents = await getAll("events");
    return currentEvents;
}

async function loadAnnouncements() {
    currentAnnouncements = await getAll("announcements");
    return currentAnnouncements;
}

async function loadActivities() {
    currentActivities = await getAll("activities");
    return currentActivities;
}

// ----------------------------------------------------------------------------
// 1. Login-First Screen & Authenticated Overview (index.html)
// ----------------------------------------------------------------------------

function renderIndexHeaderNav() {
    const nav = document.getElementById("index-header-nav");
    if (!nav) return;

    const session = getSession();

    if (session && session.role === "member") {
        nav.innerHTML = `
            <a href="index.html" class="nav-link active">Club Overview</a>
            <a href="member.html" class="nav-link">Member Portal</a>
            <span class="session-pill">${escapeHtml(session.name)}</span>
            <button type="button" id="logout-btn" class="btn btn-sm btn-danger">Logout</button>
        `;
        document.getElementById("logout-btn").addEventListener("click", logout);
        return;
    }

    if (session && session.role === "admin") {
        nav.innerHTML = `
            <a href="index.html" class="nav-link active">Club Overview</a>
            <a href="admin.html" class="nav-link">Admin Console</a>
            <span class="session-pill admin">Admin</span>
            <button type="button" id="reset-demo-btn" class="btn btn-sm">Reset Demo Data</button>
            <button type="button" id="logout-btn" class="btn btn-sm btn-danger">Logout</button>
        `;
        document.getElementById("logout-btn").addEventListener("click", logout);
        wireResetDemoButton();
        return;
    }

    // Logged-out visitors see only Sign In + Reset Demo Data (no club data)
    nav.innerHTML = `
        <a href="index.html" class="nav-link active">Sign In</a>
        <button type="button" id="reset-demo-btn" class="btn btn-sm">Reset Demo Data</button>
    `;
    wireResetDemoButton();
}

function renderActiveSessionBanner() {
    const box = document.getElementById("active-session-box");
    if (!box) return;

    const session = getSession();
    if (!session) return;

    const targetHref = session.role === "admin" ? "admin.html" : "member.html";
    const targetLabel = session.role === "admin" ? "Open Admin Console" : "Open Member Portal";

    box.innerHTML = `
        <div>Signed in as <strong>${escapeHtml(session.name)}</strong> (${escapeHtml(session.role)}).</div>
        <div style="margin-top: 0.65rem; display: flex; gap: 0.5rem; flex-wrap: wrap;">
            <a href="${targetHref}" class="btn btn-primary btn-sm">${targetLabel} &rarr;</a>
            <button type="button" id="banner-logout-btn" class="btn btn-sm btn-danger">Logout</button>
        </div>
    `;

    document.getElementById("banner-logout-btn").addEventListener("click", logout);
}

function renderPublicEvents() {
    const container = document.getElementById("public-events-list");
    if (!container) return;

    if (currentEvents.length === 0) {
        container.innerHTML = `<div class="empty-state">No upcoming events scheduled yet.</div>`;
        return;
    }

    container.innerHTML = currentEvents.map((ev) => {
        const maxSeats = Number(ev.max_seats) || 0;
        const registered = Number(ev.registered_count) || 0;
        const seatsLeft = Math.max(0, maxSeats - registered);

        return `
            <article class="editorial-card">
                <div class="card-top">
                    <h3 class="card-title">${escapeHtml(ev.title)}</h3>
                    <span class="badge badge-notice">${seatsLeft} seats left</span>
                </div>
                <div class="card-meta-row">
                    <span><strong>Date:</strong> <span class="mono">${escapeHtml(ev.event_date)}</span></span>
                    <span><strong>Time:</strong> <span class="mono">${escapeHtml(ev.event_time)}</span></span>
                    <span><strong>Venue:</strong> ${escapeHtml(ev.venue)}</span>
                    <span class="mono">${registered} / ${maxSeats} registered</span>
                </div>
            </article>
        `;
    }).join("");
}

function renderPublicAnnouncements() {
    const container = document.getElementById("public-announcements-list");
    if (!container) return;

    const sorted = sortAnnouncements(currentAnnouncements);

    if (sorted.length === 0) {
        container.innerHTML = `<div class="empty-state">No announcements posted yet.</div>`;
        return;
    }

    container.innerHTML = sorted.map((ann) => `
        <article class="editorial-card ${ann.is_pinned ? "pinned" : ""} ${ann.category === "Urgent" ? "urgent" : ""}">
            <div class="card-top">
                <h3 class="card-title">${escapeHtml(ann.title)}</h3>
                <div class="badge-group">
                    ${ann.is_pinned ? `<span class="badge badge-pinned">Pinned</span>` : ""}
                    <span class="badge ${getBadgeClass(ann.category)}">${escapeHtml(ann.category)}</span>
                </div>
            </div>
            <p class="card-body">${escapeHtml(ann.message)}</p>
        </article>
    `).join("");
}

async function refreshAuthenticatedOverview() {
    try {
        const [members, events, announcements, activities] = await Promise.all([
            loadMembers(),
            loadEvents(),
            loadAnnouncements(),
            loadActivities()
        ]);

        document.getElementById("count-members").textContent = members.length;
        document.getElementById("count-events").textContent = events.length;
        document.getElementById("count-announcements").textContent = announcements.length;
        document.getElementById("count-activities").textContent = activities.length;

        renderPublicEvents();
        renderPublicAnnouncements();
    } catch (error) {
        showBanner("overview-feedback", error.message, "error");
    }
}

function showLoginError(message) {
    showBanner("login-error", message, "error");
}

function handleLogin() {
    const memberTabBtn = document.getElementById("login-tab-member");
    const adminTabBtn = document.getElementById("login-tab-admin");
    const memberForm = document.getElementById("member-login-form");
    const adminForm = document.getElementById("admin-login-form");

    // Switch between Student Member Login and Club Admin Login
    function switchLoginRole(role) {
        showLoginError("");
        const isMember = role === "member";
        memberTabBtn.classList.toggle("active", isMember);
        adminTabBtn.classList.toggle("active", !isMember);
        memberForm.classList.toggle("hidden", !isMember);
        adminForm.classList.toggle("hidden", isMember);
    }

    memberTabBtn.addEventListener("click", () => switchLoginRole("member"));
    adminTabBtn.addEventListener("click", () => switchLoginRole("admin"));

    // Handle Student Member Login against Supabase members table
    memberForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        showLoginError("");

        const srn = document.getElementById("login-member-srn").value.trim();
        const password = document.getElementById("login-member-password").value;

        if (!srn || !password) {
            showLoginError("Please enter both your SRN and password.");
            return;
        }

        try {
            const matchedMember = await authenticateMember(srn, password);
            if (!matchedMember) {
                showLoginError("Invalid SRN or password. Demo: R25EF001 / pass123.");
                return;
            }

            saveSession({
                role: "member",
                name: matchedMember.full_name,
                roll_no: matchedMember.roll_no,
                email: matchedMember.email
            });
            window.location.href = "member.html";
        } catch (error) {
            showLoginError(error.message);
        }
    });

    // Handle Club Admin Login
    adminForm.addEventListener("submit", (event) => {
        event.preventDefault();
        showLoginError("");

        const adminId = document.getElementById("login-admin-id").value.trim().toLowerCase();
        const adminPin = document.getElementById("login-admin-pin").value.trim();

        if (adminId === ADMIN_DEMO_ID && adminPin === ADMIN_DEMO_PIN) {
            saveSession({
                role: "admin",
                name: "Club Admin"
            });
            window.location.href = "admin.html";
        } else {
            showLoginError("Invalid Admin ID or PIN. Use admin / 1234.");
        }
    });
}

async function initIndexPage() {
    renderIndexHeaderNav();

    const session = getSession();
    const loginGate = document.getElementById("login-gate");
    const authOverview = document.getElementById("authenticated-overview");

    if (!session) {
        // Show ONLY the centered Login Screen when unauthenticated
        loginGate.classList.remove("hidden");
        authOverview.classList.add("hidden");
        handleLogin();
        return;
    }

    // Authenticated users visiting index.html see the club overview + workspace link
    loginGate.classList.add("hidden");
    authOverview.classList.remove("hidden");
    renderActiveSessionBanner();
    await refreshAuthenticatedOverview();
}

// ----------------------------------------------------------------------------
// 2. Student Member Portal (member.html)
// ----------------------------------------------------------------------------

function renderAnnouncements() {
    const container = document.getElementById("member-announcements-list");
    if (!container) return;

    const sorted = sortAnnouncements(currentAnnouncements);
    const filtered = activeAnnouncementFilter === "All"
        ? sorted
        : sorted.filter((item) => item.category === activeAnnouncementFilter);

    if (filtered.length === 0) {
        container.innerHTML = `<div class="empty-state">No announcements match this filter.</div>`;
        return;
    }

    container.innerHTML = filtered.map((ann) => {
        const cardClasses = [
            "editorial-card",
            ann.is_pinned ? "pinned" : "",
            ann.category === "Urgent" ? "urgent" : ""
        ].filter(Boolean).join(" ");

        const pinBadge = ann.is_pinned
            ? `<span class="badge badge-pinned">Pinned</span>`
            : "";

        return `
            <article class="${cardClasses}">
                <div class="card-top">
                    <h3 class="card-title">${escapeHtml(ann.title)}</h3>
                    <div class="badge-group">
                        ${pinBadge}
                        <span class="badge ${getBadgeClass(ann.category)}">${escapeHtml(ann.category)}</span>
                    </div>
                </div>
                <p class="card-body">${escapeHtml(ann.message)}</p>
            </article>
        `;
    }).join("");
}

function renderMemberEvents() {
    const container = document.getElementById("member-events-list");
    if (!container) return;

    if (currentEvents.length === 0) {
        container.innerHTML = `<div class="empty-state">No upcoming events scheduled yet.</div>`;
        return;
    }

    const session = getSession();
    const myRsvps = getMyRsvpIds(session?.roll_no).map(Number);

    container.innerHTML = currentEvents.map((ev) => {
        const maxSeats = Number(ev.max_seats) || 0;
        const registered = Number(ev.registered_count) || 0;
        const seatsLeft = Math.max(0, maxSeats - registered);
        const isRegistered = myRsvps.includes(Number(ev.id));
        const isFull = seatsLeft === 0 && !isRegistered;

        let buttonHtml = `<button type="button" class="btn btn-primary btn-sm" data-rsvp-id="${ev.id}">Register RSVP</button>`;
        if (isRegistered) {
            buttonHtml = `<button type="button" class="btn btn-danger btn-sm" data-rsvp-id="${ev.id}">Cancel RSVP</button>`;
        } else if (isFull) {
            buttonHtml = `<button type="button" class="btn btn-sm" disabled>Session Full</button>`;
        }

        const statusBadge = isRegistered
            ? `<span class="badge badge-active">Registered</span>`
            : `<span class="badge badge-notice">${seatsLeft} seats left</span>`;

        return `
            <article class="editorial-card">
                <div class="card-top">
                    <h3 class="card-title">${escapeHtml(ev.title)}</h3>
                    ${statusBadge}
                </div>
                <div class="card-meta-row">
                    <span><strong>Date:</strong> <span class="mono">${escapeHtml(ev.event_date)}</span></span>
                    <span><strong>Time:</strong> <span class="mono">${escapeHtml(ev.event_time)}</span></span>
                    <span><strong>Venue:</strong> ${escapeHtml(ev.venue)}</span>
                </div>
                <div class="card-actions">
                    <span class="mono muted">${registered} / ${maxSeats} registered</span>
                    ${buttonHtml}
                </div>
            </article>
        `;
    }).join("");
}

async function rsvpEvent(eventId) {
    const targetEvent = currentEvents.find((ev) => Number(ev.id) === Number(eventId));
    if (!targetEvent) return;

    const session = getSession();
    const rollNo = session?.roll_no;
    const myRsvps = getMyRsvpIds(rollNo).map(Number);
    const alreadyRegistered = myRsvps.includes(Number(eventId));
    const currentCount = Number(targetEvent.registered_count) || 0;
    const maxSeats = Number(targetEvent.max_seats) || 0;

    try {
        if (alreadyRegistered) {
            const nextCount = Math.max(0, currentCount - 1);
            await updateEventRsvpCount(eventId, nextCount);
            setMyRsvpIds(rollNo, myRsvps.filter((id) => id !== Number(eventId)));
            showBanner("member-feedback", `RSVP cancelled for "${targetEvent.title}".`);
        } else {
            if (currentCount >= maxSeats) return;
            const nextCount = currentCount + 1;
            await updateEventRsvpCount(eventId, nextCount);
            setMyRsvpIds(rollNo, [...myRsvps, Number(eventId)]);
            showBanner("member-feedback", `RSVP confirmed for "${targetEvent.title}".`);
        }

        await loadEvents();
        renderMemberEvents();
    } catch (error) {
        showBanner("member-feedback", error.message, "error");
    }
}

function renderMemberActivities() {
    const tbody = document.getElementById("member-activities-body");
    if (!tbody) return;

    if (currentActivities.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" class="muted">No club activities logged yet.</td></tr>`;
        return;
    }

    tbody.innerHTML = currentActivities.map((act) => `
        <tr>
            <td><strong>${escapeHtml(act.title)}</strong></td>
            <td>${escapeHtml(act.activity_type)}</td>
            <td>${escapeHtml(act.coordinator)}</td>
            <td><span class="badge ${getBadgeClass(act.status)}">${escapeHtml(act.status)}</span></td>
        </tr>
    `).join("");
}

function renderMemberDirectory(searchQuery = "") {
    const tbody = document.getElementById("member-directory-body");
    if (!tbody) return;

    const query = searchQuery.trim().toLowerCase();
    const filtered = currentMembers.filter((m) => {
        if (!query) return true;
        return (
            m.roll_no.toLowerCase().includes(query) ||
            m.full_name.toLowerCase().includes(query) ||
            m.role.toLowerCase().includes(query)
        );
    });

    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="3" class="muted">No matching members found.</td></tr>`;
        return;
    }

    tbody.innerHTML = filtered.map((member) => `
        <tr>
            <td class="mono">${escapeHtml(member.roll_no)}</td>
            <td><strong>${escapeHtml(member.full_name)}</strong></td>
            <td>${escapeHtml(member.role)}</td>
        </tr>
    `).join("");
}

function updateMemberNavCounts() {
    document.getElementById("nav-count-announcements").textContent = currentAnnouncements.length;
    document.getElementById("nav-count-events").textContent = currentEvents.length;
    document.getElementById("nav-count-activities").textContent = currentActivities.length;
    document.getElementById("nav-count-members").textContent = currentMembers.length;
}

async function refreshMemberPortal() {
    try {
        await Promise.all([
            loadAnnouncements(),
            loadEvents(),
            loadActivities(),
            loadMembers()
        ]);

        updateMemberNavCounts();
        renderAnnouncements();
        renderMemberEvents();
        renderMemberActivities();

        const searchInput = document.getElementById("member-search-input");
        renderMemberDirectory(searchInput ? searchInput.value : "");
    } catch (error) {
        showBanner("member-feedback", error.message, "error");
    }
}

async function initMemberPage() {
    // Redirect immediately if user is not logged in as a Student Member
    const session = checkPageAccess("member");
    if (!session) return;

    const memberNameEl = document.getElementById("nav-member-name");
    if (memberNameEl) {
        memberNameEl.textContent = session.roll_no
            ? `${session.name} (${session.roll_no})`
            : session.name;
    }

    const logoutBtn = document.getElementById("logout-btn");
    if (logoutBtn) {
        logoutBtn.addEventListener("click", logout);
    }

    await refreshMemberPortal();

    // Left section switcher (show all or focus on one ledger section)
    document.querySelectorAll(".switcher-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            document.querySelectorAll(".switcher-btn").forEach((b) => b.classList.remove("active"));
            btn.classList.add("active");

            const target = btn.dataset.section;
            document.querySelectorAll(".member-section").forEach((section) => {
                if (target === "all" || section.id === `section-${target}`) {
                    section.classList.remove("hidden");
                } else {
                    section.classList.add("hidden");
                }
            });
        });
    });

    // Announcement category filters
    document.getElementById("announcement-filters").addEventListener("click", (event) => {
        const btn = event.target.closest(".filter-btn");
        if (!btn) return;

        document.querySelectorAll("#announcement-filters .filter-btn")
            .forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");

        activeAnnouncementFilter = btn.dataset.filter;
        renderAnnouncements();
    });

    // Event RSVP button clicks (event delegation)
    document.getElementById("member-events-list").addEventListener("click", async (event) => {
        const btn = event.target.closest("[data-rsvp-id]");
        if (!btn) return;
        await rsvpEvent(btn.dataset.rsvpId);
    });

    // Live member directory search
    document.getElementById("member-search-input").addEventListener("input", (event) => {
        renderMemberDirectory(event.target.value);
    });
}

// ----------------------------------------------------------------------------
// 3. Admin Console (admin.html)
// ----------------------------------------------------------------------------

function showAdminFeedback(message, type = "success") {
    showBanner("admin-feedback", message, type);
}

function renderAdminMembers() {
    const tbody = document.getElementById("admin-members-body");
    if (!tbody) return;

    const roles = ["Member", "President", "Vice President", "Secretary", "Technical Lead", "Events Coordinator"];

    if (currentMembers.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="muted">No members registered yet.</td></tr>`;
        return;
    }

    tbody.innerHTML = currentMembers.map((member) => {
        const roleOptions = roles.map((role) => `
            <option value="${escapeHtml(role)}" ${member.role === role ? "selected" : ""}>
                ${escapeHtml(role)}
            </option>
        `).join("");

        return `
            <tr>
                <td class="mono">${escapeHtml(member.roll_no)}</td>
                <td><strong>${escapeHtml(member.full_name)}</strong></td>
                <td class="muted">${escapeHtml(member.email)}</td>
                <td>
                    <select class="inline-select" data-member-role-id="${member.id}" aria-label="Role for ${escapeHtml(member.full_name)}">
                        ${roleOptions}
                    </select>
                </td>
                <td>
                    <button type="button" class="btn btn-danger btn-sm" data-delete-table="members" data-delete-id="${member.id}">
                        Remove
                    </button>
                </td>
            </tr>
        `;
    }).join("");
}

function renderAdminEvents() {
    const tbody = document.getElementById("admin-events-body");
    if (!tbody) return;

    if (currentEvents.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="muted">No events scheduled yet.</td></tr>`;
        return;
    }

    tbody.innerHTML = currentEvents.map((ev) => `
        <tr>
            <td><strong>${escapeHtml(ev.title)}</strong></td>
            <td class="mono">${escapeHtml(ev.event_date)} &bull; ${escapeHtml(ev.event_time)}</td>
            <td>${escapeHtml(ev.venue)}</td>
            <td class="mono">${Number(ev.registered_count) || 0} / ${Number(ev.max_seats) || 0}</td>
            <td>
                <button type="button" class="btn btn-danger btn-sm" data-delete-table="events" data-delete-id="${ev.id}">
                    Delete
                </button>
            </td>
        </tr>
    `).join("");
}

function renderAdminAnnouncements() {
    const list = document.getElementById("admin-announcements-list");
    if (!list) return;

    const sorted = sortAnnouncements(currentAnnouncements);

    if (sorted.length === 0) {
        list.innerHTML = `<div class="empty-state">No announcements posted yet.</div>`;
        return;
    }

    list.innerHTML = sorted.map((ann) => `
        <article class="editorial-card ${ann.is_pinned ? "pinned" : ""}">
            <div class="card-top">
                <div>
                    <h3 class="card-title">${escapeHtml(ann.title)}</h3>
                    <div class="badge-group" style="margin-top: 0.35rem;">
                        ${ann.is_pinned ? `<span class="badge badge-pinned">Pinned</span>` : ""}
                        <span class="badge ${getBadgeClass(ann.category)}">${escapeHtml(ann.category)}</span>
                    </div>
                </div>
                <div class="badge-group">
                    <button type="button" class="btn btn-sm" data-toggle-pin-id="${ann.id}">
                        ${ann.is_pinned ? "Unpin" : "Pin"}
                    </button>
                    <button type="button" class="btn btn-danger btn-sm" data-delete-table="announcements" data-delete-id="${ann.id}">
                        Delete
                    </button>
                </div>
            </div>
            <p class="card-body">${escapeHtml(ann.message)}</p>
        </article>
    `).join("");
}

function renderAdminActivities() {
    const tbody = document.getElementById("admin-activities-body");
    if (!tbody) return;

    const statuses = ["Planned", "Ongoing", "Completed"];

    if (currentActivities.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="muted">No activities logged yet.</td></tr>`;
        return;
    }

    tbody.innerHTML = currentActivities.map((act) => {
        const statusOptions = statuses.map((st) => `
            <option value="${st}" ${act.status === st ? "selected" : ""}>${st}</option>
        `).join("");

        return `
            <tr>
                <td><strong>${escapeHtml(act.title)}</strong></td>
                <td>${escapeHtml(act.activity_type)}</td>
                <td>${escapeHtml(act.coordinator)}</td>
                <td>
                    <select class="inline-select" data-activity-status-id="${act.id}" aria-label="Status for ${escapeHtml(act.title)}">
                        ${statusOptions}
                    </select>
                </td>
                <td>
                    <button type="button" class="btn btn-danger btn-sm" data-delete-table="activities" data-delete-id="${act.id}">
                        Delete
                    </button>
                </td>
            </tr>
        `;
    }).join("");
}

async function addMember(event) {
    event.preventDefault();
    const form = event.target;
    const rollNo = document.getElementById("member-roll").value.trim();
    const fullName = document.getElementById("member-name").value.trim();
    const email = document.getElementById("member-email").value.trim();
    const role = document.getElementById("member-role").value;
    const password = document.getElementById("member-password").value.trim() || "pass123";

    if (!rollNo || !fullName || !email) {
        showAdminFeedback("Please fill in SRN, Full Name, and Email.", "error");
        return;
    }

    const duplicate = currentMembers.some((m) => m.roll_no.toLowerCase() === rollNo.toLowerCase());
    if (duplicate) {
        showAdminFeedback(`A member with SRN "${rollNo}" already exists.`, "error");
        return;
    }

    try {
        await insertItem("members", {
            roll_no: rollNo,
            full_name: fullName,
            email: email,
            password: password,
            role: role
        });
        form.reset();
        document.getElementById("member-password").value = "pass123";
        await loadMembers();
        renderAdminMembers();
        showAdminFeedback(`Member "${fullName}" (${rollNo}) saved to Supabase.`);
    } catch (error) {
        showAdminFeedback(error.message, "error");
    }
}

async function addEvent(event) {
    event.preventDefault();
    const form = event.target;
    const title = document.getElementById("event-title").value.trim();
    const eventDate = document.getElementById("event-date").value;
    const eventTime = document.getElementById("event-time").value;
    const venue = document.getElementById("event-venue").value.trim();
    const maxSeats = parseInt(document.getElementById("event-seats").value, 10);

    if (!title || !eventDate || !eventTime || !venue || Number.isNaN(maxSeats) || maxSeats <= 0) {
        showAdminFeedback("Please provide a valid Event Title, Date, Time, Venue, and Max Seats.", "error");
        return;
    }

    try {
        await insertItem("events", {
            title: title,
            event_date: eventDate,
            event_time: eventTime,
            venue: venue,
            max_seats: maxSeats,
            registered_count: 0
        });
        form.reset();
        document.getElementById("event-seats").value = "40";
        await loadEvents();
        renderAdminEvents();
        showAdminFeedback(`Event "${title}" saved to Supabase and published to Member Portal.`);
    } catch (error) {
        showAdminFeedback(error.message, "error");
    }
}

async function addAnnouncement(event) {
    event.preventDefault();
    const form = event.target;
    const title = document.getElementById("ann-title").value.trim();
    const category = document.getElementById("ann-category").value;
    const isPinned = document.getElementById("ann-pinned").checked;
    const message = document.getElementById("ann-message").value.trim();

    if (!title || !message) {
        showAdminFeedback("Please enter both an announcement title and message.", "error");
        return;
    }

    try {
        await insertItem("announcements", {
            title: title,
            category: category,
            is_pinned: isPinned,
            message: message
        });
        form.reset();
        await loadAnnouncements();
        renderAdminAnnouncements();
        showAdminFeedback(`Announcement "${title}" saved to Supabase.`);
    } catch (error) {
        showAdminFeedback(error.message, "error");
    }
}

async function addActivity(event) {
    event.preventDefault();
    const form = event.target;
    const title = document.getElementById("activity-title").value.trim();
    const activityType = document.getElementById("activity-type").value.trim();
    const coordinator = document.getElementById("activity-coordinator").value.trim();
    const status = document.getElementById("activity-status").value;

    if (!title || !activityType || !coordinator) {
        showAdminFeedback("Please enter Activity Title, Type, and Coordinator.", "error");
        return;
    }

    try {
        await insertItem("activities", {
            title: title,
            activity_type: activityType,
            coordinator: coordinator,
            status: status
        });
        form.reset();
        await loadActivities();
        renderAdminActivities();
        showAdminFeedback(`Activity "${title}" saved to Supabase as ${status}.`);
    } catch (error) {
        showAdminFeedback(error.message, "error");
    }
}

async function refreshAdminWorkspace() {
    try {
        await Promise.all([
            loadMembers(),
            loadEvents(),
            loadAnnouncements(),
            loadActivities()
        ]);

        renderAdminMembers();
        renderAdminEvents();
        renderAdminAnnouncements();
        renderAdminActivities();
    } catch (error) {
        showAdminFeedback(error.message, "error");
    }
}

async function initAdminPage() {
    // Redirect immediately if user is not logged in as Club Admin
    const session = checkPageAccess("admin");
    if (!session) return;

    const logoutBtn = document.getElementById("logout-btn");
    if (logoutBtn) {
        logoutBtn.addEventListener("click", logout);
    }

    wireResetDemoButton();
    await refreshAdminWorkspace();

    // Tab switcher (Members | Events | Announcements | Activities)
    document.querySelectorAll(".tab-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
            btn.classList.add("active");

            const targetTab = btn.dataset.tab;
            document.querySelectorAll(".admin-tab-panel").forEach((panel) => {
                panel.classList.toggle("hidden", panel.id !== `tab-${targetTab}`);
            });
        });
    });

    // Create form handlers
    document.getElementById("add-member-form").addEventListener("submit", addMember);
    document.getElementById("add-event-form").addEventListener("submit", addEvent);
    document.getElementById("add-announcement-form").addEventListener("submit", addAnnouncement);
    document.getElementById("add-activity-form").addEventListener("submit", addActivity);

    // Inline role edit for members
    document.getElementById("admin-members-body").addEventListener("change", async (event) => {
        const select = event.target.closest("[data-member-role-id]");
        if (!select) return;
        try {
            await updateItem("members", select.dataset.memberRoleId, { role: select.value });
            await loadMembers();
            renderAdminMembers();
            showAdminFeedback(`Member role updated to "${select.value}".`);
        } catch (error) {
            showAdminFeedback(error.message, "error");
        }
    });

    // Inline status update for activities
    document.getElementById("admin-activities-body").addEventListener("change", async (event) => {
        const select = event.target.closest("[data-activity-status-id]");
        if (!select) return;
        try {
            await updateItem("activities", select.dataset.activityStatusId, { status: select.value });
            await loadActivities();
            renderAdminActivities();
            showAdminFeedback(`Activity status updated to "${select.value}".`);
        } catch (error) {
            showAdminFeedback(error.message, "error");
        }
    });

    // Pin / Unpin announcement toggle and shared delete handler
    const workspace = document.getElementById("admin-workspace");
    workspace.addEventListener("click", async (event) => {
        const pinBtn = event.target.closest("[data-toggle-pin-id]");
        if (pinBtn) {
            const annId = pinBtn.dataset.togglePinId;
            const target = currentAnnouncements.find((a) => Number(a.id) === Number(annId));
            if (!target) return;

            try {
                const nextPinState = !Boolean(target.is_pinned);
                await updateItem("announcements", annId, { is_pinned: nextPinState });
                await loadAnnouncements();
                renderAdminAnnouncements();
                showAdminFeedback(nextPinState ? "Announcement pinned to top." : "Announcement unpinned.");
            } catch (error) {
                showAdminFeedback(error.message, "error");
            }
            return;
        }

        const deleteBtn = event.target.closest("[data-delete-id]");
        if (!deleteBtn) return;

        const table = deleteBtn.dataset.deleteTable;
        const id = deleteBtn.dataset.deleteId;

        try {
            await deleteItem(table, id);

            if (table === "members") {
                await loadMembers();
                renderAdminMembers();
                showAdminFeedback("Member removed from roster.");
            } else if (table === "events") {
                await loadEvents();
                renderAdminEvents();
                showAdminFeedback("Event deleted.");
            } else if (table === "announcements") {
                await loadAnnouncements();
                renderAdminAnnouncements();
                showAdminFeedback("Announcement deleted.");
            } else if (table === "activities") {
                await loadActivities();
                renderAdminActivities();
                showAdminFeedback("Activity removed from log.");
            }
        } catch (error) {
            showAdminFeedback(error.message, "error");
        }
    });
}

// ----------------------------------------------------------------------------
// Shared Reset Demo Data Button & Entry Point
// ----------------------------------------------------------------------------

function wireResetDemoButton() {
    const resetBtn = document.getElementById("reset-demo-btn");
    if (!resetBtn) return;

    resetBtn.addEventListener("click", async () => {
        const page = document.body.dataset.page;
        try {
            await resetDemoData();
            if (page === "index") {
                if (getSession()) {
                    await refreshAuthenticatedOverview();
                    showBanner("overview-feedback", "Supabase demo dataset restored.");
                } else {
                    showLoginError("");
                }
            }
            if (page === "admin") {
                await refreshAdminWorkspace();
                showAdminFeedback("Supabase demo dataset restored.");
            }
        } catch (error) {
            if (page === "admin") showAdminFeedback(error.message, "error");
            else if (page === "index" && getSession()) showBanner("overview-feedback", error.message, "error");
            else if (page === "index") showLoginError(error.message);
        }
    });
}

document.addEventListener("DOMContentLoaded", async () => {
    updateStorageModeLabel();

    const page = document.body.dataset.page;
    if (page === "index") await initIndexPage();
    if (page === "member") await initMemberPage();
    if (page === "admin") await initAdminPage();
});
