const API_BASE = "/therapy";
let currentFilter = "all";
let token = localStorage.getItem("adminToken") || localStorage.getItem("token");

async function loadPosts() {
  if (!token) {
    alert("Please log in as admin");
    window.location.href = "/login.html";
    return;
  }

  document.getElementById("posts").innerHTML = `<div style="text-align:center;padding:200px;"><i class="fas fa-spinner fa-spin fa-8x" style="color:var(--primary);"></i></div>`;
  try {
    const res = await fetch(`${API_BASE}/admin/all`, { headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || "Failed to load posts");
    }
    const posts = data.data || [];

    const filtered = currentFilter === "all" ? posts : posts.filter(p => p.status === currentFilter);

    if (filtered.length === 0) {
      document.getElementById("posts").innerHTML = `<div class="empty"><i class="fa-solid fa-user-doctor"></i>No ${currentFilter} therapy providers</div>`;
      return;
    }

    document.getElementById("posts").innerHTML = filtered.map(p => `
      <div class="card">
        <div class="profile-header">
          ${p.photo ? `<img src="${p.photo}" class="profile-photo" alt="${escapeHtml(p.fullName)}" />` : `<div style="width:140px;height:140px;border-radius:50%;background:#e2e8f0;display:grid;place-items:center;"><i class="fa-solid fa-user-doctor fa-5x" style="color:#94a3b8"></i></div>`}
          <div>
            <div class="name">${escapeHtml(p.fullName)}</div>
            <div class="location"><i class="fa-solid fa-location-dot"></i> ${escapeHtml(p.locationServed)}</div>
            <div class="qualifications"><i class="fa-solid fa-certificate"></i> ${escapeHtml(p.qualifications).replace(/\n/g, "<br>")}</div>
          </div>
          <div class="status status-${p.status}" style="margin-left:auto;">${p.status.toUpperCase()}</div>
        </div>

        <div class="services">
          ${p.services.map(s => `<span class="service-tag">${escapeHtml(s)}</span>`).join("")}
        </div>

        ${p.languages?.length ? `<div style="margin:20px 0; font-size:1.05rem; color:var(--muted);"><i class="fa-solid fa-language"></i> Languages: ${p.languages.join(", ")}</div>` : ""}

        <div class="description">${escapeHtml(p.description).replace(/\n/g, "<br>")}</div>

        ${p.status === "rejected" && p.rejectionNote ? `<div class="note">Rejection Reason: ${escapeHtml(p.rejectionNote)}</div>` : ""}

        <div class="actions">
          ${p.status !== "approved" ? `<button class="btn btn-success" onclick="approve('${p._id}')">Approve</button>` : ""}
          ${p.status !== "rejected" ? `<button class="btn btn-danger" onclick="reject('${p._id}')">Reject</button>` : ""}
          <button class="btn btn-ghost" onclick="edit('${p._id}')">Edit Details</button>
          <button class="btn btn-ghost" onclick="del('${p._id}')">Delete</button>
          <button class="btn btn-primary" onclick="viewInterested('${p._id}')">View Interested (${p.interested?.length || 0})</button>
          ${p.status === "approved" ? `<a href="/therapy.html?id=${p._id}" target="_blank" class="btn btn-primary">View Live</a>` : ""}
        </div>
      </div>
    `).join("");

  } catch (e) {
    console.error(e);
    document.getElementById("posts").innerHTML = `<div class="card" style="background:#fee2e2;color:#dc2626;padding:80px;text-align:center;font-size:1.5rem;">Failed to load therapists</div>`;
  }
}

function escapeHtml(str) {
  return String(str || "").replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]);
}

async function approve(id) {
  if (!confirm("Approve this therapist? It will appear publicly.")) return;
  await fetch(`${API_BASE}/${id}/approve`, { method: "PATCH", headers: { Authorization: `Bearer ${token}` } });
  loadPosts();
}

function reject(id) {
  const note = prompt("Why are you rejecting this therapist?\n(This message will be emailed to the user)", "");
  if (!note || !note.trim()) return alert("Please provide a reason");
  fetch(`${API_BASE}/${id}/reject`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ note: note.trim() })
  }).then(() => loadPosts());
}

async function edit(id) {
  const post = (await fetch(`${API_BASE}/${id}`).then(r => r.json())).data;
  const newFullName = prompt("Edit Full Name:", post.fullName || "");
  if (newFullName === null) return;
  const newQualifications = prompt("Edit Qualifications:", post.qualifications || "");
  if (newQualifications === null) return;
  const newDescription = prompt("Edit Description:", post.description || "");
  if (newDescription === null) return;

  await fetch(`${API_BASE}/${id}/admin-edit`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      fullName: newFullName.trim(),
      qualifications: newQualifications.trim(),
      description: newDescription.trim()
    })
  });
  loadPosts();
}

async function del(id) {
  if (!confirm("Permanently delete this therapist and all photos?")) return;
  await fetch(`${API_BASE}/${id}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ adminOverride: true })
  });
  loadPosts();
}

async function viewInterested(id) {
  try {
    const res = await fetch(`${API_BASE}/${id}/interest`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await res.json();

    if (!data.success) {
      alert("Failed to load interested users");
      return;
    }

    const users = data.data || [];
    if (users.length === 0) {
      alert("No interested users yet");
      return;
    }

    let msg = "Interested Users:\n\n";
    users.forEach((u, i) => {
      msg += `${i + 1}. ${u.name}\n`;
      msg += `   Email: ${u.email || "N/A"}\n`;
      msg += `   Phone: ${u.phone || "N/A"}\n`;
      msg += `   Message: ${u.message || "N/A"}\n`;
      msg += `   Date: ${new Date(u.createdAt).toLocaleString()}\n\n`;
    });

    alert(msg);
  } catch (err) {
    console.error(err);
    alert("Error loading interested users");
  }
}

// Filters
document.querySelectorAll(".filter-btn").forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    currentFilter = btn.dataset.filter;
    loadPosts();
  };
});

document.getElementById("refreshBtn").onclick = loadPosts;
document.getElementById("logoutBtn").onclick = () => { localStorage.clear(); location.href = "/index.html"; };

// Auto refresh every 20 seconds
setInterval(loadPosts, 20000);

// Start
loadPosts();