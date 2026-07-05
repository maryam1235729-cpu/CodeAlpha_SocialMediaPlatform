function getCurrentUserId() {
  const id = localStorage.getItem("currentUserId");
  return id ? Number(id) : null;
}

function setCurrentUserId(id) {
  localStorage.setItem("currentUserId", id);
}

function logout() {
  localStorage.removeItem("currentUserId");
  window.location.href = "index.html";
}

function requireLogin() {
  if (!getCurrentUserId()) {
    window.location.href = "index.html";
  }
}

async function renderNavbar(activePage) {
  const userId = getCurrentUserId();
  let username = "";

  if (userId) {
    const res = await fetch("/api/users/" + userId);
    if (res.ok) {
      const user = await res.json();
      username = user.username;
    }
  }

  const nav = document.createElement("div");
  nav.className = "navbar";
  nav.innerHTML = `
    <div class="brand">🌐 Mini Social</div>
    <div class="links">
      <a href="feed.html" class="${activePage === "feed" ? "active" : ""}">Feed</a>
      <a href="profile.html" class="${activePage === "profile" ? "active" : ""}">Profile</a>
    </div>
    <div>
      <span class="user">${username ? "Logged in as " + username : ""}</span>
      <button onclick="logout()">Logout</button>
    </div>
  `;

  document.body.prepend(nav);
}