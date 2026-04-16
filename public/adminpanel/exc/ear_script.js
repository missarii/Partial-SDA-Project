const API_BASE = "/early-childhood";
let token = localStorage.getItem("adminToken") || localStorage.getItem("token");
let currentFilter = "all";

async function loadPosts() {
  if (!token) { alert("Login required"); location.href = "/login.html"; return; }
  document.getElementById("postsContainer").innerHTML = `<div style="text-align:center;padding:80px;"><i class="fas fa-spinner fa-spin fa-3x"></i><br><br>Loading...</div>`;

  try {
    let posts = [];
    try {
      const res = await fetch(`${API_BASE}/admin/all`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) posts = (await res.json()).data || [];
    } catch (e) {
      const [p, a] = await Promise.all([
        fetch(`${API_BASE}/pending`).then(r => r.json()),
        fetch(`${API_BASE}/public`).then(r => r.json())
      ]);
      posts = [...(p.data || []), ...(a.data || [])];
    }

    const filtered = currentFilter === "all" ? posts : posts.filter(p => p.status === currentFilter);
    document.getElementById("totalCount").textContent = posts.length;

    if (filtered.length === 0) {
      document.getElementById("postsContainer").innerHTML = `<div class="empty"><i class="fas fa-child"></i>No ${currentFilter} ECI providers</div>`;
      return;
    }

    document.getElementById("postsContainer").innerHTML = filtered.map(post => `
      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:start; margin-bottom:16px;">
          <div>
            <div class="post-title">${escape(post.name || "Unnamed Provider")}</div>
            <div style="color:var(--muted); font-size:0.95rem; margin-top:6px;">
              <i class="fas fa-envelope"></i> ${escape(post.posterEmail)} • 
              <i class="fas fa-phone"></i> ${escape(post.contactPhone || "N/A")}
            </div>
          </div>
          <div class="status-badge status-${post.status}">${post.status.toUpperCase()}</div>
        </div>

        <div style="line-height:1.7;">
          <strong>Address:</strong> ${escape(post.address)}<br>
          <strong>Service Area:</strong> ${escape(post.serviceArea)}<br>
          <strong>Hours:</strong> ${escape(post.availableHours)}
        </div>

        ${post.types?.length ? `<div class="meta">${post.types.map(t => `<span class="tag">${escape(t)}</span>`).join("")}</div>` : ""}

        ${post.photos?.length ? `<div class="photos"><img src="${post.photos[0]}" /></div>` : `<div class="photos" style="display:inline-block; width:100px; height:100px; background:#f1f5f9; border-radius:12px; display:flex; align-items:center; justify-content:center; color:var(--muted); margin:12px 0;"><i class="fas fa-user fa-2x"></i></div>`}

        ${post.status === "rejected" && post.rejectionNote ? `
          <div class="rejection-note">
            <strong>Rejection Note:</strong><br>${escape(post.rejectionNote)}
          </div>` : ""}

        <div class="actions">
          ${post.status !== "approved" ? `<button class="btn btn-success" onclick="approve('${post._id}')">Approve</button>` : ""}
          ${post.status !== "rejected" ? `<button class="btn btn-danger" onclick="reject('${post._id}')">Reject</button>` : ""}
          <button class="btn btn-ghost" onclick="edit('${post._id}')">Edit</button>
          <button class="btn btn-danger" onclick="del('${post._id}')">Delete</button>
          ${post.status === "approved" ? `<a href="/early-childhood.html?id=${post._id}" target="_blank" class="btn btn-primary">View Live</a>` : ""}
          ${post.interested && post.interested.length > 0 ? `<button class="btn btn-ok" onclick="viewInterested('${post._id}')"><i class="fa-solid fa-user-check"></i> Interested (${post.interested.length})</button>` : ""}
        </div>
      </div>
    `).join("");

  } catch (err) {
    console.error(err);
    document.getElementById("postsContainer").innerHTML = `<div class="card" style="background:#fee2e2;color:#dc2626;padding:20px;">Failed to load ECI providers</div>`;
  }
}

function escape(s) { return String(s || "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"); }

function approve(id) { if (confirm("Approve this ECI provider?")) fetch(`${API_BASE}/${id}/approve`, { method: "PATCH", headers: { Authorization: `Bearer ${token}` } }).then(loadPosts); }
function reject(id) { const note = prompt("Rejection reason (sent to provider):"); if (note !== null) fetch(`${API_BASE}/${id}/reject`, { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ note }) }).then(loadPosts); }
function edit(id) {
  fetch(`${API_BASE}/${id}`).then(r => r.json()).then(res => {
    const p = res.data;
    const name = prompt("Edit Name:", p.name);
    const desc = prompt("Edit Description:", p.description);
    if (name && desc) fetch(`${API_BASE}/${id}/admin-edit`, { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ name, description: desc }) }).then(loadPosts);
  });
}
function del(id) { if (confirm("Permanently delete this ECI provider?")) fetch(`${API_BASE}/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ adminOverride: true }) }).then(loadPosts); }

async function viewInterested(id) {
  try {
    const res = await fetch(`${API_BASE}/${id}/interested`, { headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json();
    if (!data.success) { alert("Failed to load interested users"); return; }
    const users = data.data || [];
    if (users.length === 0) { alert("No interested users yet"); return; }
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

document.querySelectorAll(".filter-btn").forEach(b => b.onclick = () => {
  document.querySelectorAll(".filter-btn").forEach(x => x.classList.remove("active"));
  b.classList.add("active");
  currentFilter = b.dataset.filter;
  loadPosts();
});
document.getElementById("refreshBtn").onclick = loadPosts;
document.getElementById("logoutBtn").onclick = () => { localStorage.clear(); location.href = "/index.html"; };

setInterval(loadPosts, 20000);
loadPosts();