const API_BASE = "/assistive";
let token = localStorage.getItem("token");
let currentFilter = "all";

async function loadPosts() {
  if (!token) { alert("Login required"); location.href = "/login.html"; return; }
  document.getElementById("postsContainer").innerHTML = `<div style="text-align:center;padding:60px;"><i class="fas fa-spinner fa-spin"></i><br><br>Loading...</div>`;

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
      document.getElementById("postsContainer").innerHTML = `<div class="empty"><i class="fas fa-inbox"></i>No ${currentFilter} posts</div>`;
      return;
    }

    document.getElementById("postsContainer").innerHTML = filtered.map(post => `
      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:start; margin-bottom:16px;">
          <div>
            <div class="post-title">${escape(post.title || "No Title")}</div>
            <div style="color:var(--muted); font-size:0.95rem; margin-top:6px;">
              <i class="fas fa-building"></i> ${escape(post.providerName)} • 
              <i class="fas fa-envelope"></i> ${escape(post.posterEmail)}
            </div>
          </div>
          <div class="status-badge status-${post.status}">${post.status.toUpperCase()}</div>
        </div>

        <div style="margin:16px 0; line-height:1.7;">
          <strong>Category:</strong> ${escape(post.category)}${post.subType ? ` → ${escape(post.subType)}` : ""}<br>
          <strong>Price:</strong> ${escape(post.price)} • 
          <strong>Location:</strong> ${escape(post.serviceArea)}
        </div>

        <div class="meta">
          <span class="badge">${post.brand || "No brand"}</span>
          ${post.size ? `<span class="badge">Size: ${escape(post.size)}</span>` : ""}
          ${post.weight ? `<span class="badge">Weight: ${escape(post.weight)}</span>` : ""}
        </div>

        ${post.photos?.length ? `<div class="photos">${post.photos.map(p => `<img src="${p}" loading="lazy"/>`).join("")}</div>` : ""}

        ${post.status === "rejected" && post.rejectionNote ? `
          <div class="rejection-note">
            <strong>Rejection Note:</strong><br>${escape(post.rejectionNote)}
          </div>` : ""}

        <div class="actions">
          ${post.status !== "approved" ? `<button class="btn btn-success" onclick="approve('${post._id}')">Approve</button>` : ""}
          ${post.status !== "rejected" ? `<button class="btn btn-danger" onclick="openReject('${post._id}')">Reject</button>` : ""}
          <button class="btn btn-ghost" onclick="openEdit('${post._id}')">Edit</button>
          <button class="btn btn-danger" onclick="deletePost('${post._id}')">Delete</button>
          ${post.status === "approved" ? `<a href="/assistive.html?id=${post._id}" target="_blank" class="btn btn-primary">View Live</a>` : ""}
        </div>
      </div>
    `).join("");

  } catch (err) {
    document.getElementById("postsContainer").innerHTML = `<div class="card" style="background:#fee2e2;color:#dc2626;padding:20px;">Error loading posts</div>`;
  }
}

function escape(s) { return String(s || "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"); }

async function approve(id) {
  if (!confirm("Approve this listing? It will appear publicly.")) return;
  await fetch(`${API_BASE}/${id}/approve`, { method: "PATCH", headers: { Authorization: `Bearer ${token}` } });
  loadPosts();
}

function openReject(id) {
  const note = prompt("Why are you rejecting this post?\n(This message will be emailed to the user)", "");
  if (!note || !note.trim()) return alert("Please provide a reason");
  fetch(`${API_BASE}/${id}/reject`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ note: note.trim() })
  }).then(() => loadPosts());
}

async function openEdit(id) {
  const post = (await fetch(`${API_BASE}/${id}`).then(r => r.json())).data;
  const newTitle = prompt("Edit Title:", post.title || "");
  if (newTitle === null) return;
  const newDesc = prompt("Edit Description:", post.description || "");
  if (newDesc === null) return;

  await fetch(`${API_BASE}/${id}/admin-edit`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ title: newTitle.trim(), description: newDesc.trim() })
  });
  loadPosts();
}

async function deletePost(id) {
  if (!confirm("Permanently delete this post and all photos?")) return;
  await fetch(`${API_BASE}/${id}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ adminOverride: true })
  });
  loadPosts();
}

async function viewInterested(id) {
  try {
    const res = await fetch(`${API_BASE}/${id}/interested`, {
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