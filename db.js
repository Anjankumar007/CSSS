// ============================================================================
// db.js — CSSS Supabase PostgreSQL Data Layer
// ============================================================================
// Setup:
// 1. Run schema.sql inside your Supabase SQL Editor.
// 2. Paste your Supabase Project URL and Publishable/Anon Key below.

const SUPABASE_URL = "https://xpalcwywqkpxbgbfsboh.supabase.co";
const SUPABASE_KEY = "sb_publishable_cO3ULo4EWQFqlL_uM8i2iQ_a6YLAXlN";

const RSVP_SESSION_KEY = "csss_my_rsvps";



// Initial university demo records used by Reset Demo Data
const DEMO_DATA = {
    members: [
        { roll_no: "R25EF001", full_name: "Anjan Kumar", email: "anjan.kumar@univ.edu", password: "pass123", role: "Member" },
        { roll_no: "CS2023-004", full_name: "Aarav Sharma", email: "aarav.sharma@univ.edu", password: "pass123", role: "President" },
        { roll_no: "CS2023-019", full_name: "Meera Nair", email: "meera.nair@univ.edu", password: "pass123", role: "Vice President" },
        { roll_no: "CS2024-011", full_name: "Rohan Verma", email: "rohan.verma@univ.edu", password: "pass123", role: "Technical Lead" },
        { roll_no: "CS2024-027", full_name: "Ananya Iyer", email: "ananya.iyer@univ.edu", password: "pass123", role: "Secretary" },
        { roll_no: "CS2024-042", full_name: "Siddharth Rao", email: "siddharth.rao@univ.edu", password: "pass123", role: "Events Coordinator" },
        { roll_no: "CS2025-008", full_name: "Priya Kulkarni", email: "priya.kulkarni@univ.edu", password: "pass123", role: "Member" },
        { roll_no: "CS2022-055", full_name: "Divya Menon", email: "divya.menon@univ.edu", password: "pass123", role: "Member" }
    ],
    events: [
        { title: "Distributed Systems Colloquium: Raft Consensus", event_date: "2026-12-16", event_time: "16:30", venue: "Turing Hall, Room 302", max_seats: 60, registered_count: 42 },
        { title: "Winter Systems Programming Lab (C & POSIX)", event_date: "2026-12-20", event_time: "14:00", venue: "Systems Lab B-104", max_seats: 35, registered_count: 31 },
        { title: "Competitive Programming & Algorithms Mock Contest", event_date: "2026-12-27", event_time: "10:00", venue: "Central Computing Center", max_seats: 80, registered_count: 54 },
        { title: "Faculty-Student Research Paper Reading Group", event_date: "2027-01-05", event_time: "17:00", venue: "CS Seminar Room 201", max_seats: 25, registered_count: 14 }
    ],
    announcements: [
        { title: "Semester Project Showcase Submissions Close Friday", category: "Urgent", message: "All project teams presenting at the Winter Systems Showcase must upload their abstract and repository link to the CSSS ledger by Friday 18:00.", is_pinned: true },
        { title: "Systems Lab Keycard Access Renewals", category: "Urgent", message: "Members requiring after-hours access to Lab B-104 during exam week should verify their SRN in the Member Directory before Wednesday.", is_pinned: false },
        { title: "Call for Spring Term Workshop Instructors", category: "General", message: "Second- and third-year members interested in leading 90-minute workshops on Linux internals, compilers, or database engines may propose topics to the Secretary.", is_pinned: true },
        { title: "CSSS Reading Room Hours Updated", category: "General", message: "The CSSS reading archive in Room 108 will remain open from 09:00 to 20:00 on weekdays throughout December.", is_pinned: false }
    ],
    activities: [
        { title: "Campus Judge Autograder Engine v2", activity_type: "Open-Source Project", coordinator: "Rohan Verma", status: "Ongoing" },
        { title: "Linux Kernel & eBPF Observability Workshop", activity_type: "Technical Workshop", coordinator: "Aarav Sharma", status: "Completed" },
        { title: "Autumn 24-Hour Systems Coding Sprint", activity_type: "Coding Sprint", coordinator: "Siddharth Rao", status: "Completed" },
        { title: "TinyKV Distributed Storage Reading & Build", activity_type: "Study Cohort", coordinator: "Meera Nair", status: "Planned" }
    ]
};

// Initialize and cache the Supabase client
let supabaseClient = null;

