const main = document.querySelector("#sisalto");
const navLinks = [...document.querySelectorAll(".site-nav a")];
const nav = document.querySelector(".site-nav");
const navToggle = document.querySelector(".nav-toggle");

document.querySelector("#copyright-year").textContent = new Date().getFullYear();

const state = {
  books: [],
  films: [],
  news: [],
  comments: [],
  filter: "kaikki",
};

navToggle.addEventListener("click", () => {
  const open = nav.classList.toggle("open");
  navToggle.setAttribute("aria-expanded", String(open));
});

nav.addEventListener("click", () => {
  nav.classList.remove("open");
  navToggle.setAttribute("aria-expanded", "false");
});

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));
}

function formatDate(value) {
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("fi-FI", {
    day: "numeric",
    month: "numeric",
    year: "numeric",
  }).format(date);
}

function bookById(id) {
  return state.books.find((book) => book.id === id);
}

function sortedBooks() {
  return state.books.slice().sort((a, b) =>
    String(b.published || "").localeCompare(String(a.published || ""))
  );
}

async function loadData() {
  const [books, films, news, comments] = await Promise.all([
    fetch("/api/books").then((response) => response.json()),
    fetch("/api/films").then((response) => response.json()),
    fetch("/api/news").then((response) => response.json()),
    fetch("/api/comments").then((response) => response.json()),
  ]);
  state.books = books;
  state.films = films;
  state.news = news;
  state.comments = comments;
}

function normalizedSearchText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("fi");
}

function filmCard(film) {
  return `
    <li class="film-entry">
      <div>
        <h2>${esc(film.title)}</h2>
        <p class="meta">${esc(film.year)} · ${esc(film.director)}</p>
      </div>
      <p class="film-reference"><a class="text-link" href="#/teos/cineactive-${esc(film.book)}">CineActive ${esc(film.book)}, s. ${esc(film.page)}</a></p>
    </li>
  `;
}

function renderFilmResults(query = "") {
  const normalizedQuery = normalizedSearchText(query.trim());
  const films = state.films.filter((film) => {
    const searchableText = normalizedSearchText([
      film.title,
      film.director,
      film.year,
      `CineActive ${film.book}`,
      film.book,
      film.page,
    ].join(" "));
    return searchableText.includes(normalizedQuery);
  });
  const results = document.querySelector("#film-results");
  results.innerHTML = films.map(filmCard).join("") ||
    `<li><p class="empty">Hakuehdoilla ei löytynyt elokuvia.</p></li>`;
  document.querySelector("#film-results-count").textContent =
    `Löytyi ${films.length} / ${state.films.length} elokuvaa.`;
}

function renderFilms() {
  main.innerHTML = `
    <p class="kicker">Elokuvat</p>
    <h1 style="font-size:clamp(2.6rem,6vw,4.4rem)">Elokuvat</h1>
    <p class="lede">CineActive-kirjoissa arvioidut elokuvat aakkosjärjestyksessä. Voit hakea elokuvan nimellä, ohjaajalla, vuodella, kirjannumerolla tai sivulla.</p>
    <div class="film-search">
      <label for="film-search-input">Hae elokuvia</label>
      <input id="film-search-input" type="search" autocomplete="off" aria-describedby="film-search-help" />
      <p id="film-search-help" class="note">Haku päivittyy kirjoittaessasi.</p>
    </div>
    <p id="film-results-count" class="meta" aria-live="polite"></p>
    <ul id="film-results" class="film-list" aria-label="Elokuvaluettelo"></ul>
  `;
  renderFilmResults();
  main.querySelector("#film-search-input").addEventListener("input", (event) => {
    renderFilmResults(event.currentTarget.value);
  });
}

function bookCard(book) {
  const dateLabel = book.status === "upcoming"
    ? book.estimatedPublished
    : formatDate(book.published);
  return `
    <a class="book-card${book.status === "upcoming" ? " upcoming-card" : ""}" href="#/teos/${esc(book.id)}">
      <img src="${esc(book.cover)}" alt="" />
      <div>
        <p class="meta">${esc(book.categoryLabel)} · ${esc(dateLabel)}</p>
        <h3>${esc(book.title)}</h3>
        <p class="excerpt">${esc(book.description)}</p>
      </div>
    </a>
  `;
}

function newsCard(item) {
  const book = bookById(item.bookId);
  const link = book
    ? `<a class="text-link" href="#/teos/${esc(book.id)}">${esc(book.title)}</a>`
    : "";
  return `
    <article class="news-card">
      <p class="meta">${esc(formatDate(item.date))}</p>
      <h3>${esc(item.title)}</h3>
      <p>${esc(item.body)}</p>
      ${link}
    </article>
  `;
}

