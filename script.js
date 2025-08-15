/* === Konfigurasi === */
const BLOG_BASE = "https://ennuizie.blogspot.com";
const POSTS_PER_PAGE = 6;

/* === State === */
let startIndex = 1;         // 1-based untuk Blogger
let totalResults = 0;       // akan diisi dari feed
let currentEntries = [];    // cache halaman saat ini
let allLabels = new Set();  // untuk filter label
let activeQuery = "";       // pencarian
let activeLabel = "";       // filter label

/* === Elemen === */
const postsEl = document.getElementById("posts");
const statusEl = document.getElementById("status");
const prevBtn = document.getElementById("prevBtn");
const nextBtn = document.getElementById("nextBtn");
const pageInfo = document.getElementById("pageInfo");
const searchBox = document.getElementById("searchBox");
const labelFilter = document.getElementById("labelFilter");

/* === Utilitas === */
function stripHTML(html="") {
  const tmp = document.createElement("div");
  tmp.innerHTML = html;
  return tmp.textContent || tmp.innerText || "";
}
function truncate(text, n=160){
  return text.length > n ? text.slice(0, n).trim() + "…" : text;
}
function fmtDate(iso){
  try{
    const d = new Date(iso);
    return d.toLocaleDateString("id-ID", { day:"2-digit", month:"short", year:"numeric" });
  }catch{ return ""; }
}
function getAltLink(entry){
  const link = (entry.link || []).find(l => l.rel === "alternate");
  return link ? link.href : "#";
}
function getLabels(entry){
  const cats = (entry.category || []).map(c => c.term).filter(Boolean);
  return Array.from(new Set(cats));
}
function getThumb(entry){
  // 1) media$thumbnail jika ada
  if (entry["media$thumbnail"]?.url) return entry["media$thumbnail"].url.replace(/\/s\d+\//, "/s800/");
  // 2) cari <img> pertama dari content
  const html = entry.content?.$t || entry.summary?.$t || "";
  const m = html.match(/<img[^>]+src="([^"]+)"/i);
  return m ? m[1].replace(/\/s\d+\//, "/s800/") : null;
}

/* === Render === */
function renderEntries(entries){
  postsEl.innerHTML = "";
  if (!entries || !entries.length){
    postsEl.innerHTML = `<p class="status">Tidak ada posting untuk ditampilkan.</p>`;
    return;
  }

  const frag = document.createDocumentFragment();

  entries.forEach(e => {
    const link = getAltLink(e);
    const title = e.title?.$t || "(Tanpa judul)";
    const date = fmtDate(e.published?.$t || e.updated?.$t);
    const labels = getLabels(e);
    labels.forEach(l => allLabels.add(l));
    const text = stripHTML(e.content?.$t || e.summary?.$t || "");
    const excerpt = truncate(text, 180);
    const thumb = getThumb(e);

    const card = document.createElement("article");
    card.className = "card";
    card.innerHTML = `
      <a class="stretched" href="${link}" target="_blank" rel="noopener">
        ${thumb ? `<img class="thumb" loading="lazy" src="${thumb}" alt="">` : `<div class="thumb"></div>`}
        <div class="content">
          <h3>${title}</h3>
          <p>${excerpt}</p>
          <div class="badges">
            ${labels.slice(0,4).map(l => `<span class="badge">#${l}</span>`).join("")}
          </div>
          <div class="meta">
            <span>${date}</span>
            <span>→</span>
          </div>
        </div>
      </a>
    `;
    frag.appendChild(card);
  });

  postsEl.appendChild(frag);
  statusEl.textContent = "";
  updateLabelFilterUI();
}

function updatePaginationUI(){
  const lastIndex = Math.max(1, totalResults);
  const currentPage = Math.ceil(startIndex / POSTS_PER_PAGE);
  const totalPages = Math.max(1, Math.ceil(totalResults / POSTS_PER_PAGE));

  prevBtn.disabled = startIndex <= 1;
  nextBtn.disabled = startIndex + POSTS_PER_PAGE > totalResults;

  pageInfo.textContent = `Halaman ${currentPage} dari ${totalPages}`;
}

function updateLabelFilterUI(){
  if (labelFilter.dataset.populated === "1") return;
  const current = labelFilter.value;
  labelFilter.innerHTML = `<option value="">Semua label</option>` +
    Array.from(allLabels).sort((a,b) => a.localeCompare(b)).map(l => `<option value="${l}">${l}</option>`).join("");
  labelFilter.value = current;
  labelFilter.dataset.populated = "1";
}

/* === Fetch via JSONP (hindari CORS) === */
let jsonpScript = null;
function fetchPage(){
  statusEl.textContent = "Memuat posting…";
  // hapus script lama bila ada
  if (jsonpScript) { jsonpScript.remove(); jsonpScript = null; }
  // parameter feed
  const params = new URLSearchParams({
    "alt":"json-in-script",
    "max-results": String(POSTS_PER_PAGE),
    "start-index": String(startIndex),
    "orderby":"published",
    "callback":"handleFeed"
  });

  // label filter & pencarian: lakukan client-side setelah data masuk.
  // (Blogger feed per halaman—server-side—untuk kecepatan; filtering terjadi di renderEntriesFiltered)
  const src = `${BLOG_BASE}/feeds/posts/default?${params.toString()}`;

  jsonpScript = document.createElement("script");
  jsonpScript.src = src;
  jsonpScript.onerror = () => {
    statusEl.textContent = "Gagal memuat feed. Pastikan URL blog benar & publik.";
  };
  document.body.appendChild(jsonpScript);
}

// callback global untuk JSONP
window.handleFeed = function(feed){
  try{
    const total = Number(feed?.feed?.openSearch$totalResults?.$t || 0);
    totalResults = total;

    const entries = feed?.feed?.entry || [];
    currentEntries = entries;

    renderEntriesFiltered();
    updatePaginationUI();
  }catch(e){
    console.error(e);
    statusEl.textContent = "Terjadi error saat memproses feed.";
  }
};

/* === Filtering (search + label) dilakukan client-side === */
function renderEntriesFiltered(){
  let entries = currentEntries;

  if (activeQuery){
    const q = activeQuery.toLowerCase();
    entries = entries.filter(e => {
      const title = (e.title?.$t || "").toLowerCase();
      const labels = getLabels(e).join(" ").toLowerCase();
      const text = stripHTML(e.content?.$t || e.summary?.$t || "").toLowerCase();
      return title.includes(q) || labels.includes(q) || text.includes(q);
    });
  }
  if (activeLabel){
    entries = entries.filter(e => getLabels(e).includes(activeLabel));
  }
  renderEntries(entries);
}

/* === Events === */
prevBtn.addEventListener("click", () => {
  if (startIndex > 1){
    startIndex = Math.max(1, startIndex - POSTS_PER_PAGE);
    fetchPage();
  }
});
nextBtn.addEventListener("click", () => {
  if (startIndex + POSTS_PER_PAGE <= totalResults){
    startIndex = startIndex + POSTS_PER_PAGE;
    fetchPage();
  }
});

searchBox.addEventListener("input", (e) => {
  activeQuery = e.target.value.trim();
  renderEntriesFiltered();
});

labelFilter.addEventListener("change", (e) => {
  activeLabel = e.target.value;
  renderEntriesFiltered();
});

/* === Init === */
fetchPage();