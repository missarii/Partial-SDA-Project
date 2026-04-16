const API_BASE = "/cleaning";
let currentFilter = "all";

async function loadPosts() {
  document.getElementById("postsContainer").innerHTML = `<div style="text-align:center;padding:80px;"><i class="fas fa-spinner fa-spin fa-3x"></i><br><br>Loading cleaning services...</div>`;

  try {
    let posts = [];
    try {
      const res = await fetch(`${API_BASE}/admin/all`);
      if (res.ok) posts = (await res.json()).data || [];
    } catch(e) {
      const [p,a] = await Promise.all([
        fetch(`${API_BASE}/pending`).then(r=>r.json()),
        fetch(`${API_BASE}/public`).then(r=>r.json())
      ]);
      posts = [...(p.data||[]), ...(a.data||[])];
    }

    const filtered = currentFilter === "all" ? posts : posts.filter(p => p.status === currentFilter);
    document.getElementById("totalCount").textContent = posts.length;

    if (filtered.length === 0) {
      document.getElementById("postsContainer").innerHTML = `<div class="empty"><i class="fas fa-broom"></i>No ${currentFilter} cleaning services</div>`;
      return;
    }

    document.getElementById("postsContainer").innerHTML = filtered.map(post => `
      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:start; margin-bottom:16px;">
          <div>
            <div class="post-title">${escape(post.providerName || "Unnamed Provider")}</div>
            <div style="color:var(--muted); font-size:0.95rem; margin-top:6px;">
              <i class="fas fa-location-dot"></i> ${escape(post.serviceArea)} • 
              <i class="fas fa-envelope"></i> ${escape(post.posterEmail)}
            </div>
          </div>
          <div class="status-badge status-${post.status}">${post.status.toUpperCase()}</div>
        </div>

        <div style="line-height:1.7; margin-bottom:12px;">
          <strong>Phone:</strong> ${escape(post.contactPhone)}<br>
          <strong>Email:</strong> ${escape(post.contactEmail)}
        </div>

        ${post.services?.length ? `<div class="meta">${post.services.map(s => `<span class="tag">${escape(s)}</span>`).join("")}</div>` : ""}

        <div style="margin:16px 0; color:#475569;">${escape(post.description?.slice(0,300) || "No description")}${post.description?.length > 300 ? "..." : ""}</div>

        ${post.testimonials ? `<div class="testimonials">"${escape(post.testimonials)}"</div>` : ""}

        ${post.photos?.length ? `<div class="photos">${post.photos.map(u => `<img src="${u}" loading="lazy" />`).join("")}</div>` : ""}

        ${post.status === "rejected" && post.rejectionNote ? `
          <div class="rejection-note">
            <strong>Rejection Note:</strong><br>${escape(post.rejectionNote)}
          </div>` : ""}

        <div class="actions">
          ${post.status !== "approved" ? `<button class="btn btn-success" onclick="approve('${post._id}')">Approve</button>` : ""}
          ${post.status !== "rejected" ? `<button class="btn btn-danger" onclick="reject('${post._id}')">Reject</button>` : ""}
          <button class="btn btn-ghost" onclick="edit('${post._id}')">Edit</button>
          <button class="btn btn-danger" onclick="del('${post._id}')">Delete</button>
          ${post.status === "approved" ? `<a href="/cleaning.html?id=${post._id}" target="_blank" class="btn btn-primary">View Live</a>` : ""}
        </div>
      </div>
    `).join("");

  } catch (err) {
    console.error(err);
    document.getElementById("postsContainer").innerHTML = `<div class="card" style="background:#fee2e2;color:#dc2626;padding:20px;">Failed to load cleaning services</div>`;
  }
}

function escape(s) { return String(s||"").replace(/[&<>"']/g, c => "&#"+c.charCodeAt(0)+";"); }

function approve(id) { if(confirm("Approve this cleaning service?")) fetch(`${API_BASE}/${id}/approve`, {method:"PATCH"}).then(loadPosts); }
function reject(id) { const note = prompt("Rejection reason (sent to provider):"); if(note!==null) fetch(`${API_BASE}/${id}/reject`, {method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({note})}).then(loadPosts); }
function edit(id) {
  fetch(`${API_BASE}/${id}`).then(r=>r.json()).then(res => {
    const p = res.data;
    const name = prompt("Edit Provider Name:", p.providerName);
    const desc = prompt("Edit Description:", p.description);
    if(name && desc) fetch(`${API_BASE}/${id}/admin-edit`, {method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({providerName:name,description:desc})}).then(loadPosts);
  });
}
function del(id) { if(confirm("Permanently delete this cleaning service?")) fetch(`${API_BASE}/${id}`, {method:"DELETE",body:JSON.stringify({adminOverride:true}),headers:{"Content-Type":"application/json"}}).then(loadPosts); }

document.querySelectorAll(".filter-btn").forEach(b => b.onclick = () => {
  document.querySelectorAll(".filter-btn").forEach(x => x.classList.remove("active"));
  b.classList.add("active");
  currentFilter = b.dataset.filter;
  loadPosts();
});
document.getElementById("refreshBtn").onclick = loadPosts;
document.getElementById("logoutBtn").onclick = () => { localStorage.clear(); location.href="/index.html"; };

setInterval(loadPosts, 25000);
loadPosts();