function commentCard(item) {
  const about = item.bookTitle ? ` · ${esc(item.bookTitle)}` : "";
  return `
    <article class="comment-card">
      <p class="meta">${esc(item.name)}${about} · ${esc(formatDate(item.createdAt))}</p>
      <p>${esc(item.message)}</p>
    </article>
  `;
}

function bookOptions(selected = "") {
  const options = ['<option value="">Ei tiettyä teosta</option>'];
  for (const book of sortedBooks()) {
    const selectedAttr = book.id === selected ? " selected" : "";
    options.push(`<option value="${esc(book.id)}"${selectedAttr}>${esc(book.title)}</option>`);
  }
  return options.join("");
}

function renderHome() {
  const newest = sortedBooks().filter((book) => book.status !== "upcoming").slice(0, 3);
  const headlines = state.news.slice(0, 3);
  main.innerHTML = `
    <section class="hero">
      <div>
        <p class="kicker">Kirjailija</p>
        <h1>Jukka<br />Halttunen</h1>
        <p class="lede">Monin paikoin humoristiset elokuvaoppaat yhdistyvät kirjallisessa tuotannossani tieteis- ja kauhufiktioon sekä omituisiin rakkaustarinoihin, niin romaanien kuin novellikokoelmienkin mittaisina. Teokset ovat saatavilla kaikkialla missä kirjoja ylipäänsä myydään, sekä fyysisinä että e-kirjoina.</p>
        <div class="hero-actions">
          <a class="button" href="#/teokset">Selaa teoksia</a>
          <a class="button secondary" href="#/uutiset">Lue uutiset</a>
        </div>
      </div>
      <div class="cover-fan">
        ${newest.map((book) => `<a href="#/teos/${esc(book.id)}" aria-label="${esc(book.title)}"><img src="${esc(book.cover)}" alt="" /></a>`).join("")}
      </div>
    </section>
    <div class="section-head">
      <h2>Uusimmat teokset</h2>
      <a class="text-link" href="#/teokset">Kaikki teokset</a>
    </div>
    <div class="book-grid">${newest.map(bookCard).join("")}</div>
    <div class="section-head">
      <h2>Uutiset</h2>
      <a class="text-link" href="#/uutiset">Koko syöte</a>
    </div>
    <div class="news-list">${headlines.map(newsCard).join("") || `<p class="empty">Uutisia ei ole vielä.</p>`}</div>
  `;
}

function renderAuthor() {
  main.innerHTML = `
    <article class="detail author-page">
      <div class="author-photo">
        <img src="/images/jukka-halttunen.jpg" alt="Jukka Halttunen" />
      </div>
      <div>
        <p class="kicker">Kirjailija</p>
        <h1 style="font-size:clamp(2.6rem,6vw,4.4rem)">Esittely</h1>
        <p class="prose">Jo 14-vuotiaana säännöllisen kirjoittamisen aloittanut Jukka Halttunen (s. 1963) on toiminut vuosina 1990-2012 useiden kotimaisten elokuvalehtien päätoimittajana ja avustajana. Näitä ovat Gorehound (1990-1995), CineActive (1999-2000), Hohto (2001-2005), DVD Hohto (2003-2006), ProScreen (2005-2006), Episodi (2005-2007) ja Hifimaailma (2010-2012). Noin 250-300 elokuvaa vuodessa katseleva kirjailija päätti aloittaa katselujensa muistiin merkitsemisen keväällä 2024 CineActive -kirjojen muotoon ja on jatkanut sillä tiellä edelleen. Saadessaan hyviä ideoita on valmis kirjoittamaan myös fiktiota.</p>
      </div>
    </article>
  `;
}

function renderBooks() {
  const books = sortedBooks().filter((book) =>
    book.status !== "upcoming" &&
    (state.filter === "kaikki" || book.category === state.filter)
  );
  main.innerHTML = `
    <p class="kicker">Teokset</p>
    <h1 style="font-size:clamp(2.6rem,6vw,4.4rem)">Julkaisuluettelo</h1>
    <p class="lede">Klikkaa valitsemaasi kirjaa nähdäksesi sen tarkemmat tiedot.</p>
    <div class="filters" role="group" aria-label="Rajaa teoksia">
      ${[
        ["kaikki", "Kaikki"],
        ["kauno", "Kaunokirjallisuus"],
        ["cineactive", "Elokuvapäiväkirjat"],
      ].map(([id, label]) => `<button type="button" data-filter="${id}" aria-pressed="${state.filter === id}">${label}</button>`).join("")}
    </div>
    <div class="book-grid">${books.map(bookCard).join("")}</div>
  `;
  main.querySelectorAll("[data-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      state.filter = button.dataset.filter;
      renderBooks();
    });
  });
}

