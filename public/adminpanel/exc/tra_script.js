const API_BASE = "/transport";
let token = localStorage.getItem("adminToken") || localStorage.getItem("token");
let currentFilter = "all";

async function loadPosts() {
  if (!token) {
    alert("Please log in as admin");
    window.location.href = "/login.html";
    return;
  }

  document.getElementById("posts").innerHTML = '<div class="loading"><i class="fas fa-spinner"></i><br><br>Loading...</div>';

  try {
    let posts = [];
    try {
      const res = await fetch(`${API_BASE}/admin/all`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const json = await res.json();
        posts = json.data || [];
      }
    } catch (e) {
      // Fallback if admin/all not available
      posts = [];
    }

    const filtered = currentFilter === "all" ? posts : posts.filter(p => p.status === currentFilter);

    if (filtered.length === 0) {
      document.getElementById("posts").innerHTML = `
        <div class="empty">
          <i class="fas fa-inbox"></i>
          No ${currentFilter === "all" ? "" : currentFilter} transport services found
        </div>`;
      return;
    }

    document.getElementById("posts").innerHTML = filtered.map(post => {
      const isApproved = post.status === "approved";
      const isRejected = post.status === "rejected";

      return `
        <div class="card">
          <div class="header">
            ${post.photos && post.photos.length ? `<img src="${post.photos[0]}" class="logo" alt="${escape(post.name)}" />` : `<div style="width:100px;height:100px;border-radius:12px;background:#e2e8f0;display:grid;place-items:center;"><i class="fa-solid fa-bus fa-3x" style="color:#94a3b8"></i></div>`}
            <div>
              <div class="name">${escape(post.name || "Unnamed Service")}</div>
              <div class="type">${escape(post.type || "Transport")}</div>
              <div class="service-area"><i class="fa-solid fa-location-dot"></i> ${escape(post.serviceArea || "Area not specified")}</div>
            </div>
            <div class="status status-${post.status}" style="margin-left:auto;">${post.status.charAt(0).toUpperCase() + post.status.slice(1)}</div>
          </div>

          <div class="features"><i class="fa-solid fa-van-shuttle"></i> Features:<br>${escape(post.features || "No features specified").replace(/\n/g, "<br>")}</div>

          <div class="description">${escape(post.description || "No description").replace(/\n/g, "<br>")}</div>

          ${post.photos && post.photos.length > 1 ? `<div class="photos">${post.photos.map(u => `<img src="${u}" alt="Vehicle" />`).join("")}</div>` : ""}

          ${isRejected && post.rejectionNote ? `
            <div class="note">
              <strong>Rejection Note Sent:</strong><br>
              ${escape(post.rejectionNote)}
            </div>` : ""}

          <div class="actions">
            ${!isApproved ? `<button class="btn btn-success" onclick="approve('${post._id}')">Approve</button>` : ""}
            ${!isRejected ? `<button class="btn btn-danger" onclick="reject('${post._id}')">Reject</button>` : ""}
            <button class="btn btn-ghost" onclick="editPost('${post._id}')">Edit</button>
            <button class="btn btn-danger" onclick="del('${post._id}')">Delete</button>
            ${isApproved ? `<a href="/transport.html?id=${post._id}" target="_blank" class="btn btn-primary">View Live</a>` : ""}
          </div>
        </div>
      `;
    }).join("");

  } catch (err) {
    console.error(err);
    document.getElementById("posts").innerHTML = `<div class="card" style="background:#fee2e2; color:#dc2626; padding:20px;">Failed to load transport services. Please check your login.</div>`;
  }
}

function escape(str) {
  return String(str || "").replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]);
}

async function approve(id) {
  if (!confirm("Approve this transport service? It will appear publicly.")) return;
  try {
    await fetch(`${API_BASE}/${id}/approve`, { method: "PATCH", headers: { Authorization: `Bearer ${token}` } });
    loadPosts();
  } catch (e) {
    alert("Error approving post");
  }
}

function reject(id) {
  const note = prompt("Why are you rejecting this service?\n(This message will be emailed to the user)", "");
  if (!note || !note.trim()) return alert("Please provide a reason");
  fetch(`${API_BASE}/${id}/reject`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ note: note.trim() })
  }).then(() => loadPosts()).catch(() => alert("Error rejecting post"));
}

async function del(id) {
  if (!confirm("Permanently delete this transport service and all photos?")) return;
  try {
    await fetch(`${API_BASE}/${id}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ adminOverride: true })
    });
    loadPosts();
  } catch (e) {
    alert("Error deleting post");
  }
}

async function editPost(id) {
  try {
    const res = await fetch(`${API_BASE}/${id}`, { headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json();
    if (!data.success) return alert("Failed to load post");

    const post = data.data;
    const newName = prompt("Edit Service Name:", post.name || "");
    if (newName === null) return;

    const newDesc = prompt("Edit Description:", post.description || "");
    if (newDesc === null) return;

    const newFeatures = prompt("Edit Features:", post.features || "");
    if (newFeatures === null) return;

    await fetch(`${API_BASE}/${id}/admin-edit`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        name: newName.trim(),
        description: newDesc.trim(),
        features: newFeatures.trim()
      })
    });

    loadPosts();
  } catch (e) {
    alert("Error editing post");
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

// Auto refresh every 20 seconds
setInterval(loadPosts, 20000);

// Start
loadPosts();