function isSupabaseConfigured() {
    return Boolean(SUPABASE_URL.trim() && SUPABASE_KEY.trim());
}

function getSupabaseClient() {
    if (!isSupabaseConfigured()) {
        throw new Error("Supabase is not configured. Set SUPABASE_URL and SUPABASE_KEY in db.js.");
    }
    if (!window.supabase || typeof window.supabase.createClient !== "function") {
        throw new Error("Supabase JS SDK failed to load. Check your internet connection or CDN script tag.");
    }
    if (!supabaseClient) {
        supabaseClient = window.supabase.createClient(SUPABASE_URL.trim(), SUPABASE_KEY.trim());
    }
    return supabaseClient;
}

// Convert Supabase/PostgREST errors into clear UI messages
function formatSupabaseError(error, actionLabel) {
    console.error(`Supabase error (${actionLabel}):`, error);
    const details = error?.message || "Unknown database error";
    const hint = error?.hint ? ` (${error.hint})` : "";
    return `${actionLabel}: ${details}${hint}`;
}

// ----------------------------------------------------------------------------
// Core Async CRUD Helpers (Supabase PostgreSQL)
// ----------------------------------------------------------------------------

// Fetch all rows from a table ordered by ID
async function getAll(table) {
    const client = getSupabaseClient();
    const { data, error } = await client
        .from(table)
        .select("*")
        .order("id", { ascending: true });

    if (error) {
        throw new Error(formatSupabaseError(error, `Failed to load ${table}`));
    }
    return data || [];
}

// Insert a new row into a table and return the created record
async function insertItem(table, item) {
    const client = getSupabaseClient();
    const { data, error } = await client
        .from(table)
        .insert([item])
        .select()
        .single();

    if (error) {
        throw new Error(formatSupabaseError(error, `Failed to insert into ${table}`));
    }
    return data;
}

// Update an existing row by ID and return the updated record
async function updateItem(table, id, changes) {
    const client = getSupabaseClient();
    const { data, error } = await client
        .from(table)
        .update(changes)
        .eq("id", id)
        .select()
        .single();

    if (error) {
        throw new Error(formatSupabaseError(error, `Failed to update ${table} #${id}`));
    }
    return data;
}

// Delete a row by ID
async function deleteItem(table, id) {
    const client = getSupabaseClient();
    const { error } = await client
        .from(table)
        .delete()
        .eq("id", id);

    if (error) {
        throw new Error(formatSupabaseError(error, `Failed to delete from ${table} #${id}`));
    }
    return true;
}

// ----------------------------------------------------------------------------
// Auth & RSVP Helpers
// ----------------------------------------------------------------------------

// Authenticate a student member by SRN (roll_no) and password in Supabase
async function authenticateMember(srn, password) {
    const client = getSupabaseClient();
    const { data, error } = await client
        .from("members")
        .select("id, roll_no, full_name, email, role")
        .ilike("roll_no", srn)
        .eq("password", password)
        .maybeSingle();

    if (error) {
        throw new Error(formatSupabaseError(error, "Member login query failed"));
    }
    return data;
}

// Update an event's registered_count in Supabase and track this session's RSVP state
async function updateEventRsvpCount(eventId, nextCount) {
    return updateItem("events", eventId, { registered_count: nextCount });
}

function getMyRsvpIds(rollNo) {
    try {
        const key = `${RSVP_SESSION_KEY}_${rollNo || "guest"}`;
        const raw = sessionStorage.getItem(key);
        return raw ? JSON.parse(raw) : [];
    } catch {
        return [];
    }
}

function setMyRsvpIds(rollNo, ids) {
    const key = `${RSVP_SESSION_KEY}_${rollNo || "guest"}`;
    sessionStorage.setItem(key, JSON.stringify(ids));
}

// Clear and re-seed all 4 Supabase tables with the initial demo dataset
async function resetDemoData() {
    const client = getSupabaseClient();
    const tables = ["members", "events", "announcements", "activities"];

    for (const table of tables) {
        const { error: deleteError } = await client
            .from(table)
            .delete()
            .gte("id", 0);

        if (deleteError) {
            throw new Error(formatSupabaseError(deleteError, `Failed to clear ${table}`));
        }

        const { error: insertError } = await client
            .from(table)
            .insert(DEMO_DATA[table]);

        if (insertError) {
            throw new Error(formatSupabaseError(insertError, `Failed to seed ${table}`));
        }
    }
}