function renderUpcoming() {
  const monthOrder = {
    "JOULUKUU": 12,
    "MARRASKUU": 11,
    "LOKAKUU": 10,
    "SYYSKUU": 9,
    "ELOKUU": 8,
    "HEINÄKUU": 7,
    "KESÄKUU": 6,
    "TOUKOKUU": 5,
    "HUHTIKUU": 4,
    "MAALISKUU": 3,
    "HELMIKUU": 2,
    "TAMMIKUU": 1,
    "TAMMI": 1,
  };
  const upcomingMonthYearKey = (book) => {
    const match = String(book.estimatedPublished || "").match(/([A-ZÄÖÅ-]+)\s+(\d{4})/);
    if (!match) return Number.MAX_SAFE_INTEGER;
    const month = match[1].split("-")[0];
    return Number(match[2]) * 100 + (monthOrder[month] || 0);
  };
  const books = sortedBooks().filter((book) =>
    book.status === "upcoming" &&
    (state.filter === "kaikki" || book.category === state.filter)
  ).sort((a, b) => upcomingMonthYearKey(a) - upcomingMonthYearKey(b));
  main.innerHTML = `
    <p class="kicker">Tulossa</p>
    <h1 style="font-size:clamp(2.6rem,6vw,4.4rem)">Tulevat julkaisut</h1>
    <p class="lede">Klikkaa valitsemaasi tulossa olevaa kirjaa nähdäksesi sen tarkemmat tiedot.</p>
    <div class="filters" role="group" aria-label="Rajaa tulevia julkaisuja">
      ${[
        ["kaikki", "Kaikki"],
        ["kauno", "Kaunokirjallisuus"],
        ["cineactive", "Elokuvapäiväkirjat"],
      ].map(([id, label]) => `<button type="button" data-filter="${id}" aria-pressed="${state.filter === id}">${label}</button>`).join("")}
    </div>
    <div class="book-grid">${books.map(bookCard).join("")}</div>
  `;
  main.querySelectorAll("[data-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      state.filter = button.dataset.filter;
      renderUpcoming();
    });
  });
}

function renderBook(id) {
  const book = bookById(id);
  if (!book) {
    main.innerHTML = `<h1>Teosta ei löydy</h1><p><a class="text-link" href="#/teokset">Palaa teoksiin</a></p>`;
    return;
  }
  const related = state.news.filter((item) => item.bookId === book.id);
  const publicationItem = book.status === "upcoming"
    ? `<li><span>Arvioitu julkaisu</span>${esc(book.estimatedPublished)}</li>`
    : `<li><span>Julkaistu</span>${esc(formatDate(book.published))}</li>`;
  const pages = book.pages == null ? "" : esc(book.pages);
  const isbn = book.isbn == null ? "" : esc(book.isbn);
  const binding = book.binding == null ? "" : esc(book.binding);
  const publisher = book.publisher == null ? "" : esc(book.publisher);
  const series = book.series
    ? `<li><span>Sarja</span>${esc(book.series)}${book.seriesPart ? `, osa ${book.seriesPart}` : ""}</li>`
    : "";
  const feedbackButton = book.status === "upcoming"
    ? ""
    : `<p><a class="button" href="#/palaute?teos=${esc(book.id)}">Jätä palaute tästä kirjasta</a></p>`;
  main.innerHTML = `
    <article class="detail">
      <div class="detail-cover"><img src="${esc(book.cover)}" alt="${esc(book.title)} -kansi" /></div>
      <div>
        <p class="kicker">${esc(book.categoryLabel)}</p>
        <h1 style="font-size:clamp(2.6rem,6vw,4.6rem)">${esc(book.title)}</h1>
        <p class="lede">${esc(book.subtitle)}</p>
        <ul class="facts">
          ${publicationItem}
          <li><span>Sivuja</span>${pages}</li>
          <li><span>Sidonta</span>${binding}</li>
          <li><span>Kieli</span>${esc(book.language)}</li>
          <li><span>Kustantaja</span>${publisher}</li>
          <li><span>ISBN</span>${isbn}</li>
          ${series}
        </ul>
        <p class="prose">${esc(book.description)}</p>
        ${feedbackButton}
        ${related.length ? `<h2 style="margin-top:2rem">Kirjaan liittyvät uutiset</h2><div class="news-list">${related.map(newsCard).join("")}</div>` : ""}
      </div>
    </article>
  `;
}

function renderNews() {
  main.innerHTML = `
    <p class="kicker">Uutiset</p>
    <h1 style="font-size:clamp(2.6rem,6vw,4.4rem)">Viimeisimmät tapahtumat</h1>
    <p class="lede">Löydät jokaiseen yksittäiseen kirjaan liittyvät uutiset sen omalta esittelysivulta. Pääset esittelysivuille Teokset tai Tulossa -valikkojen kautta.</p>
    <div class="news-list" style="margin-top:1.6rem">${state.news.map(newsCard).join("") || `<p class="empty">Uutisia ei ole vielä.</p>`}</div>
  `;
}

function renderFeedback() {
  const params = new URLSearchParams(location.hash.split("?")[1] || "");
  const selected = params.get("teos") || "";
  main.innerHTML = `
    <p class="kicker">Palaute</p>
    <h1 style="font-size:clamp(2.6rem,6vw,4.4rem)">Jätä kommentti</h1>
    <p class="lede">Kerro lukukokemuksesta tai terveisistä kirjailijalle. Kommentit näkyvät tällä sivulla.</p>
    <div class="split" style="margin-top:1.6rem">
      <form class="panel form" id="palautelomake">
        <label><span>Nimi <span class="required-mark" aria-hidden="true">*</span></span><input name="name" required maxlength="80" /></label>
        <label>Teos<select name="bookId">${bookOptions(selected)}</select></label>
        <label>Kommentti<textarea name="message" required maxlength="2000"></textarea></label>
        <label class="honeypot">Verkkosivu<input name="website" tabindex="-1" autocomplete="off" /></label>
        <input type="hidden" name="formStartedAt" value="${Date.now()}" />
        <button class="button" type="submit">Lähetä palaute</button>
        <p class="required-note"><span class="required-mark" aria-hidden="true">*</span> Pakollinen kenttä</p>
        <p class="status" role="status"></p>
      </form>
      <div>
        <h2>Kommentit</h2>
        <div class="comment-list" id="kommenttilista">
          ${state.comments.map(commentCard).join("") || `<p class="empty">Kommentteja ei ole vielä. Ensimmäinen saa aloittaa.</p>`}
        </div>
      </div>
    </div>
  `;

  const form = document.querySelector("#palautelomake");
  const status = form.querySelector(".status");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    status.className = "status";
    status.textContent = "Lähetetään…";
    const data = Object.fromEntries(new FormData(form));
    const response = await fetch("/api/comments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      status.className = "status error";
      status.textContent = payload.error || "Palautetta ei voitu lähettää.";
      return;
    }
    const book = bookById(data.bookId);
    state.comments.unshift({
      id: payload.id,
      name: data.name.trim().replace(/\s+/g, " "),
      message: data.message.trim().replace(/\s+/g, " "),
      bookId: book ? book.id : null,
      bookTitle: book ? book.title : null,
      createdAt: payload.createdAt,
    });
    document.querySelector("#kommenttilista").innerHTML = state.comments.map(commentCard).join("");
    form.reset();
    if (selected) form.elements.bookId.value = selected;
    status.className = "status ok";
    status.textContent = "Kiitos, kommentti on julkaistu.";
  });
}

const routes = [
  { test: /^\/$/, render: renderHome, nav: "#/" },
  { test: /^\/kirjailija$/, render: renderAuthor, nav: "#/kirjailija" },
  { test: /^\/teokset$/, render: renderBooks, nav: "#/teokset" },
  { test: /^\/tulossa$/, render: renderUpcoming, nav: "#/tulossa" },
  { test: /^\/elokuvat$/, render: renderFilms, nav: "#/elokuvat" },
  { test: /^\/teos\/([\w-]+)$/, render: (match) => renderBook(match[1]), nav: "#/teokset" },
  { test: /^\/uutiset$/, render: renderNews, nav: "#/uutiset" },
  { test: /^\/palaute$/, render: renderFeedback, nav: "#/palaute" },
];

function currentPath() {
  const hash = location.hash.replace(/^#/, "") || "/";
  return hash.split("?")[0];
}

function render() {
  const path = currentPath();
  const route = routes.find((item) => item.test.test(path)) || routes[0];
  const match = path.match(route.test);
  route.render(match);
  let activeNav = route.nav;
  if (path.startsWith("/teos/")) {
    const book = bookById(match[1]);
    if (book && book.status === "upcoming") activeNav = "#/tulossa";
  }
  navLinks.forEach((link) => {
    const active = link.getAttribute("href") === activeNav;
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  main.focus({ preventScroll: true });
}

window.addEventListener("hashchange", render);

loadData()
  .then(render)
  .catch(() => {
    main.innerHTML = `<h1>Sivua ei saatu ladattua</h1><p>Käynnistä palvelin komennolla <code>npm start</code> ja avaa sivu uudelleen.</p>`;
  });
